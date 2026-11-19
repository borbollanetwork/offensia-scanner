import { beforeEach, describe, expect, it } from "vitest";

import { CoverageStore } from "./coverage";

beforeEach(() => {
  CoverageStore.get().clear();
});

describe("completion coverage", () => {
  it("defaults recordCompletion to tested_negative", () => {
    const store = CoverageStore.get();
    store.recordCompletion("xss-reflected", "request-1");
    const cell = store.get("xss-reflected");
    expect(cell?.status).toBe("tested_negative");
    expect(cell?.evidenceRequestID).toBe("request-1");
  });

  it("round-trips explicit inconclusive and not-applicable completions", () => {
    const store = CoverageStore.get();
    store.recordCompletion("ssrf-basic", "request-2", "inconclusive");
    store.recordCompletion("http-smuggling", "request-3", "not-applicable");
    expect(store.get("ssrf-basic")?.status).toBe("inconclusive");
    expect(store.get("http-smuggling")?.status).toBe("not-applicable");
  });

  it("keeps an inconclusive finding inconclusive", () => {
    const store = CoverageStore.get();
    store.recordFinding("graphql-depth-limit", "proof-1", "inconclusive");
    expect(store.get("graphql-depth-limit")?.status).toBe("inconclusive");

    store.recordCompletion("graphql-depth-limit", "request-4");
    expect(store.get("graphql-depth-limit")?.status).toBe("inconclusive");
    expect(store.get("graphql-depth-limit")?.evidenceRequestID).toBe("proof-1");
  });

  it("does not overwrite validated or suspected cells with weaker completion", () => {
    const store = CoverageStore.get();
    store.recordFinding("boolean-blind-sqli", "proof-2", "validated");
    store.recordFinding("idor-pattern", "proof-3", "suspected");

    store.recordCompletion("boolean-blind-sqli", "request-5", "inconclusive");
    store.recordCompletion("idor-pattern", "request-6", "not-applicable");
    store.recordCompletion("boolean-blind-sqli", "request-7");

    expect(store.get("boolean-blind-sqli")?.status).toBe("validated");
    expect(store.get("boolean-blind-sqli")?.evidenceRequestID).toBe("proof-2");
    expect(store.get("idor-pattern")?.status).toBe("suspected");
    expect(store.get("idor-pattern")?.evidenceRequestID).toBe("proof-3");
  });

  it("exposes nonempty revisitWhen for low-confidence cells", () => {
    const store = CoverageStore.get();
    store.recordCompletion("cache-poisoning", "request-8");
    store.recordCompletion("log4shell", "request-9", "inconclusive");

    for (const checkID of ["cache-poisoning", "log4shell"]) {
      const cell = store.get(checkID);
      expect(cell?.confidence).toBe("low");
      expect(cell?.revisitWhen.length).toBeGreaterThan(0);
    }
  });
});
