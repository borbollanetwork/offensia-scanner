import { describe, expect, it } from "vitest";
import { ScanAggressivity, Severity, type RuntimeContext } from "engine";

import { CORE_CHECK_IDS, createSsrfOobCheck, failOpenCheck, nosqlCheck, pathTraversalAdvanced, sqliTimeCheck, ssrfOobCheck, sstiCheck } from "./_definitions/core";
import { createDifferentialCheck } from "./_shared/differential";
import { defaultMotorConfig } from "shared";

const EXPECTED = [
  "ssrf-detection", "xxe-detection", "time-based-multi-sqli", "command-injection-advanced",
  "ssti-advanced", "insecure-deserialization", "nosql-injection", "ldap-injection",
  "xpath-injection", "ssi-injection", "path-traversal-advanced", "fail-open",
];

function requestSpec() {
  let query = "input=1";
  return {
    setQuery: (value: string) => { query = value; },
    getQuery: () => query,
  };
}

function contextWithResponses(responses: Array<{ code?: number; body: string | ((injectedValue?: string, previousInjectedValue?: string) => string); delayMs?: number }>, motor = defaultMotorConfig()) {
  const request = {
    getQuery: () => "input=1",
    getBody: () => undefined,
    getMethod: () => "GET",
    toSpec: requestSpec,
  };
  let index = 0;
  let previousInjectedValue: string | undefined;
  return {
    target: { request },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async (spec?: { getQuery: () => string }) => {
      const response = responses[Math.min(index++, responses.length - 1)]!;
      if (response.delayMs) await new Promise((resolve) => setTimeout(resolve, response.delayMs));
      const injectedValue = spec ? new URLSearchParams(spec.getQuery()).get("input") ?? undefined : undefined;
      const body = typeof response.body === "function" ? response.body(injectedValue, previousInjectedValue) : response.body;
      previousInjectedValue = injectedValue;
      return {
        request: { getId: () => `request-${index}` },
        response: { getCode: () => response.code ?? 200, getBody: () => ({ toText: () => body }) },
      };
    } } },
  } as unknown as RuntimeContext;
}

describe("core injection registration", () => {
  it("maps all 12 core families exactly once", () => {
    expect(new Set(CORE_CHECK_IDS).size).toBe(12);
    for (const id of EXPECTED) expect(CORE_CHECK_IDS).toContain(id);
  });
});

describe("Payload Forge integration", () => {
  it("executes a generated payload variant in a differential check", async () => {
    const check = createDifferentialCheck({
      id: "forge-integration",
      name: "Forge integration",
      description: "Executes a generated variant",
      tags: [],
      severities: [Severity.LOW],
      payloads: [],
      family: {
        id: "forge-test",
        baseValues: ["forged-value"],
        risk: "low",
        oracle: "generated value observed",
        negativeControl: "baseline",
        maxRequests: 1,
      },
      evaluate: (input) => ({
        name: "Generated payload observed",
        description: input.payload,
        severity: Severity.LOW,
        validationStatus: "validated",
        correlation: { requestID: input.requestID, locations: [] },
      }),
    });
    const task = check.create(contextWithResponses([{ body: "ok" }, { body: "forged-response" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.description).toMatch(/forged|Zm9yZ2VkLXZhbHVl/);
  });
});

describe("SSTI differential check", () => {
  it("validates calculated output but not reflected literal expressions", async () => {
    const task = sstiCheck.create(contextWithResponses([{ body: "ok" }, { body: "1779547" }]));
    await task.tick();
    await task.tick();
    const result = await task.tick();
    expect(result.status).toBe("done");
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("SQLi timing check", () => {
  it("requires a delay above the baseline", async () => {
    const motor = defaultMotorConfig();
    motor.timingThresholdMs = 1;
    const task = sqliTimeCheck.create(contextWithResponses([{ body: "ok" }, { body: "ok" }, { body: "ok", delayMs: 5 }, { body: "ok", delayMs: 10 }], motor));
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("SQLi zero-delay control", () => {
  it("does not validate a zero-delay response", async () => {
    const task = sqliTimeCheck.create(contextWithResponses([{ body: "ok" }, { body: "ok" }, { body: "ok" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("NoSQL check", () => {
  it("uses a logical differential instead of parser errors", async () => {
    const task = nosqlCheck.create(contextWithResponses([{ body: "CastError" }, { body: "CastError" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("SSRF OOB check", () => {
  it("blocks when no OOB zone is configured", async () => {
    const task = ssrfOobCheck.create(contextWithResponses([{ body: "ok" }]));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });

  it("validates only a correlated callback", async () => {
    const motor = defaultMotorConfig();
    motor.oob.zones = ["47bb8761-e40b-42c2-8c98-a448f492df70.dnshook.site"];
    const provider = {
      zone: motor.oob.zones[0]!,
      healthCheck: async () => true,
      createUniqueHost: () => "dw-test.example.org",
      eventsSince: async () => [{ type: "dns" as const, hostname: "dw-test.example.org", createdAt: Date.now() }],
    };
    const task = createSsrfOobCheck(() => provider).create(contextWithResponses([{ body: "ok" }], motor));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("Path traversal canary", () => {
  it("confirms the canary in an independent read", async () => {
    const task = pathTraversalAdvanced.create(contextWithResponses([
      { body: "ok" },
      { body: "canary" },
      { body: (_injectedValue, previousInjectedValue) => `canary ${previousInjectedValue ?? ""}` },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("Fail-open check", () => {
  it("rejects generic 5xx responses without an authz consequence", async () => {
    const task = failOpenCheck.create(contextWithResponses([{ code: 500, body: "failure" }, { code: 500, body: "failure" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
