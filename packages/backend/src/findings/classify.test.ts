import { describe, expect, it, vi } from "vitest";
import type { StoredFinding } from "shared";

import { handleAutomaticPublicationError, isConfirmedVulnerability, publishConfirmedFinding, reporterForFinding, storedFindingFor } from "./classify";

const fields = { id: "f1", checkID: "c", sessionID: "s", requestID: "r1", host: "api.example.test", path: "/x", detectedAt: 1 };

describe("storedFindingFor classification", () => {
  it("demotes an unconfirmed high-severity signal to informational with a suggested severity", () => {
    const stored = storedFindingFor({ name: "n", description: "d", severity: "high", validationStatus: "suspected" }, fields);
    expect(stored.severity).toBe("info");
    expect(stored.suggestedSeverity).toBe("high");
    expect(stored.validationStatus).toBe("suspected");
    expect(stored.confirmationMethod).toBeUndefined();
  });

  it("keeps a validated ranked finding as a confirmed vulnerability", () => {
    const stored = storedFindingFor({ name: "n", description: "d", severity: "medium", validationStatus: "validated" }, fields);
    expect(stored.severity).toBe("medium");
    expect(stored.validationStatus).toBe("validated");
    expect(stored.confirmationMethod).toBe("automatic");
    expect(isConfirmedVulnerability(stored)).toBe(true);
  });

  it("treats exploitable as confirmed and an info-severity validated signal as informational", () => {
    expect(isConfirmedVulnerability(storedFindingFor({ name: "n", description: "d", severity: "critical", validationStatus: "exploitable" }, fields))).toBe(true);
    const infoValidated = storedFindingFor({ name: "n", description: "d", severity: "info", validationStatus: "validated" }, fields);
    expect(infoValidated.severity).toBe("info");
    expect(infoValidated.validationStatus).toBe("informational");
  });
});

describe("native publication grouped per host", () => {
  const confirmed = (id: string, host: string): StoredFinding => ({
    id, name: "SQL injection", description: "proof", severity: "high", validationStatus: "validated",
    checkID: "boolean-blind-sqli", sessionID: "s", requestID: "r", host, path: "/p", detectedAt: 1,
  });

  it("builds a host reporter and normalizes the host", () => {
    expect(reporterForFinding({ host: "API.Example.Test." })).toBe("OffensIA Scanner · api.example.test");
    expect(reporterForFinding({ host: "" }, { getHost: () => "Fallback.Test" })).toBe("OffensIA Scanner · fallback.test");
    expect(() => reporterForFinding({ host: "" })).toThrow(/host/i);
  });

  it("publishes a confirmed finding once with a per-host reporter and stable dedupeKey", async () => {
    const create = vi.fn(async (_input: Record<string, unknown>) => ({ getId: () => "native-1" }));
    const sdk = { findings: { create } };
    const stored = confirmed("a", "api.example.test");
    await publishConfirmedFinding(sdk, stored, { getHost: () => "api.example.test" });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toMatchObject({ reporter: "OffensIA Scanner · api.example.test", dedupeKey: "offensia-confirmed:a" });
    expect(stored.nativeFindingID).toBe("native-1");
    // idempotent: a second publish does not create again
    await publishConfirmedFinding(sdk, stored, { getHost: () => "api.example.test" });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("refuses to publish an unconfirmed finding", async () => {
    const sdk = { findings: { create: vi.fn() } };
    await expect(publishConfirmedFinding(sdk, { ...confirmed("b", "h"), validationStatus: "suspected", severity: "info" }, { getHost: () => "h" })).rejects.toThrow(/confirmed/i);
  });

  it("demotes a finding whose automatic publication failed", () => {
    const stored = confirmed("c", "h");
    handleAutomaticPublicationError({ console: { error: () => {} } }, stored, new Error("boom"));
    expect(stored.severity).toBe("info");
    expect(stored.validationStatus).toBe("suspected");
    expect(stored.publicationError).toBe("boom");
  });
});
