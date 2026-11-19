import { describe, expect, it } from "vitest";

import { scanSensitiveBody } from "./index";

describe("scanSensitiveBody", () => {
  it("shows complete synthetic matches in findings", () => {
    const key = "AKIAABCDEFGHIJKLMNOP";
    const body = `contact alice@example.test CPF 111.444.777-35 key ${key}`;
    const findings = scanSensitiveBody(body, "request-test");
    expect(findings.some((f) => f.name.includes("AWS Access Key ID"))).toBe(true);
    expect(findings.some((f) => f.name.includes("Brazilian CPF"))).toBe(true);
    expect(findings.some((f) => f.name.includes("E-mail address"))).toBe(true);
    const descriptions = findings.map((f) => f.description).join("\n");
    expect(descriptions).toContain(key);
    expect(descriptions).toContain("111.444.777-35");
    expect(descriptions).toContain("alice@example.test");
    expect(descriptions).not.toContain("[REDACTED:");
  });

  it("detects credentials in API and file response text without a MIME filter", () => {
    const url = "postgres://reporter:N8jQ4zP1vA7mR2xK9@db.internal:5432/app";
    const token = "pypi-" + "A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6";
    const findings = scanSensitiveBody(`{"database":"${url}","package":"${token}"}`, "file-request");
    expect(findings.some((f) => f.name.includes("Database URL"))).toBe(true);
    expect(findings.some((f) => f.name.includes("PyPI"))).toBe(true);
    expect(findings.some((f) => f.name.includes("E-mail address"))).toBe(false);
    expect(findings.some((f) => f.name.includes("code comment"))).toBe(false);
    expect(findings.map((f) => f.description).join("\n")).toContain(url);
  });

  it("rejects low-entropy and placeholder generic assignments", () => {
    const findings = scanSensitiveBody('api_key="AAAAAAAAAAAAAAAA" token="example_placeholder_12345"', "request-test");
    expect(findings.some((f) => f.name.includes("Generic secret"))).toBe(false);
  });

  it("detects contextual PII, bank and file references", () => {
    const body = [
      "RG: 12.345.678-9",
      "Passaporte: AB123456",
      "IBAN GB82 WEST 1234 5698 7654 32",
      "conta corrente: 12345-6",
      "<!-- TODO internal config at /.env.production -->",
      "route: /admin/private",
      "api.example.test",
    ].join("\n");
    const findings = scanSensitiveBody(body, "request-test", "example.test");
    const names = findings.map((item) => item.name);
    expect(names).toContain("Brazilian RG candidate disclosed in response");
    expect(names).toContain("Passport number candidate disclosed in response");
    expect(names).toContain("IBAN bank account disclosed in response");
    expect(names).toContain("Sensitive file reference disclosed in response");
    expect(names).toContain("Sensitive HTML comment disclosed in response");
    expect(names).toContain("Subdomain reference in response");
  });

  it("validates IP octets and IBAN checksum", () => {
    const findings = scanSensitiveBody("IP 999.999.999.999 IBAN GB00 WEST 1234 5698 7654 32", "request-test");
    expect(findings.some((item) => item.name.includes("IPv4"))).toBe(false);
    expect(findings.some((item) => item.name.includes("IBAN"))).toBe(false);
  });

  it("validates formatted payment card candidates with Luhn", () => {
    const found = scanSensitiveBody("card: 4111 1111 1111 1111", "request-test");
    const rejected = scanSensitiveBody("card: 4111 1111 1111 1112", "request-test");
    expect(found.some((item) => item.name.includes("Credit card"))).toBe(true);
    expect(rejected.some((item) => item.name.includes("Credit card"))).toBe(false);
  });

  it("requires a complete private key block before reporting it", () => {
    const header = "-----BEGIN PRIVATE KEY-----";
    const complete = `${header}\n${"A1b2C3d4".repeat(6)}\n-----END PRIVATE KEY-----`;
    expect(scanSensitiveBody(header, "request-test").some((item) => item.name.includes("Private Key"))).toBe(false);
    expect(scanSensitiveBody(complete, "request-test").some((item) => item.description.includes(complete))).toBe(true);
  });
});
