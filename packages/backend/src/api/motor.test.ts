import { beforeEach, describe, expect, it } from "vitest";

import { apiGetCoverage } from "./index";
import { checks } from "../checks";
import { ChecksStore } from "../stores/checks";
import { ConfigStore } from "../stores/config";
import { CoverageStore } from "../stores/coverage";

ChecksStore.get().register(...checks);

beforeEach(() => {
  CoverageStore.get().clear();
});

describe("apiGetCoverage", () => {
  it("returns explicit not_tested cells for registered checks", () => {
    const coverage = apiGetCoverage();
    expect(coverage.length).toBeGreaterThan(0);
    expect(coverage.every((cell) => cell.status === "not_tested")).toBe(true);
    expect(coverage.some((cell) => cell.checkID === "richfaces-deserialization")).toBe(true);
  });

  it("reflects real evidence and marks cells stale after configuration changes", () => {
    const store = CoverageStore.get();
    store.recordNegative("richfaces-deserialization", "baseline-request");
    let cell = apiGetCoverage().find((entry) => entry.checkID === "richfaces-deserialization");
    expect(cell?.status).toBe("tested_negative");
    expect(cell?.revisitWhen).toContain("parser_changes");

    store.recordFinding("richfaces-deserialization", "proof-request", "validated");
    cell = apiGetCoverage().find((entry) => entry.checkID === "richfaces-deserialization");
    expect(cell?.status).toBe("validated");
    expect(cell?.evidenceRequestID).toBe("proof-request");
    expect(cell?.confidence).toBe("high");

    store.markAllStale("configuration_changed");
    cell = apiGetCoverage().find((entry) => entry.checkID === "richfaces-deserialization");
    expect(cell?.stale).toBe(true);
    expect(cell?.revisitWhen).toContain("configuration_changed");
  });
});

describe("motor configuration", () => {
  it("updates valid OOB settings without persisting API keys", () => {
    const store = ConfigStore.get();
    const updated = store.updateUserConfig({
      motor: {
        oob: { provider: "dnshook", zones: ["47bb8761-e40b-42c2-8c98-a448f492df70.dnshook.site"] },
      } as never,
    });
    expect(updated.motor?.oob.zones).toHaveLength(1);
    expect(JSON.stringify(updated)).not.toMatch(/api[-_]?key|password|secret/i);
  });

  it("rejects invalid DNSHook zones", () => {
    expect(() => ConfigStore.get().updateUserConfig({ motor: { oob: { zones: ["invalid.example"] } } as never })).toThrow(/zone/i);
  });
});
