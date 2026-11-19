import { describe, expect, it, vi } from "vitest";
import type { SDK } from "caido:plugin";
import { ScanAggressivity, Severity, type ScanConfig } from "shared";

import { defineCheck } from "./define-check";
import { createRegistry } from "./registry";
import { continueWith, done } from "../utils/flow";

const config: ScanConfig = {
  aggressivity: ScanAggressivity.LOW,
  scopeIDs: [],
  concurrentChecks: 1,
  concurrentRequests: 1,
  concurrentTargets: 1,
  requestsDelayMs: 0,
  scanTimeout: 60,
  checkTimeout: 60,
  severities: [Severity.INFO],
};

function setup() {
  const spec = {
    getMethod: () => "GET",
    getHost: () => "example.test",
    getPath: () => "/",
  };
  const request = { toSpec: () => spec };
  const send = vi.fn(async () => ({ request: { getId: () => "sent" } }));
  const sdk = {
    requests: {
      get: async () => ({ request }),
      inScope: function (_request: unknown, scopeIDs?: string[]) {
        if (arguments.length > 1 && scopeIDs === undefined) {
          throw new Error("Error converting from js 'undefined' into type 'array'");
        }
        return true;
      },
      send,
    },
  } as unknown as SDK;
  const registry = createRegistry();
  registry.register(defineCheck(({ step }) => {
    step("first", async (state, context) => {
      await context.sdk.requests.send(context.target.request.toSpec());
      return continueWith({ nextStep: "second", state });
    });
    step("second", async (state, context) => {
      await context.sdk.requests.send(context.target.request.toSpec());
      return done({ state });
    });
    return {
      metadata: {
        id: "two-step", name: "Two steps", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 2, maxRequests: 2 },
      },
    };
  }));
  return { runnable: registry.create(sdk, config), send };
}

describe("scan pause and stop", () => {
  it("pauses before the next step and resumes it", async () => {
    const { runnable, send } = setup();
    let pausedOnce = false;
    runnable.on("scan:check-progress", ({ requestsSent }) => {
      if (requestsSent === 1 && !pausedOnce) {
        pausedOnce = true;
        runnable.pause();
      }
    });
    const run = runnable.run(["request-1"]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(send).toHaveBeenCalledTimes(1);
    runnable.resume();
    expect((await run).kind).toBe("Finished");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("wakes a paused scan when stopped", async () => {
    const { runnable, send } = setup();
    runnable.on("scan:check-progress", ({ requestsSent }) => {
      if (requestsSent === 1) runnable.pause();
    });
    const run = runnable.run(["request-1"]);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await runnable.cancel("Cancelled");
    expect((await run).kind).toBe("Interrupted");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("scan prechecks", () => {
  it("records failing predicates and dedupe keys, then continues", async () => {
    const request = { toSpec: () => ({ getMethod: () => "GET" }) };
    const sdk = {
      requests: {
        get: async () => ({ request }),
        inScope: () => true,
        send: vi.fn(),
      },
    } as unknown as SDK;
    const registry = createRegistry();
    const metadata = (id: string) => ({
      id, name: id, description: id, type: "active" as const,
      tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 0, maxRequests: 0 },
    });
    registry.register(defineCheck(({ step }) => {
      step("run", (state) => done({ state }));
      return { metadata: metadata("bad-predicate"), when: () => { throw new Error("predicate failed"); } };
    }));
    registry.register(defineCheck(({ step }) => {
      step("run", (state) => done({ state }));
      return { metadata: metadata("bad-dedupe"), dedupeKey: () => { throw new Error("dedupe failed"); } };
    }));
    registry.register(defineCheck(({ step }) => {
      step("run", (state) => done({ state }));
      return { metadata: metadata("good-check") };
    }));
    const runnable = registry.create(sdk, config);
    const failed: string[] = [];
    const finished: string[] = [];
    runnable.on("scan:check-failed", ({ checkID }) => failed.push(checkID));
    runnable.on("scan:check-finished", ({ checkID }) => finished.push(checkID));
    expect((await runnable.run(["request-1"])).kind).toBe("Finished");
    expect(failed).toEqual(["bad-predicate", "bad-dedupe"]);
    expect(finished).toEqual(["good-check"]);
  });
});

describe("scan limits", () => {
  it("runs only the configured number of checks and stops at the request cap", async () => {
    let active = 0;
    let peak = 0;
    let sent = 0;
    const spec = { getMethod: () => "GET", getHost: () => "example.test", getPath: () => "/" };
    const sdk = {
      requests: {
        get: async () => ({ request: { toSpec: () => spec } }),
        inScope: () => true,
        send: async () => {
          sent++;
          peak = Math.max(peak, ++active);
          await new Promise((resolve) => setTimeout(resolve, 10));
          active--;
          return { request: { getId: () => "sent" } };
        },
      },
    } as unknown as SDK;
    const registry = createRegistry();
    for (let i = 0; i < 3; i++) {
      registry.register(defineCheck(({ step }) => {
        step("probe", async (state, context) => {
          await context.sdk.requests.send(context.target.request.toSpec());
          return done({ state });
        });
        return { metadata: {
          id: `check-${i}`, name: `check-${i}`, description: "test", type: "active",
          tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 1, maxRequests: 1 },
        } };
      }));
    }
    const runnable = registry.create(sdk, { ...config, concurrentChecks: 2, maxRequests: 2 });
    const result = await runnable.run(["request-1"]);
    expect(result).toMatchObject({ kind: "Interrupted", reason: "RequestLimit" });
    expect(sent).toBe(2);
    expect(peak).toBe(2);
  });
});

describe("request scope", () => {
  it("does not send an active request when the seed is outside Caido scope", async () => {
    const spec = { getMethod: () => "GET", getHost: () => "example.test", getPath: () => "/" };
    const request = { toSpec: () => spec };
    const send = vi.fn();
    const sdk = { requests: {
      get: async () => ({ request }),
      inScope: () => false,
      send,
    } } as unknown as SDK;
    const registry = createRegistry();
    registry.register(defineCheck(({ step }) => {
      step("send", async (state, context) => {
        await context.sdk.requests.send(context.target.request.toSpec());
        return done({ state });
      });
      return { metadata: {
        id: "out-of-scope", name: "Out of scope", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 1, maxRequests: 1 },
      } };
    }));
    const runnable = registry.create(sdk, config);
    expect((await runnable.run(["request-1"])).kind).toBe("Finished");
    expect(send).not.toHaveBeenCalled();
  });
});

describe("discovered targets", () => {
  it("runs opted-in checks on one bounded, in-scope discovered request", async () => {
    const requests = new Map(["seed", "found", "extra"].map((id) => [id, {
      request: { getPath: () => `/${id}`, toSpec: () => ({ getMethod: () => "GET", getHost: () => "example.test", getPath: () => `/${id}` }) },
    }]));
    const sdk = {
      requests: { get: async (id: string) => requests.get(id), inScope: () => true, send: vi.fn() },
    } as unknown as SDK;
    const registry = createRegistry();
    let discoveryRuns = 0;
    const tested: string[] = [];
    registry.register(defineCheck(({ step }) => {
      step("discover", (state, context) => {
        discoveryRuns += 1;
        context.runtime.discovery.enqueue("found");
        context.runtime.discovery.enqueue("found");
        context.runtime.discovery.enqueue("extra");
        return done({ state });
      });
      return { metadata: {
        id: "discovery", name: "Discovery", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 0, maxRequests: 0 },
      } };
    }));
    registry.register(defineCheck(({ step }) => {
      step("test", (state, context) => {
        tested.push(context.target.request.getPath());
        return done({ state });
      });
      return { runOnDiscoveredTarget: true, metadata: {
        id: "injection", name: "Injection", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 0, maxRequests: 0 },
      } };
    }));
    const runnable = registry.create(sdk, { ...config, maxDiscoveredTargets: 1 });
    const discovered: string[] = [];
    runnable.on("scan:target-discovered", ({ requestID }) => discovered.push(requestID));
    expect((await runnable.run(["seed"])).kind).toBe("Finished");
    expect(discoveryRuns).toBe(1);
    expect(discovered).toEqual(["found"]);
    expect(tested).toEqual(["/seed", "/found"]);
  });

  it("does not run checks for a discovered request outside Caido scope", async () => {
    const sdk = { requests: {
      get: async (id: string) => ({ request: { getPath: () => `/${id}` } }),
      inScope: (request: { getPath: () => string }) => request.getPath() !== "/blocked",
      send: vi.fn(),
    } } as unknown as SDK;
    const registry = createRegistry();
    let executions = 0;
    registry.register(defineCheck(({ step }) => {
      step("discover", (state, context) => {
        context.runtime.discovery.enqueue("blocked");
        return done({ state });
      });
      return { metadata: {
        id: "discovery", name: "Discovery", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 0, maxRequests: 0 },
      } };
    }));
    registry.register(defineCheck(({ step }) => {
      step("test", (state) => { executions += 1; return done({ state }); });
      return { runOnDiscoveredTarget: true, metadata: {
        id: "injection", name: "Injection", description: "test", type: "active",
        tags: [], severities: [Severity.INFO], aggressivity: { minRequests: 0, maxRequests: 0 },
      } };
    }));
    const runnable = registry.create(sdk, { ...config, maxDiscoveredTargets: 1 });
    expect((await runnable.run(["seed"])).kind).toBe("Finished");
    expect(executions).toBe(1);
  });
});
