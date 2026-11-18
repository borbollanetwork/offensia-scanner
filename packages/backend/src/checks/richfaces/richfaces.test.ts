import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";
import { gzipSync } from "node:zlib";

import { encodeRichFacesData, decodeGzipJavaStream } from "./codec";
import { buildCc6Probe, buildPairedProbeMatrix, canonicalUrlDnsTemplateValid } from "./java-probes";
import { createRichFacesCheck } from "./index";
import { defaultMotorConfig } from "shared";

const ZONE = "47bb8761-e40b-42c2-8c98-a448f492df70.dnshook.site";

function provider(withRce = false) {
  let lastHost = "";
  return {
    zone: ZONE,
    healthCheck: async () => true,
    createUniqueHost: (prefix: string, testID: string) => {
      lastHost = `${prefix}-${testID}.${ZONE}`;
      return lastHost;
    },
    eventsSince: async () => withRce
      ? [
          { type: "dns" as const, hostname: lastHost, createdAt: Date.now() },
          { type: "dns" as const, hostname: `rce-richfaces.${ZONE}`, createdAt: Date.now() },
          { type: "dns" as const, hostname: `whoami.rce-richfaces.${ZONE}`, createdAt: Date.now() },
        ]
      : [{ type: "dns" as const, hostname: lastHost, createdAt: Date.now() }],
  };
}

function context(lab = false) {
  const motor = defaultMotorConfig();
  motor.oob.zones = [ZONE];
  motor.lab.enabled = lab;
  motor.lab.allowCommandProof = lab;
  let path = "/faces/a4j_3_1_6.GAorg.ajax4jsf.javascript.AjaxScript/DATA/old";
  const spec = {
    setPath: (value: string) => { path = value; },
    setQuery: () => undefined,
    setBody: () => undefined,
    getPath: () => path,
  };
  return {
    target: { request: {
      getPath: () => path,
      getQuery: () => "",
      getBody: () => undefined,
      getMethod: () => "GET",
      getHeader: () => undefined,
      toSpec: () => spec,
    } },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: {
      api: { send: async () => undefined },
      findings: { create: async () => undefined },
      projects: { getCurrent: async () => ({ getId: () => "project-1" }) },
      requests: { send: async () => ({
        request: { getId: () => "probe-1" },
        response: { getCode: () => 200, getBody: () => ({ toText: () => "ok" }) },
      }) },
    },
  } as unknown as RuntimeContext;
}

describe("RichFaces codec", () => {
  it("maps URL64 and supports padding keep/strip", () => {
    const raw = Buffer.from("abc+/=");
    const keep = encodeRichFacesData(raw, "keep");
    expect(keep).toMatch(/_$/);
    expect(encodeRichFacesData(raw, "strip")).toBe(keep.replace(/_+$/, ""));
  });

  it("detects a Java stream inside GZIP/Base64", () => {
    const stream = Buffer.concat([Buffer.from([0xac, 0xed, 0x00, 0x05]), Buffer.from("test")]);
    expect(decodeGzipJavaStream(gzipSync(stream).toString("base64"))).toBe(true);
    expect(decodeGzipJavaStream(gzipSync(Buffer.from("not-java")).toString("base64"))).toBe(false);
  });
});

describe("Java probes", () => {
  it("preserves the canonical URLDNS hashCode field", () => {
    expect(canonicalUrlDnsTemplateValid()).toBe(true);
  });

  it("builds the three paired-field variants", () => {
    expect(buildPairedProbeMatrix()).toEqual(["A", "B", "AB"]);
  });

  it("rejects arbitrary commands and emits marker/output labels for CC6", () => {
    expect(() => buildCc6Probe({ kind: "richfaces-data" }, `rce-test.${ZONE}`, "id").payload).toThrow(/whoami/i);
    const probe = buildCc6Probe({ kind: "richfaces-data" }, `rce-test.${ZONE}`, "whoami");
    expect(probe.payload).not.toContain("rce-placeholder.example.invalid");
  });
});

describe("RichFaces check", () => {
  it("marks URLDNS as deserialization without claiming RCE", async () => {
    const shared = provider();
    const task = createRichFacesCheck(() => shared).create(context());
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
    expect(task.getFindings()[0]?.validationStatus).not.toBe("exploitable");
  });

  it("requires marker and output for the CC6 impact proof", async () => {
    const shared = provider(true);
    const task = createRichFacesCheck(() => shared).create(context(true));
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings().at(-1)?.validationStatus).toBe("exploitable");
  });
});
