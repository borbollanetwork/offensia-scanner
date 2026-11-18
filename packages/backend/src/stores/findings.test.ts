import { describe, expect, it } from "vitest";
import type { StoredFinding } from "shared";

import { FindingsStore } from "./findings";

describe("sensitive finding dedupe", () => {
  it("keeps distinct paths and values, suppressing exact repeats", () => {
    const store = FindingsStore.get();
    store.clear();
    const finding: StoredFinding = {
      id: "a", name: "E-mail address disclosed", description: "alice@example.test",
      severity: "info", checkID: "sensitive-discoverer", sessionID: "scan",
      requestID: "request-1", host: "example.test", path: "/api/users", detectedAt: 1, validationStatus: "informational",
    };
    expect(store.add(finding)).toBe(true);
    expect(store.add({ ...finding, id: "b", requestID: "request-2" })).toBe(false);
    expect(store.add({ ...finding, id: "c", path: "/download/users.csv" })).toBe(true);
    expect(store.add({ ...finding, id: "d", description: "bob@example.test" })).toBe(true);
    store.clear();
  });
});

describe("active finding dedupe", () => {
  it("keeps the same check on distinct paths", () => {
    const store = FindingsStore.get();
    store.clear();
    const finding: StoredFinding = {
      id: "first", name: "Potential SQL injection", description: "differential",
      severity: "high", checkID: "boolean-blind-sqli", sessionID: "scan",
      requestID: "request-1", host: "example.test", path: "/item", detectedAt: 1, validationStatus: "suspected",
    };
    expect(store.add(finding)).toBe(true);
    expect(store.add({ ...finding, id: "duplicate", requestID: "request-2" })).toBe(false);
    expect(store.add({ ...finding, id: "other-path", path: "/search" })).toBe(true);
    store.clear();
  });
});
