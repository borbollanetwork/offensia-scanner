import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import { correlateAdvisory } from "../services/advisories";
import { createClickjackingCheck, createCorsCheck, eolComponents, outdatedServer } from "./_definitions/browser-components";

function context(body = "ok", motorOverrides: Record<string, unknown> = {}) {
  const motor = defaultMotorConfig();
  if (motorOverrides.browser) Object.assign(motor.browser, motorOverrides.browser);
  const spec = { setHeader: () => undefined, setQuery: () => undefined, setPath: () => undefined };
  return {
    target: { request: {
      toSpec: () => spec,
      getHeader: (name: string) => name === "Server" ? ["RichFaces/3.1.6"] : undefined,
      getBody: () => ({ toText: () => body }),
      getId: () => "request-1",
      getQuery: () => "",
      getMethod: () => "GET",
      getUrl: () => "https://app.example/private",
    }, response: { getBody: () => ({ toText: () => body }) } },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async () => ({
      request: { getId: () => "probe-1" },
      response: { getCode: () => 200, getBody: () => ({ toText: () => body }) },
    }) } },
  } as unknown as RuntimeContext;
}

describe("correlateAdvisory", () => {
  it("matches exact affected versions without claiming exploitability", () => {
    const assessment = correlateAdvisory("richfaces", "3.1.6", {});
    expect(assessment.status).toBe("unconfirmed");
    expect(assessment.cves).toContain("CVE-2013-2165");
    expect(assessment.cves).toContain("CVE-2018-12533");
  });

  it("rejects a version outside the affected ranges", () => {
    expect(correlateAdvisory("richfaces", "4.5.17", {}).status).not.toBe("not-applicable");
    expect(correlateAdvisory("unknown-component", "1.0.0", {}).status).toBe("not-applicable");
  });
});

describe("CORS", () => {
  it("requires a browser-read private response", async () => {
    const browser = {
      open: async () => ({
        evaluate: async () => ({ ok: true, status: 200, body: "private-data" }),
        close: async () => undefined,
      }),
      close: async () => undefined,
    };
    const task = createCorsCheck(() => browser as never).create(context("private-data", { browser: { enabled: true, allowedOrigins: ["https://app.example"] } }));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("clickjacking", () => {
  it("requires a sensitive action that can be framed", async () => {
    const browser = {
      open: async () => ({
        evaluate: async () => ({ framed: true, sensitiveAction: true }),
        close: async () => undefined,
      }),
      close: async () => undefined,
    };
    const task = createClickjackingCheck(() => browser as never).create(context("password-change", { browser: { enabled: true, allowedOrigins: ["https://app.example"] } }));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("treats public static pages as informational only", async () => {
    const browser = {
      open: async () => ({
        evaluate: async () => ({ framed: true, sensitiveAction: false }),
        close: async () => undefined,
      }),
      close: async () => undefined,
    };
    const task = createClickjackingCheck(() => browser as never).create(context("public-static", { browser: { enabled: true, allowedOrigins: ["https://app.example"] } }));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("informational");
  });
});

describe("component findings", () => {
  it("keeps banner-only CVE evidence suspected", async () => {
    const task = outdatedServer.create(context("RichFaces/3.1.6"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("suspected");
  });

  it("does not treat an EOL component as an exploit by itself", async () => {
    const task = eolComponents.create(context("RichFaces/3.1.6"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("suspected");
  });

  it("does not correlate RichFaces CVEs with an unrelated component banner", async () => {
    const task = outdatedServer.create(context("nginx/3.1.6"));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });

  it("requires a version tied to the RichFaces fingerprint", async () => {
    const task = outdatedServer.create(context("org.ajax4jsf.javascript.AjaxScript"));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
