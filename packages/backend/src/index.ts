import { createRegistry } from "engine";
import { createPrefixedRandomId, type Severity } from "shared";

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
import { handleAutomaticPublicationError, isConfirmedVulnerability, publishConfirmedFinding, storedFindingFor } from "./findings/classify";
import { HistoryHighlightStore, markHistoryWithRetry } from "./stores/history-highlight";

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
  sdk.api.register("confirmFinding", api.apiConfirmFinding);
  sdk.api.register("getHostRequests", api.apiGetHostRequests);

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
          if (!config.passive.severities.includes(finding.severity)) return;

          const stored = storedFindingFor(finding, {
            id: createPrefixedRandomId("find-"),
            checkID,
            sessionID: passiveTaskID,
            requestID: request.getId(),
            historyRequestID: request.getId(),
            host: request.getHost(),
            path: request.getPath(),
            detectedAt: Date.now(),
          });
          const store = FindingsStore.get();
          const isNew = store.add(stored);
          const highlightGeneration = HistoryHighlightStore.get().getGeneration();
          const markHistory = (severity: Severity): Promise<void> =>
            markHistoryWithRetry(sdk, request.getId(), severity, highlightGeneration, () => HistoryHighlightStore.get().getGeneration());

          // A repeated match colours History by the group's verified severity.
          if (!isNew) {
            const previous = store.equivalent(stored);
            void markHistory(previous && isConfirmedVulnerability(previous) ? previous.severity : "info");
            return;
          }
          // Only an actively confirmed vulnerability is published natively
          // (grouped per host) and coloured at its real severity; candidates
          // stay in the plugin panel and colour History gray.
          if (isConfirmedVulnerability(stored)) {
            void publishConfirmedFinding(sdk, stored, request)
              .then(() => markHistory(stored.severity))
              .catch((error) => {
                handleAutomaticPublicationError(sdk, stored, error);
                void markHistory("info");
              });
          } else {
            void markHistory("info");
          }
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
    HistoryHighlightStore.get().switchProject();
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
