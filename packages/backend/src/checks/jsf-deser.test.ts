import { gunzipSync } from "node:zlib";

import { describe, expect, it, beforeEach } from "vitest";
import { type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import {
  createJsfDnsProof,
  createJsfRceProof,
  jsfDeserActiveTriage,
  jsfB64Decode,
  jsfProbeSpec,
  jsfRceOutput,
  jsfRcePayload,
  jsfUrlDnsPayload,
} from "./_definitions/jsf-deser";
import { type OobEvent, type OobProvider } from "../services/oob/types";
import { FindingsStore } from "../stores/findings";
import { apiStartActiveScan } from "../api";

async function runToDone(task: { tick: () => Promise<{ status: string }> }, max = 20): Promise<void> {
  for (let i = 0; i < max; i++) {
    if ((await task.tick()).status === "done") return;
  }
}

type MockSpec = {
  method: string;
  path: string;
  query: string;
  body: string;
  removed: string[];
  setMethod: (v: string) => void;
  setPath: (v: string) => void;
  setQuery: (v: string) => void;
  setBody: (v: string) => void;
  setHeader: (name: string, value: string) => void;
  removeHeader: (name: string) => void;
};

function jsfRequest({
  method = "POST",
  body = "a=1&jsf_tree_64=AAAA&b=2",
  path = "/submit",
  query = "",
  referer,
  url = "https://lab.invalid/submit",
  host = "lab.invalid",
}: { method?: string; body?: string; path?: string; query?: string; referer?: string; url?: string; host?: string } = {}) {
  return {
    getId: () => "req-1",
    getHost: () => host,
    getPort: () => 443,
    getMethod: () => method,
    getPath: () => path,
    getQuery: () => query,
    getUrl: () => url,
    getBody: () => (body ? { toText: () => body } : undefined),
    getHeader: (name: string) => (referer && name.toLowerCase() === "referer" ? [referer] : undefined),
    toSpec: (): MockSpec => {
      const spec: MockSpec = {
        method, path, query, body: "", removed: [],
        setMethod: (v) => { spec.method = v; },
        setPath: (v) => { spec.path = v; },
        setQuery: (v) => { spec.query = v; },
        setBody: (v) => { spec.body = v; },
        setHeader: () => {},
        removeHeader: (name) => { spec.removed.push(name); },
      };
      return spec;
    },
  };
}

function fakeProvider(events: OobEvent[], host: string): OobProvider {
  return {
    zone: "zone.example",
    healthCheck: async () => true,
    createUniqueHost: () => host,
    eventsSince: async () => events,
  };
}

function motorFast() {
  const motor = defaultMotorConfig();
  motor.oob.pollTimeoutMs = 0;
  return motor;
}

describe("JSF gadget payloads", () => {
  it("URLDNS and CC6 streams stay valid GZIP Java streams with the placeholder replaced", () => {
    const dns = gunzipSync(Buffer.from(jsfB64Decode(jsfUrlDnsPayload("jsf-abc.probe.example"))));
    expect(dns.subarray(0, 4).toString("hex")).toBe("aced0005");
    expect(dns.includes(Buffer.from("jsf-abc.probe.example"))).toBe(true);
    expect(dns.includes(Buffer.from("probe-placeholder.example.invalid"))).toBe(false);

    const rce = gunzipSync(Buffer.from(jsfB64Decode(jsfRcePayload("rce-abc.probe.example"))));
    expect(rce.subarray(0, 4).toString("hex")).toBe("aced0005");
    expect(rce.includes(Buffer.from("rce-abc.probe.example"))).toBe(true);
    expect(rce.includes(Buffer.from("rce-placeholder.example.invalid"))).toBe(false);
  });

  it("rejects an invalid callback host", () => {
    expect(() => jsfUrlDnsPayload("bad host")).toThrow(/callback host/i);
  });

  it("extracts an output label only with the marker plus a nonce-bound sublabel", () => {
    const since = 1000;
    const marker = "rce-abc.probe.example";
    const events: OobEvent[] = [
      { type: "dns", hostname: "alice.rce-other.probe.example", createdAt: since + 2000 },
      { type: "dns", hostname: marker, createdAt: since + 3000 },
      { type: "dns", hostname: `alice.${marker}`, createdAt: since + 4000 },
    ];
    expect(jsfRceOutput(events, marker, since)).toBe("alice");
    expect(jsfRceOutput(events.slice(0, 2), marker, since)).toBeUndefined();
  });

  it("probe rewrites only the jsf_tree_64 field and drops stale length", () => {
    const spec = jsfProbeSpec(jsfRequest() as never, "new+/=") as unknown as MockSpec | undefined;
    expect(spec?.body).toBe("a=1&jsf_tree_64=new%2B%2F%3D&b=2");
    expect(spec?.removed).toContain("Content-Length");
    expect(jsfProbeSpec(jsfRequest({ method: "GET" }) as never, "x")).toBeUndefined();
  });
});

describe("JSF active triage", () => {
  it("sends one same-origin GET to the referer page and stays informational", async () => {
    const sent: MockSpec[] = [];
    const context = {
      target: { request: jsfRequest({ referer: "https://lab.invalid/form" }), response: {} },
      sdk: { requests: { send: async (spec: MockSpec) => { sent.push(spec); return { response: { getCode: () => 200, getBody: () => ({ toText: () => '<input name="jsf_tree_64" value="fresh">' }) } }; } } },
    } as unknown as RuntimeContext;
    const task = jsfDeserActiveTriage.create(context);
    await runToDone(task);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.method).toBe("GET");
    expect(sent[0]?.path).toBe("/form");
    expect(sent[0]?.body).toBe("");
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("info");
    expect(finding?.validationStatus).toBe("informational");
  });
});

describe("JSF DNS proof", () => {
  it("confirms server-side deserialization on a unique OOB DNS callback", async () => {
    const host = "jsf-x-dns.zone.example";
    const context = {
      target: { request: jsfRequest(), response: {} },
      config: { motor: motorFast() },
      sdk: { requests: { send: async () => ({ request: { getId: () => "req-sent" } }) } },
    } as unknown as RuntimeContext;
    const task = createJsfDnsProof(() => fakeProvider([{ type: "dns", hostname: host, createdAt: Date.now() }], host)).create(context);
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("medium");
    expect(finding?.validationStatus).toBe("validated");
    expect(finding?.name).toMatch(/DNS callback/);
  });

  it("stays silent without a callback", async () => {
    const host = "jsf-x-dns.zone.example";
    const context = {
      target: { request: jsfRequest(), response: {} },
      config: { motor: motorFast() },
      sdk: { requests: { send: async () => ({ request: { getId: () => "req-sent" } }) } },
    } as unknown as RuntimeContext;
    const task = createJsfDnsProof(() => fakeProvider([], host)).create(context);
    await runToDone(task);
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("JSF RCE proof (opt-in, after DNS proof)", () => {
  beforeEach(() => FindingsStore.get().clear());

  it("no-ops without the per-scan RCE opt-in", async () => {
    const context = {
      target: { request: jsfRequest(), response: {} },
      config: { motor: motorFast() },
      sdk: { requests: { send: async () => ({ request: { getId: () => "x" } }) } },
    } as unknown as RuntimeContext;
    const task = createJsfRceProof(() => fakeProvider([], "rce-x.zone.example")).create(context);
    await runToDone(task);
    expect(task.getFindings()).toHaveLength(0);
  });

  it("no-ops with the opt-in but no prior DNS proof for the target", async () => {
    const context = {
      target: { request: jsfRequest(), response: {} },
      config: { motor: motorFast(), allowJsfRceProof: true },
      sdk: { requests: { send: async () => ({ request: { getId: () => "x" } }) } },
    } as unknown as RuntimeContext;
    const task = createJsfRceProof(() => fakeProvider([], "rce-x.zone.example")).create(context);
    await runToDone(task);
    expect(task.getFindings()).toHaveLength(0);
  });

  it("confirms command execution after a stored DNS proof and a nonce-bound output label", async () => {
    FindingsStore.get().add({
      id: "f1", name: "JSF Java deserialization DNS callback", description: "", severity: "medium",
      validationStatus: "validated", checkID: "jsf-deser-dns-proof", sessionID: "s1",
      requestID: "req-sent", host: "lab.invalid", path: "/submit", detectedAt: Date.now(),
    });
    const host = "rce-x-cmd.zone.example";
    const now = Date.now();
    const events: OobEvent[] = [
      { type: "dns", hostname: host, createdAt: now },
      { type: "dns", hostname: `root.${host}`, createdAt: now + 500 },
    ];
    const context = {
      target: { request: jsfRequest(), response: {} },
      config: { motor: motorFast(), allowJsfRceProof: true },
      sdk: { requests: { send: async () => ({ request: { getId: () => "req-rce" } }) } },
    } as unknown as RuntimeContext;
    const task = createJsfRceProof(() => fakeProvider(events, host)).create(context);
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("critical");
    expect(finding?.validationStatus).toBe("exploitable");
    expect(finding?.description).toMatch(/root/);
  });
});

describe("JSF RCE proof opt-in gate", () => {
  it("apiStartActiveScan rejects selecting the RCE proof without the opt-in", async () => {
    await expect(
      apiStartActiveScan({}, ["42"], { checkIDs: ["jsf-deser-rce-proof"], crawl: false, directoryBruteforce: false, loginSqlProbes: false }),
    ).rejects.toThrow(/JSF RCE|RCE opt-in/i);
  });
});
