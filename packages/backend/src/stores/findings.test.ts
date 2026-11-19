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

describe("occurrence accumulation", () => {
  it("folds a repeated host-level finding into one entry retaining every request", () => {
    const store = FindingsStore.get();
    store.clear();
    const make = (id: string, requestID: string, path: string): StoredFinding => ({
      id, name: "JSF serialized ViewState observed", description: "d", severity: "info",
      checkID: "java-deser-watch", sessionID: "s", requestID, historyRequestID: requestID,
      host: "lab.invalid", path, detectedAt: 1, validationStatus: "suspected",
    });
    expect(store.add(make("a", "41", "/view"))).toBe(true);
    expect(store.add(make("b", "42", "/other"))).toBe(false);
    expect(store.getAll()).toHaveLength(1);
    expect(store.getAll()[0]?.occurrences?.map((o) => o.requestID).sort()).toEqual(["41", "42"]);
    store.clear();
  });

  it("accumulates affected cookies across requests for a host-grouped cookie issue", () => {
    const store = FindingsStore.get();
    store.clear();
    const make = (id: string, cookie: string, requestID: string): StoredFinding => ({
      id, name: "SameSite missing", description: "d", severity: "info",
      checkID: "cookie-samesite", sessionID: "s", requestID, host: "lab.invalid", path: "/",
      detectedAt: 1, validationStatus: "suspected", groupKey: "samesite",
      affectedCookies: [{ name: cookie, issue: "samesite", requestID }],
    });
    expect(store.add(make("a", "SESSION", "41"))).toBe(true);
    expect(store.add(make("b", "PREF", "42"))).toBe(false);
    expect(store.getAll()).toHaveLength(1);
    expect(store.getAll()[0]?.affectedCookies?.map((c) => c.name)).toEqual(["SESSION", "PREF"]);
    store.clear();
  });
});
