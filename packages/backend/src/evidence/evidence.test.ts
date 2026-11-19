import { describe, expect, it } from "vitest";
import { Severity, type RuntimeContext } from "engine";

import { captureBaseline, normalizeBody } from "./baseline";
import { EvidenceBuilder } from "./builder";
import { newMarker, sanitizeText } from "./sanitize";

describe("baseline and normalization", () => {
  it("removes dynamic request metadata while preserving the marker", () => {
    const marker = newMarker("test");
    const body = `{"requestId":"abc-123","createdAt":"2026-11-17T12:00:00Z","marker":"${marker}"}`;
    const normalized = normalizeBody(body);
    expect(normalized).toContain(marker);
    expect(normalized).not.toContain("abc-123");
    expect(normalized).not.toContain("2026-11-17T12:00:00Z");
  });

  it("captures a normalized baseline with timing and status", async () => {
    const context = {
      sdk: { requests: { send: async () => ({
        request: { getId: () => "baseline-request" },
        response: {
          getCode: () => 200,
          getBody: () => ({ toText: () => "createdAt=2026-11-17T12:00:00Z marker=test" }),
        },
      }) } },
    } as unknown as RuntimeContext;
    const baseline = await captureBaseline(context, {} as never);
    expect(baseline.requestID).toBe("baseline-request");
    expect(baseline.status).toBe(200);
    expect(baseline.bodyNormalized).toBe("createdAt=<dynamic> marker=test");
    expect(baseline.durationMs).toBeGreaterThanOrEqual(0);
  });
});

describe("EvidenceBuilder", () => {
  it("keeps a result without oracle inconclusive", () => {
    const finding = new EvidenceBuilder({ checkID: "test", name: "Test finding", targetRequestID: "target" })
      .build("validated", Severity.HIGH);
    expect(finding.validationStatus).toBe("inconclusive");
  });

  it("builds a validated finding with control, probe and oracle", () => {
    const finding = new EvidenceBuilder({ checkID: "test", name: "Test finding", targetRequestID: "target" })
      .withControl({ requestID: "control", description: "negative control" })
      .withProbe({ requestID: "probe", payload: "marker" })
      .withOracle("unique marker observed")
      .build("validated", Severity.HIGH);
    expect(finding.validationStatus).toBe("validated");
    expect(finding.description).toContain("negative control");
    expect(finding.description).toContain("unique marker observed");
  });
});

describe("sanitizeText", () => {
  it("preserves complete sensitive data in local Findings by default", () => {
    const input = "Authorization: Bearer abcdefghijklmnop session=secret CPF 123.456.789-09 client_secret=abc123";
    expect(sanitizeText(input)).toBe(input);
  });

  it("redacts sensitive data only when explicitly exporting evidence", () => {
    const sanitized = sanitizeText("Authorization: Bearer abcdefghijklmnop session=secret CPF 123.456.789-09 client_secret=abc123 password=def456", { mode: "export" });
    expect(sanitized).not.toContain("abcdefghijklmnop");
    expect(sanitized).not.toContain("session=secret");
    expect(sanitized).not.toContain("123.456.789-09");
    expect(sanitized).toContain("client_secret=<redacted>");
    expect(sanitized).toContain("password=<redacted>");
  });

  it("creates unique markers with a stable prefix", () => {
    const first = newMarker("sqli");
    const second = newMarker("sqli");
    expect(first).toMatch(/^sqli-[a-f0-9]{12}$/);
    expect(second).not.toBe(first);
  });
});
