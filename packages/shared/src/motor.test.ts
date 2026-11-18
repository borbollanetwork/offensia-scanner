import { describe, expect, it } from "vitest";

import {
  defaultMotorConfig,
  normalizeMotorConfig,
  type CoverageRecord,
} from "./motor";

const ZONE = "47bb8761-e40b-42c2-8c98-a448f492df70.dnshook.site";

describe("defaultMotorConfig", () => {
  it("uses bounded active execution with lab disabled and no secrets", () => {
    const config = defaultMotorConfig();
    expect(config.mode).toBe("active-bounded");
    expect(config.maxRequests).toBeLessThanOrEqual(10000);
    expect(config.lab.enabled).toBe(false);
    expect(config.oob.zones).toEqual([]);
    expect(config.browser.enabled).toBe(false);
    expect(JSON.stringify(config)).not.toMatch(/api[-_]?key|password|secret/i);
  });
});

describe("normalizeMotorConfig", () => {
  it("rejects invalid limits, zones and remote plaintext callbacks", () => {
    expect(() => normalizeMotorConfig({ maxRequests: -1 })).toThrow(/maxRequests/i);
    expect(() => normalizeMotorConfig({ oob: { provider: "dnshook", zones: ["invalid.example"] } })).toThrow(/zone/i);
    expect(() => normalizeMotorConfig({ oob: { provider: "generic-json", callbackApiUrl: "http://remote.example/{zone}" } })).toThrow(/https/i);
  });

  it("accepts DNSHook and local JSON callback configurations", () => {
    const dnshook = normalizeMotorConfig({ oob: { provider: "dnshook", zones: [ZONE] } });
    expect(dnshook.oob.zones).toEqual([ZONE]);

    const generic = normalizeMotorConfig({
      oob: { provider: "generic-json", callbackApiUrl: "http://localhost:8080/{zone}" },
    });
    expect(generic.oob.callbackApiUrl).toBe("http://localhost:8080/{zone}");
  });
});

describe("CoverageRecord", () => {
  it("supports explicit positive, negative and blocked states", () => {
    const states: CoverageRecord["status"][] = [
      "passed", "failed", "blocked", "not-applicable", "not_tested",
      "tested_negative", "suspected", "validated",
    ];
    expect(states).toHaveLength(8);
  });
});
