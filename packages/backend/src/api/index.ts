import { createRegistry } from "engine";
import { createPrefixedRandomId, ScanAggressivity, type ScanConfig, type Severity, type StoredFinding, type UserConfigScanMode } from "shared";

import { ChecksStore } from "../stores/checks";
import { ConfigStore } from "../stores/config";
import { FindingsStore } from "../stores/findings";
import { ScannerStore } from "../stores/scanner";
import { QueueStore } from "../stores/queue";
import { CoverageStore } from "../stores/coverage";
import { getSDK } from "../sdk";
import { handleAutomaticPublicationError, isConfirmedVulnerability, publishConfirmedFinding, storedFindingFor } from "../findings/classify";
import { markHistoryWithRetry } from "../stores/history-highlight";

export function scanBudgetForProfile(profile: UserConfigScanMode) {
  switch (profile) {
    case "light": return { maxRequests: 600, maxDiscoveredTargets: 5 };
    case "medium": return { maxRequests: 2500, maxDiscoveredTargets: 20 };
    case "aggressive": return { maxRequests: 5000, maxDiscoveredTargets: 50 };
    case "try-harder": return { maxRequests: 8000, maxDiscoveredTargets: 75 };
    case "bug-bounty": return { maxRequests: 10000, maxDiscoveredTargets: 100 };
    case "passive": return { maxRequests: 0, maxDiscoveredTargets: 0 };
  }
}

export function apiGetChecks() {
  return ChecksStore.get().getMetadata();
}

export function apiGetUserConfig() {
  return ConfigStore.get().getUserConfig();
}

export function apiGetCoverage() {
  const coverage = CoverageStore.get();
  return ChecksStore.get().getMetadata().map((check) => {
    const cell = coverage.get(check.id);
    return {
      surface: check.id,
      checkID: check.id,
      status: cell?.status ?? ("not_tested" as const),
      ...(cell ? {
        confidence: cell.confidence,
        evidenceRequestID: cell.evidenceRequestID,
        revisitWhen: cell.revisitWhen,
        stale: cell.stale,
      } : {}),
    };
  });
}

export function apiUpdateUserConfig(_sdk: unknown, config: unknown) {
  const updated = ConfigStore.get().updateUserConfig(config as never);
  CoverageStore.get().markAllStale("configuration_changed");
  return updated;
}

export function apiGetQueueTasks() {
  return QueueStore.get().getTasks();
}

export function apiGetQueueTask(_sdk: unknown, id: string) {
  return QueueStore.get().getTask(id);
}

export function apiClearQueueTasks() {
  QueueStore.get().clearTasks();
}

export function apiGetScanSessions() {
  return ScannerStore.get().getSessions();
}

export function apiGetScanSession(_sdk: unknown, id: string) {
  return ScannerStore.get().getSession(id);
}

export function apiGetFindings(): StoredFinding[] {
  return FindingsStore.get().getAll();
}

export function apiClearFindings(): void {
  FindingsStore.get().clear();
}

// Manually confirm a stored candidate as a real vulnerability: publish it as a
// native Caido finding (grouped per host) and highlight every occurrence in
// HTTP History. Ported from the v2.0.x line; manual confirmation stores the
// "validated" status (the monorepo vocabulary has no "confirmed").
export async function apiConfirmFinding(_sdk: unknown, id: string, severity: Severity, evidence: string): Promise<StoredFinding> {
  if (!["low", "medium", "high", "critical"].includes(severity)) throw new Error("Choose a vulnerability severity");
  if (typeof evidence !== "string" || evidence.trim().length < 15) throw new Error("Describe the manual verification evidence");
  const store = FindingsStore.get();
  const stored = store.get(id);
  if (!stored) throw new Error("Finding no longer exists in this project");
  if (stored.nativeFindingID !== undefined) return stored;
  const sdk = getSDK();
  const reqResp = await sdk.requests.get(stored.requestID);
  if (!reqResp || store.get(id) !== stored) throw new Error("Finding request is unavailable in this project");
  const candidate: StoredFinding = { ...stored, severity, validationStatus: "validated", confirmationMethod: "manual" };
  await publishConfirmedFinding(sdk as never, candidate, reqResp.request, evidence.trim());
  if (store.get(id) !== stored) throw new Error("Project changed while confirming the finding");
  Object.assign(stored, candidate, { confirmedAt: Date.now() });
  const occurrences = stored.occurrences ?? [{ requestID: stored.historyRequestID ?? stored.requestID, detectedAt: stored.detectedAt }];
  await Promise.all(
    occurrences
      .filter((item) => item.requestID != null)
      .map((item) => markHistoryWithRetry(sdk as never, item.requestID, severity)),
  );
  return stored;
}

// Enumerate every in-scope saved request for an exact host (paginated), so an
// investigation can scan all of a host's requests. Ported from the v2.0.x line.
export async function apiGetHostRequests(_sdk: unknown, host: string): Promise<string[]> {
  const sdk = getSDK() as unknown as {
    requests: {
      query?: () => {
        filter: (f: string) => { descending: (a: string, b: string) => { first: (n: number) => { after: (c: string) => unknown; execute: () => Promise<{ items?: { request: { getHost?: () => string; getId: () => string } }[]; pageInfo?: { hasNextPage?: boolean; endCursor?: string } }> } } };
      };
      inScope: (request: unknown) => boolean;
    };
  };
  const name = String(host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9][a-z0-9.-]{0,251}$/i.test(name) || !sdk.requests.query) {
    throw new Error("Invalid host or Caido request query unavailable");
  }
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    let query = sdk.requests.query().filter(`req.host.eq:"${name}"`).descending("req", "created_at").first(100);
    if (cursor) query = (query as { after: (c: string) => typeof query }).after(cursor);
    const result = await query.execute();
    for (const item of result.items ?? []) {
      if (String(item.request?.getHost?.() ?? "").toLowerCase().replace(/\.$/, "") !== name) continue;
      if (sdk.requests.inScope(item.request)) ids.push(item.request.getId());
    }
    if (!result.pageInfo?.hasNextPage) return ids;
    if (!result.pageInfo.endCursor || result.pageInfo.endCursor === cursor) throw new Error("Could not paginate host history safely");
    cursor = result.pageInfo.endCursor;
  }
  throw new Error("Host has over 2,000 historical requests; narrow the selection before scanning");
}

// ===========================================================================
// Finding investigation — stage the opt-in RCE proofs from a stored finding
// ===========================================================================
//
// Ported from the v2.0.x line (bounded form on the current finding model):
// turns a passive candidate (JSF view-state / Spring4Shell binding) into a
// staged active investigation that drives the opt-in proof checks. A JSF
// target walks triage -> DNS proof -> (opt-in) RCE proof, and the RCE stage is
// gated on a request-specific DNS confirmation; Spring4Shell goes straight to
// its opt-in JSP proof. Each stage starts a single-request active scan with an
// explicit check selection and crawling/discovery disabled.

const JSF_FIELD = /\b(jsf_tree_64|jsf_state_64|javax\.faces\.ViewState)\b/i;

function investigationKind(finding: StoredFinding | undefined): "jsf" | "spring4shell" | undefined {
  if (finding?.checkID === "java-deser-watch" && finding.name === "JSF serialized ViewState observed") return "jsf";
  if (finding && ["jsf-deser-active-triage", "jsf-deser-dns-proof"].includes(finding.checkID)) return "jsf";
  if (finding?.checkID === "spring4shell-passive") return "spring4shell";
  return undefined;
}

type InvestigationOccurrence = {
  requestID: string;
  path: string;
  method: string;
  triageEligible: boolean;
  proofEligible: boolean;
  dnsConfirmed: boolean;
};

const normalizeHost = (value: unknown): string => String(value ?? "").trim().toLowerCase().replace(/\.$/, "");

export async function apiGetFindingInvestigation(_sdk: unknown, findingID: string) {
  const store = FindingsStore.get();
  const finding = store.get(findingID);
  const kind = investigationKind(finding);
  if (!finding || !kind) throw new Error("Este achado não possui um módulo de validação profunda associado");
  const sdk = getSDK();
  const host = normalizeHost(finding.host);
  const occurrences: InvestigationOccurrence[] = [];
  const seen = new Set<string>();
  const peers = store
    .getAll()
    .filter(
      (candidate) =>
        candidate.checkID === finding.checkID &&
        candidate.name === finding.name &&
        candidate.validationStatus === finding.validationStatus &&
        normalizeHost(candidate.host) === host,
    );
  for (const peer of peers) {
    const id = peer.requestID;
    if (!id || seen.has(id)) continue;
    const entry = await sdk.requests.get(id);
    const request = entry?.request;
    if (!request || !sdk.requests.inScope(request) || normalizeHost(request.getHost?.()) !== host) continue;
    const path = request.getPath?.() ?? peer.path ?? "/";
    if (peer.path && path !== peer.path) continue;
    seen.add(id);
    const body = request.getBody?.()?.toText?.() ?? "";
    const query = request.getQuery?.() ?? "";
    const triageEligible = kind === "jsf" && JSF_FIELD.test(`${query}\n${body}`);
    const proofEligible = kind === "jsf" ? request.getMethod?.() === "POST" && /(^|&)jsf_tree_64=/i.test(body) : true;
    const dnsConfirmed =
      kind === "jsf" &&
      store
        .getAll()
        .some(
          (candidate) =>
            candidate.checkID === "jsf-deser-dns-proof" &&
            candidate.validationStatus === "validated" &&
            normalizeHost(candidate.host) === host &&
            candidate.path === path,
        );
    occurrences.push({ requestID: id, path, method: request.getMethod?.() ?? "?", triageEligible, proofEligible, dnsConfirmed });
  }
  if (store.get(findingID) !== finding) throw new Error("Achado indisponível após mudança de projeto");
  return { findingID, kind, name: finding.name, host, occurrences };
}

export async function apiStartFindingInvestigation(
  _sdk: unknown,
  findingID: string,
  requestID: string,
  stage: string,
  consent = false,
): Promise<string> {
  const plan = await apiGetFindingInvestigation(_sdk, findingID);
  const target = plan.occurrences.find((item) => item.requestID === requestID);
  if (!target) throw new Error("Escolha uma request original em scope deste achado");
  if (typeof consent !== "boolean") throw new Error("Opt-in inválido");
  const selected: ScanSelection = {
    checkIDs: [],
    crawl: false,
    directoryBruteforce: false,
    loginSqlProbes: false,
    spring4ShellWriteProbe: false,
    jsfRceProof: false,
  };
  if (plan.kind === "jsf") {
    if (stage === "triage" && target.triageEligible) selected.checkIDs = ["jsf-deser-active-triage"];
    else if (stage === "dns" && target.proofEligible) selected.checkIDs = ["jsf-deser-dns-proof"];
    else if (stage === "rce" && target.proofEligible && target.dnsConfirmed && consent) {
      selected.checkIDs = ["jsf-deser-rce-proof"];
      selected.jsfRceProof = true;
    } else {
      throw new Error(
        "Etapa indisponível: use uma POST com jsf_tree_64; RCE exige DNS confirmado na mesma request original e opt-in explícito",
      );
    }
  } else if (plan.kind === "spring4shell" && stage === "jsp" && consent) {
    selected.checkIDs = ["spring4shell-jsp-proof"];
    selected.spring4ShellWriteProbe = true;
  } else {
    throw new Error("Prova Spring4Shell exige opt-in explícito nesta execução");
  }
  return apiStartActiveScan(_sdk, [target.requestID], selected);
}

export type ScanSelection = {
  checkIDs: string[];
  crawl?: boolean;
  directoryBruteforce?: boolean;
  loginSqlProbes?: boolean;
  spring4ShellWriteProbe?: boolean;
  jsfRceProof?: boolean;
};

export async function apiStartActiveScan(
  _sdk: unknown,
  requestIDs: string[],
  scanSelection?: ScanSelection,
) {
  // Per-scan selection and destructive opt-in gates (ported from v2.0.x).
  // Evaluated first so an opt-in violation rejects before any store or SDK
  // access. When no selection is passed the scan runs every enabled check,
  // preserving the previous behaviour.
  let selectedCheckIDs: Set<string> | undefined;
  let allowSpring4ShellWriteProbe = false;
  let allowJsfRceProof = false;
  if (scanSelection !== undefined) {
    if (
      typeof scanSelection !== "object" ||
      scanSelection === null ||
      !Array.isArray(scanSelection.checkIDs)
    ) {
      throw new Error("Explicit scan selection required");
    }
    if (!scanSelection.checkIDs.every((id) => typeof id === "string" && id.length > 0)) {
      throw new Error("Scan selection contains an invalid check ID");
    }
    const ids = new Set(scanSelection.checkIDs);
    if (ids.size !== scanSelection.checkIDs.length) {
      throw new Error("Duplicate check selected");
    }
    allowSpring4ShellWriteProbe = scanSelection.spring4ShellWriteProbe === true;
    if (ids.has("spring4shell-jsp-proof") !== allowSpring4ShellWriteProbe) {
      throw new Error(
        "Spring4Shell JSP proof requires both its check and the per-scan JSP write opt-in",
      );
    }
    allowJsfRceProof = scanSelection.jsfRceProof === true;
    if (ids.has("jsf-deser-rce-proof") !== allowJsfRceProof) {
      throw new Error("JSF RCE proof requires both its check and the per-scan RCE opt-in");
    }
    selectedCheckIDs = ids;
  }

  const sdk = getSDK();
  const configStore = ConfigStore.get();
  const checksStore = ChecksStore.get();
  const scannerStore = ScannerStore.get();
  const findingsStore = FindingsStore.get();

  const userConfig = configStore.getUserConfig();
  if (userConfig.scanMode === "passive") {
    throw new Error("Passive profile selected; active scan is disabled");
  }
  if (requestIDs.length === 0) throw new Error("No requests selected for active scan");
  for (const id of requestIDs) {
    const entry = await sdk.requests.get(id);
    if (!entry || !sdk.requests.inScope(entry.request)) {
      throw new Error(`Active scan blocked: request ${id} is missing or outside Caido scope`);
    }
  }
  const activeChecks = checksStore.select({ type: "active", overrides: userConfig.activeOverrides });
  const passiveChecks = checksStore.select({ type: "passive", overrides: userConfig.passive.overrides });
  const availableChecks = [...activeChecks, ...passiveChecks];
  if (selectedCheckIDs !== undefined) {
    const availableIDs = new Set(availableChecks.map((check) => check.metadata.id));
    const unavailable = [...selectedCheckIDs].filter((id) => !availableIDs.has(id));
    if (unavailable.length > 0) {
      throw new Error(`Selected checks unavailable or disabled: ${unavailable.join(", ")}`);
    }
  }
  const allChecks = selectedCheckIDs
    ? availableChecks.filter((check) => selectedCheckIDs!.has(check.metadata.id))
    : availableChecks;
  const budget = scanBudgetForProfile(userConfig.scanMode);

  const registry = createRegistry();
  for (const check of allChecks) {
    registry.register(check);
  }

  const config: ScanConfig = {
    aggressivity: userConfig.scanMode === "light" ? ScanAggressivity.LOW
      : userConfig.scanMode === "medium" ? ScanAggressivity.MEDIUM : ScanAggressivity.HIGH,
    profile: userConfig.scanMode,
    scopeIDs: [],
    concurrentChecks: userConfig.defaults.concurrentChecks,
    maxRequests: budget.maxRequests,
    maxDiscoveredTargets: budget.maxDiscoveredTargets,
    allowLoginSqlProbes: userConfig.defaults.allowLoginSqlProbes,
    allowSpring4ShellWriteProbe,
    allowJsfRceProof,
    allowCrawling: scanSelection?.crawl === true,
    allowDirectoryBruteforce: scanSelection?.directoryBruteforce === true,
    selectedCheckIDs: selectedCheckIDs ? [...selectedCheckIDs] : undefined,
    concurrentRequests: userConfig.defaults.concurrentRequests,
    concurrentTargets: userConfig.defaults.concurrentTargets,
    requestsDelayMs: userConfig.defaults.requestsDelayMs,
    scanTimeout: 30 * 60,
    checkTimeout: 5 * 60,
    requestTimeout: userConfig.requestTimeout,
    motor: userConfig.motor,
    severities: ["info", "low", "medium", "high", "critical"],
  };

  const runnable = registry.create(sdk, config);
  const sessionId = createPrefixedRandomId("ascan-");

  scannerStore.addSession({
    id: sessionId,
    status: "running",
    config,
    requestIDs,
    discoveredTargets: 0,
    findings: [],
    checksTotal: allChecks.length * requestIDs.length,
    checksCompleted: 0,
    progress: [],
    requestLogs: [],
    requestsTotal: 0,
    startedAt: Date.now(),
  });
  scannerStore.addRunnable(sessionId, runnable);

  runnable.on("scan:request-log", (entry) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const index = session.requestLogs.findIndex((item) => item.id === entry.id);
    if (index >= 0) session.requestLogs[index] = entry;
    else {
      session.requestLogs.push(entry);
      session.requestsTotal += 1;
      if (session.requestLogs.length > 200) session.requestLogs.shift();
    }
  });

  runnable.on("scan:target-discovered", ({ checksTotal }) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    session.discoveredTargets = (session.discoveredTargets ?? 0) + 1;
    session.checksTotal += checksTotal;
  });

  runnable.on("scan:check-started", ({ checkID, targetRequestID }) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    session.progress.push({
      checkID,
      targetRequestID,
      status: "running",
      findings: 0,
      requestsSent: 0,
    });
  });

  runnable.on("scan:check-progress", ({ checkID, targetRequestID, stepName, requestsSent }) => {
    const session = scannerStore.getSession(sessionId);
    const entry = session?.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID && p.status === "running",
    );
    if (entry) {
      entry.stepName = stepName;
      entry.requestsSent = requestsSent;
    }
  });

  runnable.on("scan:check-skipped", () => {
    const session = scannerStore.getSession(sessionId);
    if (session) session.checksCompleted += 1;
  });

  runnable.on("scan:check-finished", ({ checkID, targetRequestID }) => {
    const completion = checksStore.getMetadata().find((check) => check.id === checkID)?.completionCoverage;
    CoverageStore.get().recordCompletion(checkID, targetRequestID, completion);
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID,
    );
    if (entry) entry.status = "completed";
    session.checksCompleted += 1;
  });

  runnable.on("scan:check-failed", ({ checkID, targetRequestID, errorMessage }) => {
    CoverageStore.get().recordFailure(checkID, targetRequestID);
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID,
    );
    if (entry) {
      entry.status = "failed";
      entry.errorMessage = errorMessage;
    } else session.progress.push({ checkID, targetRequestID, status: "failed", findings: 0, errorMessage });
    session.checksCompleted += 1;
  });

  runnable.on("scan:finding", async ({ finding, checkID, targetRequestID }) => {
    CoverageStore.get().recordFinding(checkID, targetRequestID, finding.validationStatus);
    const session = scannerStore.getSession(sessionId);
    if (session) {
      session.findings.push(finding);
      const entry = session.progress.find(
        (p) => p.checkID === checkID && p.targetRequestID === targetRequestID,
      );
      if (entry) entry.findings += 1;
    }

    const reqResp = await sdk.requests.get(finding.correlation.requestID);
    if (!reqResp || scannerStore.getSession(sessionId) !== session) return;

    const stored = storedFindingFor(finding, {
      id: createPrefixedRandomId("find-"),
      checkID,
      sessionID: sessionId,
      requestID: finding.correlation.requestID,
      historyRequestID: targetRequestID,
      host: reqResp.request.getHost(),
      path: reqResp.request.getPath(),
      detectedAt: Date.now(),
    });
    const isNew = findingsStore.add(stored);
    if (!isNew) return;

    // Publish only actively confirmed vulnerabilities as native Caido findings,
    // grouped per host; candidates stay in the plugin panel.
    if (isConfirmedVulnerability(stored)) {
      void publishConfirmedFinding(sdk as never, stored, reqResp.request).catch((error) => {
        handleAutomaticPublicationError(sdk as never, stored, error);
      });
    }
  });

  void runnable.run(requestIDs).then((result) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    if (session.status === "stopping") {
      session.status = "cancelled";
      session.finishedAt = Date.now();
      return;
    }
    switch (result.kind) {
      case "Finished":
        session.status = "completed";
        session.finishedAt = Date.now();
        break;
      case "Interrupted":
        session.status = result.reason === "RequestLimit" ? "completed" : "cancelled";
        session.interruptReason = result.reason;
        if (result.reason === "RequestLimit") session.error = "Limite de requests atingido";
        session.finishedAt = Date.now();
        break;
      case "Error":
        session.status = "failed";
        session.error = result.error;
        session.finishedAt = Date.now();
        sdk.console.error(`OffensIA scan ${sessionId} failed: ${result.error}`);
        break;
    }
  }).catch((error: unknown) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    session.status = "failed";
    session.error = error instanceof Error ? error.message : String(error);
    session.finishedAt = Date.now();
    sdk.console.error(`OffensIA scan ${sessionId} failed: ${session.error}`);
  });

  return sessionId;
}

export async function apiCancelScanSession(_sdk: unknown, id: string) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || (session.status !== "running" && session.status !== "paused")) return;
  session.status = "stopping";
  const runnable = store.getRunnable(id);
  await runnable?.cancel("Cancelled");
}

export function apiPauseScanSession(_sdk: unknown, id: string) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || session.status !== "running") return;
  store.getRunnable(id)?.pause();
  session.status = "paused";
}

export function apiResumeScanSession(_sdk: unknown, id: string) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || session.status !== "paused") return;
  store.getRunnable(id)?.resume();
  session.status = "running";
}

export async function apiDeleteScanSession(_sdk: unknown, id: string) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session) return;
  if (session.status === "running" || session.status === "paused" || session.status === "stopping") {
    await store.getRunnable(id)?.cancel("Cancelled");
  }
  store.deleteSession(id);
}
