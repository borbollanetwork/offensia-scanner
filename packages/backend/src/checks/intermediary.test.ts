import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import { cachePoisoning, crlfInjection, desyncOracle, prototypePollution } from "./_definitions/intermediary";

function contextWithResponses(responses: Array<{ body: string; code?: number; headers?: Record<string, string[]> }>) {
  let index = 0;
  const spec = {
    setHeader: () => undefined,
    setQuery: () => undefined,
    setPath: () => undefined,
  };
  const request = {
    toSpec: () => spec,
    getQuery: () => "input=1",
    getBody: () => undefined,
    getMethod: () => "GET",
    getId: () => "request-1",
  };
  const requests = {
    send: async () => {
      const response = responses[Math.min(index++, responses.length - 1)]!;
      return {
        request: { getId: () => `request-${index}` },
        response: {
          getCode: () => response.code ?? 200,
          getBody: () => ({ toText: () => response.body }),
          getHeader: (name: string) => response.headers?.[name],
        },
      };
    },
  };
  return {
    target: { request },
    config: { aggressivity: ScanAggressivity.LOW },
    sdk: { requests },
  } as unknown as RuntimeContext;
}

describe("cache poisoning and deception", () => {
  it("requires the marker in a clean request after a cache hit", async () => {
    const context = contextWithResponses([
      { body: "ok" },
      { body: "poisoned", headers: { "X-Cache": ["HIT"] } },
      { body: "poisoned", headers: { "X-Cache": ["HIT"] } },
    ]);
    const task = cachePoisoning.create(context);
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not validate reflection without a cached response", async () => {
    const task = cachePoisoning.create(contextWithResponses([
      { body: "ok" },
      { body: "poisoned" },
      { body: "ok" },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("CRLF injection", () => {
  it("requires a new raw response header", async () => {
    const task = crlfInjection.create(contextWithResponses([
      { body: "ok" },
      { body: "ok", headers: { "X-Injected": ["marker"] } },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("Prototype pollution", () => {
  it("requires a ghost property after the probe", async () => {
    const task = prototypePollution.create(contextWithResponses([
      { body: "ok" },
      { body: "{\"polluted\":true}" },
      { body: "{\"polluted\":true}" },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("desync oracle", () => {
  it("requires a smuggling-specific effect, not just a different status", () => {
    expect(desyncOracle({ baseline: "ok", ambiguous: "400 Bad Request", lab: true })).toBe(false);
    expect(desyncOracle({ baseline: "ok", ambiguous: "SMUGGLED response", lab: true })).toBe(true);
    expect(desyncOracle({ baseline: "ok", ambiguous: "SMUGGLED response", lab: false })).toBe(false);
  });
});
