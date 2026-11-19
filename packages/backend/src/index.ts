import { createRegistry } from "engine";
import { createPrefixedRandomId, type StoredFinding } from "shared";

import * as api from "./api";
import { checks } from "./checks";
import { setSDK } from "./sdk";
import { ChecksStore } from "./stores/checks";
import { ConfigStore } from "./stores/config";
import { FindingsStore } from "./stores/findings";
import { QueueStore } from "./stores/queue";
import { CoverageStore } from "./stores/coverage";
import { ScannerStore } from "./stores/scanner";
import { type BackendSDK } from "./types";
import { toBasicRequest } from "./utils/request";
import { validationStatusFor } from "./utils/validation";

export type { BackendAPI } from "./types";

export async function init(sdk: BackendSDK): Promise<void> {
  setSDK(sdk);

  sdk.api.register("getChecks", api.apiGetChecks);
  sdk.api.register("getUserConfig", api.apiGetUserConfig);
  sdk.api.register("updateUserConfig", api.apiUpdateUserConfig);
  sdk.api.register("getQueueTasks", api.apiGetQueueTasks);
  sdk.api.register("getQueueTask", api.apiGetQueueTask);
  sdk.api.register("clearQueueTasks", api.apiClearQueueTasks);
  sdk.api.register("startActiveScan", api.apiStartActiveScan);
  sdk.api.register("getScanSession", api.apiGetScanSession);
  sdk.api.register("getScanSessions", api.apiGetScanSessions);
  sdk.api.register("cancelScanSession", api.apiCancelScanSession);
  sdk.api.register("pauseScanSession", api.apiPauseScanSession);
  sdk.api.register("resumeScanSession", api.apiResumeScanSession);
  sdk.api.register("deleteScanSession", api.apiDeleteScanSession);
  sdk.api.register("getFindings", api.apiGetFindings);
  sdk.api.register("getCoverage", api.apiGetCoverage);
  sdk.api.register("clearFindings", api.apiClearFindings);
  sdk.api.register("getFindingInvestigation", api.apiGetFindingInvestigation);
  sdk.api.register("startFindingInvestigation", api.apiStartFindingInvestigation);

  const checksStore = ChecksStore.get();
  checksStore.register(...checks);

  const configStore = ConfigStore.get();
  const scannerStore = ScannerStore.get();
  const queueStore = QueueStore.get();

  await configStore.initialize(sdk);
  await scannerStore.initialize(sdk);
  const project = await sdk.projects.getCurrent();
  let currentProjectId = project?.getId();
  queueStore.switchProject(currentProjectId);
  CoverageStore.get().switchProject(currentProjectId);

  let passiveDedupeKeys = new Map<string, Set<string>>();

  sdk.events.onInterceptResponse((sdk, request) => {
    const config = configStore.getUserConfig();
    if (!config.passive.enabled) return;

    const scopeIDs = config.passive.scopeIDs.length > 0 ? config.passive.scopeIDs : undefined;
    if (!(scopeIDs === undefined ? sdk.requests.inScope(request) : sdk.requests.inScope(request, scopeIDs))) return;

    const passiveChecks = checksStore.select({
      type: "passive",
      overrides: config.passive.overrides,
    });
    if (passiveChecks.length === 0) return;

    const passiveTaskID = createPrefixedRandomId("pscan-");
    queueStore.addTask(passiveTaskID, toBasicRequest(request));

    void (async () => {
      const registry = createRegistry();
      for (const check of passiveChecks) {
        registry.register(check);
      }

      const runnable = registry.create(sdk, {
        aggressivity: config.passive.aggressivity,
        scopeIDs: config.passive.scopeIDs,
        concurrentChecks: 2,
        concurrentRequests: config.passive.concurrentRequests,
        concurrentTargets: 1,
        severities: config.passive.severities,
        scanTimeout: 5 * 60,
        checkTimeout: 2 * 60,
        requestTimeout: config.requestTimeout ?? 120,
        requestsDelayMs: 0,
      });

      runnable.externalDedupeKeys(passiveDedupeKeys);

      try {
        queueStore.addActiveRunnable(passiveTaskID, runnable);
        queueStore.updateTaskStatus(passiveTaskID, "running");

        runnable.on("scan:check-started", ({ checkID }) => {
          queueStore.addExecutedCheck(passiveTaskID, checkID);
        });

        runnable.on("scan:check-finished", ({ checkID, targetRequestID }) => {
          const completion = checksStore.getMetadata().find((check) => check.id === checkID)?.completionCoverage;
          CoverageStore.get().recordCompletion(checkID, targetRequestID, completion);
        });

        runnable.on("scan:finding", async ({ finding, checkID }) => {
          CoverageStore.get().recordFinding(checkID, request.getId(), finding.validationStatus);
          const reqResp = await sdk.requests.get(finding.correlation.requestID);
          if (!reqResp) return;
          if (!config.passive.severities.includes(finding.severity)) return;

          const stored: StoredFinding = {
            id: createPrefixedRandomId("find-"),
            name: finding.name,
            description: finding.description,
            severity: finding.severity,
            validationStatus: validationStatusFor(finding),
            checkID,
            sessionID: passiveTaskID,
            requestID: finding.correlation.requestID,
            host: reqResp.request.getHost(),
            path: reqResp.request.getPath(),
            detectedAt: Date.now(),
          };
          const isNew = FindingsStore.get().add(stored);
          if (!isNew) return;

          const wrappedDescription = `Severity: \`${finding.severity.toUpperCase()}\`. Validation: \`${stored.validationStatus}\`. Check: \`${checkID}\`.\n\n${finding.description}`;

          sdk.findings.create({
            reporter: "OffensIA Scanner: Passive",
            request: reqResp.request,
            title: finding.name,
            description: wrappedDescription,
          });
        });

        const result = await runnable.run([request.getId()]);
        switch (result.kind) {
          case "Finished":
            queueStore.updateTaskStatus(passiveTaskID, "completed");
            break;
          case "Interrupted":
            queueStore.updateTaskStatus(passiveTaskID, "cancelled", result.reason);
            break;
          case "Error":
            queueStore.updateTaskStatus(passiveTaskID, "failed", result.error);
            break;
        }
      } catch (error) {
        queueStore.updateTaskStatus(
          passiveTaskID,
          "failed",
          error instanceof Error ? error.message : "Unknown error",
        );
      } finally {
        queueStore.removeActiveRunnable(passiveTaskID);
      }
    })();
  });

  sdk.events.onProjectChange(async (sdk, project) => {
    const projectId = project?.getId();
    if (projectId === currentProjectId) return;
    currentProjectId = projectId;
    queueStore.clearTasks();
    passiveDedupeKeys = new Map<string, Set<string>>();

    const runningSessionIds = scannerStore.listRunningSessionIds();
    for (const sessionId of runningSessionIds) {
      const runnable = scannerStore.getRunnable(sessionId);
      scannerStore.interruptSession(sessionId, "ProjectChanged", "");
      void runnable?.cancel("ProjectChanged");
    }

    await configStore.switchProject(projectId);
    await scannerStore.switchProject(projectId);
    queueStore.switchProject(projectId);
  });
}
