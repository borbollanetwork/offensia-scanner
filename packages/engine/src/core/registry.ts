import type { SDK } from "caido:plugin";
import type { ScanConfig } from "shared";

import type { Check, ScanRegistry, ScanRunnable } from "../types";
import { RequestPolicy } from "./request-policy";

export function createRegistry(): ScanRegistry {
  const checks: Check[] = [];

  return {
    register: (check: Check) => {
      checks.push(check);
    },
    create: (sdk: SDK, config: ScanConfig): ScanRunnable => {
      // Simplified runnable — the full implementation
      // handles concurrency, deduplication, and scheduling
      const findings: import("../types").Finding[] = [];
      const listeners = new Map<string, Function[]>();
      let cancelled = false;
      let paused = false;
      let resumeWaiters: Array<() => void> = [];
      const wake = () => {
        const waiters = resumeWaiters;
        resumeWaiters = [];
        for (const resolve of waiters) resolve();
      };
      const waitIfPaused = async () => {
        while (paused && !cancelled) await new Promise<void>((resolve) => resumeWaiters.push(resolve));
      };
      // Holds a reference so dedupe keys persist across runs (e.g. the
      // per-project passive map). Host-level checks then fire once per host
      // instead of once per proxied asset.
      let dedupeKeys = new Map<string, Set<string>>();
      const history: import("../types").ExecutionHistory = [];
      const scopes = config.scopeIDs.length > 0 ? config.scopeIDs : undefined;
      let requestLogId = 0;
      let requestLimitReached = false;
      const maxRequests = Math.min(Math.max(config.maxRequests ?? 2000, 1), 10000);
      const requestPolicy = new RequestPolicy({ maxRequests, delayMs: config.requestsDelayMs });
      const createScopedSdk = (
        checkID: string,
        targetRequestID: string,
        progress: { stepName: string; requestsSent: number },
      ): SDK => {
        const scopedRequests = new Proxy(sdk.requests, {
          get(target, property) {
            if (property === "send") {
              return async (spec: Parameters<typeof target.send>[0], options?: Parameters<typeof target.send>[1]) => {
                await waitIfPaused();
                if (!("getMethod" in spec) || !(scopes === undefined ? target.inScope(spec) : target.inScope(spec, scopes))) {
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
                  path: spec.getPath().slice(0, 180),
                };
                runnable.emit("scan:request-log", { ...log, status: "pending" });
                progress.requestsSent += 1;
                runnable.emit("scan:check-progress", {
                  checkID,
                  targetRequestID,
                  stepName: progress.stepName,
                  requestsSent: progress.requestsSent,
                });
                try {
                  const timeoutMs = Math.min(Math.max((config.requestTimeout ?? 120) * 1000, 1000), 30000);
                  const result = await target.send(spec, { ...options, timeouts: { global: timeoutMs } });
                  const responseCode = result.response?.getCode();
                  if (responseCode === 429 || responseCode === 503) {
                    const retryAfter = result.response?.getHeader("Retry-After")?.[0];
                    const seconds = retryAfter === undefined ? 60 : Number(retryAfter);
                    await requestPolicy.afterResponse("rate-limit", Number.isFinite(seconds) ? Math.max(1, seconds * 1000) : 60000);
                  } else if (responseCode !== undefined && responseCode >= 500) {
                    await requestPolicy.afterResponse("server-error");
                  } else {
                    await requestPolicy.afterResponse("success");
                  }
                  if (requestPolicy.stopReason() !== undefined) {
                    requestLimitReached = true;
                    paused = false;
                    wake();
                  }
                  runnable.emit("scan:request-log", {
                    ...log,
                    status: "completed",
                    responseCode,
                    responseBytes: result.response?.getBody()?.length,
                    durationMs: Date.now() - at,
                  });
                  return result;
                } catch (error) {
                  await requestPolicy.afterResponse("failure");
                  if (requestPolicy.stopReason() !== undefined) {
                    requestLimitReached = true;
                    paused = false;
                    wake();
                  }
                  runnable.emit("scan:request-log", {
                    ...log,
                    status: "failed",
                    durationMs: Date.now() - at,
                    error: error instanceof Error && /timeout/i.test(error.message) ? "Timeout" : "Falha no envio",
                  });
                  throw error;
                }
              };
            }
            return Reflect.get(target, property, target);
          },
        });
        return new Proxy(sdk, {
          get(target, property) {
            if (property === "requests") return scopedRequests;
            return Reflect.get(target, property, target);
          },
        });
      };

      const runnable: ScanRunnable = {
        async run(requestIDs: string[]) {
          runnable.emit("scan:started", {});
          const queue = requestIDs.map((requestID) => ({ requestID, discovered: false }));
          const queuedIDs = new Set(requestIDs);
          const maxDiscovered = Math.min(Math.max(config.maxDiscoveredTargets ?? 20, 0), 100);
          let discoveredQueued = 0;
          const enqueueDiscovered = (requestID: string) => {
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
            if (!(scopes === undefined
              ? sdk.requests.inScope(reqResponse.request)
              : sdk.requests.inScope(reqResponse.request, scopes))) continue;

            const target = {
              request: reqResponse.request,
              response: reqResponse.response,
            };
            const applicableChecks = discovered ? checks.filter((check) => check.runOnDiscoveredTarget) : checks;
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
                    if (!existing) dedupeKeys.set(checkID, new Set());
                    dedupeKeys.get(checkID)!.add(key);
                  }
                } catch (error) {
                  runnable.emit("scan:check-failed", {
                    checkID,
                    targetRequestID: requestID,
                    errorCode: "PRECHECK_ERROR",
                    errorMessage: error instanceof Error ? error.message : "Unknown precheck error",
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
                      dependencies: { get: () => undefined },
                    },
                    config,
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
                      requestsSent: progress.requestsSent,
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
                    errorMessage: error instanceof Error ? error.message : "Unknown error",
                  });
                }
              }
            };
            const threads = Math.min(Math.max(config.concurrentChecks, 1), 4, applicableChecks.length);
            await Promise.all(Array.from({ length: threads }, () => worker()));
          }

          if (cancelled) {
            runnable.emit("scan:interrupted", { reason: "Cancelled" });
            return { kind: "Interrupted", reason: "Cancelled" as const, findings };
          }
          if (requestLimitReached) {
            runnable.emit("scan:interrupted", { reason: "RequestLimit" });
            return { kind: "Interrupted", reason: "RequestLimit" as const, findings };
          }

          runnable.emit("scan:finished", {});
          return { kind: "Finished", findings };
        },

        async estimate(requestIDs: string[]) {
          return { kind: "Ok", checksTotal: checks.length * requestIDs.length };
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
          // Adopt the caller's map by reference so keys recorded during this
          // run remain visible to future runnables sharing the same map.
          dedupeKeys = external;
        },

        getExecutionHistory() {
          return history;
        },

        on(event, callback) {
          const existing = listeners.get(event as string) ?? [];
          existing.push(callback as Function);
          listeners.set(event as string, existing);
        },

        emit(event, data) {
          const callbacks = listeners.get(event as string) ?? [];
          for (const cb of callbacks) {
            try {
              cb(data);
            } catch {}
          }
        },
      };

      return runnable;
    },
  };
}
