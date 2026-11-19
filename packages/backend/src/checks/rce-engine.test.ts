import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import { java4shellDetection, nginx2rootDetection } from "./_definitions/critical-cve";
import { rceRecon, spring4shell } from "./_definitions/rce-engine";
import { createLog4ShellCheck } from "./log4shell";
import { pollEventsSince, type OobProvider } from "../services/oob/types";

// --- passive context (detection-only checks) -------------------------------

function passiveContext(headers: { server?: string; poweredBy?: string; via?: string; altSvc?: string }, body = ""): RuntimeContext {
  const map: Record<string, string | undefined> = {
    server: headers.server,
    "x-powered-by": headers.poweredBy,
    via: headers.via,
    "alt-svc": headers.altSvc,
  };
  return {
    target: {
      request: { getId: () => "req-1" },
      response: {
        getCode: () => 200,
        getHeader: (name: string) => {
          const v = map[name.toLowerCase()];
          return v ? [v] : undefined;
        },
        getBody: () => ({ toText: () => body }),
      },
    },
    config: { motor: defaultMotorConfig(), aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async () => ({ request: { getId: () => "req-2" }, response: undefined }) } },
  } as unknown as RuntimeContext;
}

// --- active context (sends sequenced responses) ----------------------------

function activeContext(responses: Array<{ code?: number; body?: string | ((query: string) => string) }>, motor = defaultMotorConfig()): RuntimeContext {
  const request = {
    getId: () => "req-1",
    getQuery: () => "input=1",
    getBody: () => undefined,
    getMethod: () => "GET",
    getUrl: () => "http://lab.example/app",
    toSpec: () => {
      let query = "input=1";
      return { getQuery: () => query, setQuery: (v: string) => { query = v; }, setHeader: () => {} };
    },
  };
  let index = 0;
  return {
    target: { request, response: { getCode: () => 200, getBody: () => ({ toText: () => "" }), getHeader: () => undefined } },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async (spec?: { getQuery: () => string }) => {
      const r = responses[Math.min(index++, responses.length - 1)]!;
      const query = spec?.getQuery?.() ?? "";
      const body = typeof r.body === "function" ? r.body(query) : (r.body ?? "");
      return { request: { getId: () => `req-${index}` }, response: { getCode: () => r.code ?? 200, getBody: () => ({ toText: () => body }) } };
    } } },
  } as unknown as RuntimeContext;
}

async function runToDone(task: { tick: () => Promise<{ status: string }> }, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    const result = await task.tick();
    if (result.status === "done") return;
  }
}

// ===========================================================================

describe("nginx2root detection (no trigger)", () => {
  it("flags an nginx version inside the affected range", async () => {
    const task = nginx2rootDetection.create(passiveContext({ server: "nginx/1.20.1" }));
    await task.tick();
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("medium");
    expect(finding?.validationStatus).toBe("suspected");
    expect(finding?.name).toMatch(/nginx2root/);
  });

  it("ignores a patched nginx version (mainline fix)", async () => {
    const task = nginx2rootDetection.create(passiveContext({ server: "nginx/1.31.9" }));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });

  it("ignores the 1.30.x stable backport fix (>= 1.30.7)", async () => {
    const task = nginx2rootDetection.create(passiveContext({ server: "nginx/1.30.7" }));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });

  it("still flags 1.30.x below the backport (< 1.30.7)", async () => {
    const task = nginx2rootDetection.create(passiveContext({ server: "nginx/1.30.6" }));
    await task.tick();
    expect(task.getFindings()[0]?.name).toMatch(/nginx2root/);
  });

  it("ignores a non-nginx server", async () => {
    const task = nginx2rootDetection.create(passiveContext({ server: "Apache/2.4.58" }));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("Java4Shell detection (no trigger)", () => {
  it("flags a JVM servlet container", async () => {
    const task = java4shellDetection.create(passiveContext({ server: "Apache-Coyote/1.1" }));
    await task.tick();
    const finding = task.getFindings()[0];
    expect(finding?.name).toMatch(/Java4Shell/);
    expect(finding?.validationStatus).toBe("suspected");
  });

  it("does not flag a plain static server", async () => {
    const task = java4shellDetection.create(passiveContext({ server: "nginx/1.25.0" }, "<html>hello</html>"));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("Spring4Shell differential (no webshell)", () => {
  it("flags when only the crafted classLoader binding returns 400", async () => {
    // order: baseline, control, probe
    const task = spring4shell.create(activeContext([{ code: 200 }, { code: 200 }, { code: 400 }]));
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.name).toMatch(/Spring4Shell/);
    expect(finding?.severity).toBe("medium");
  });

  it("does not flag a server that 400s on any unknown property", async () => {
    const task = spring4shell.create(activeContext([{ code: 200 }, { code: 400 }, { code: 400 }]));
    await runToDone(task);
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("benign RCE recon", () => {
  it("reports exploitable RCE when recon markers echo back in-band", async () => {
    // reflect the injected query (markers are alnum and survive URL-encoding)
    const task = rceRecon.create(activeContext([{ body: (query) => query }]));
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.validationStatus).toBe("exploitable");
    expect(finding?.name).toMatch(/benign RCE recon/);
  });

  it("stays silent when nothing is echoed", async () => {
    const task = rceRecon.create(activeContext([{ body: "static page" }]));
    await runToDone(task);
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("Log4Shell OOB confirmation", () => {
  const provider = (events: Array<{ hostname: string }>): OobProvider => ({
    zone: "zone.dnshook.site",
    healthCheck: async () => true,
    createUniqueHost: () => "dw.example",
    eventsSince: async () => events.map((e) => ({ type: "dns" as const, hostname: e.hostname, createdAt: Date.now() })),
  });

  it("validates a unique JNDI callback as CRITICAL", async () => {
    const motor = defaultMotorConfig();
    motor.oob.pollTimeoutMs = 50;
    const task = createLog4ShellCheck(() => provider([{ hostname: "t0.dw.example" }])).create(activeContext([{ body: "ok" }], motor));
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("critical");
    expect(finding?.validationStatus).toBe("validated");
  });

  it("falls back to an in-band signal as suspected HIGH", async () => {
    const motor = defaultMotorConfig();
    motor.oob.pollTimeoutMs = 0;
    const task = createLog4ShellCheck(() => provider([])).create(activeContext([{ body: "org.apache.logging.log4j error" }], motor));
    await runToDone(task);
    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("high");
    expect(finding?.validationStatus).toBe("suspected");
  });

  it("pollEventsSince matches the per-target callback host", async () => {
    const events = await pollEventsSince(provider([{ hostname: "t0.dw.example" }]), { pollTimeoutMs: 50 }, "zone.dnshook.site", Date.now() - 1000, (e) => e.hostname === "t0.dw.example");
    expect(events).toHaveLength(1);
  });
});
