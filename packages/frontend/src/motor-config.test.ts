import { readFileSync } from "fs";

import { describe, expect, it } from "vitest";

import { coverageSummary, findingPresentation, VERSION } from "./motor-config";
import * as motorConfig from "./motor-config";

describe("coverageSummary", () => {
  it("distinguishes blocked, inconclusive, negative and validated cells", () => {
    const summary = coverageSummary([
      { surface: "ssrf", checkID: "ssrf", status: "blocked" },
      { surface: "xss", checkID: "xss", status: "tested_negative" },
      { surface: "sqli", checkID: "sqli", status: "validated" },
      { surface: "desync", checkID: "desync", status: "inconclusive" as never },
    ]);
    expect(summary.blocked).toBe(1);
    expect(summary.tested_negative).toBe(1);
    expect(summary.validated).toBe(1);
    expect(summary.inconclusive).toBe(1);
  });
});

describe("findingPresentation", () => {
  it("separates highlights from validated vulnerabilities", () => {
    const highlight = findingPresentation({ name: "[HIGHLIGHT] RichFaces confirmed" });
    expect(highlight.isHighlight).toBe(true);
    expect(highlight.badge).toBe("HIGHLIGHT");
    const vulnerability = findingPresentation({ name: "RichFaces confirmed" });
    expect(vulnerability.isHighlight).toBe(false);
    expect(vulnerability.badge).not.toBe("HIGHLIGHT");
  });
});

describe("VERSION", () => {
  it("is 3.1.3", () => {
    expect(VERSION).toBe("3.1.3");
  });
});

describe("operator interface", () => {
  it("does not expose a Motor tab or manual OOB provisioning form", () => {
    const source = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    expect(source).not.toContain('"Motor"');
    expect(source).not.toContain("renderMotor");
    expect(source).not.toContain("MOTOR_FIELD_EXAMPLES");
    expect(source).not.toContain("MOTOR_QUICK_START");
    expect(source).not.toContain("Aguardando reconexão");
  });

  it("stops polling after three failures and exposes the real backend error", () => {
    const helpers = motorConfig as unknown as Record<string, (...args: unknown[]) => unknown>;
    expect(helpers.shouldStopPolling(1)).toBe(false);
    expect(helpers.shouldStopPolling(3)).toBe(true);
    expect(helpers.backendFailureMessage(new Error("QuickJS module failure"))).toBe("QuickJS module failure");
    expect(helpers.backendFailureMessage("backend offline")).toBe("backend offline");
  });
});
