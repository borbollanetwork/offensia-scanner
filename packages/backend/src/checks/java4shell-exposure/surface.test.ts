import { describe, expect, it } from "vitest";

import { analyzeJava4Shell, type Java4ShellInput } from "./surface";

// A canonical Basic credential ("Aladdin:open sesame") used only to prove that
// header values are treated as opaque surfaces and never decoded, retained, or
// echoed into any assessment/finding string.
const SECRET_B64 = "QWxhZGRpbjpvcGVuIHNlc2FtZQ==";
const SECRET_PLAIN = "open sesame";
const SECRET_COOKIE_VALUE = "c2VjcmV0LWNvb2tpZS12YWx1ZS0wMTIzNDU2Nzg=";
const SECRET_QUERY_VALUE = "cXVlcnktc2VjcmV0LXZhbHVlLTAxMjM0NTY3ODk=";

// Base fixture: a Java servlet stack fingerprinted from the response body. No
// secret appears here — each test injects its own.
const base: Java4ShellInput = {
  url: "https://app.example.test/login",
  query: "",
  contentType: "text/html",
  authorization: [],
  cookie: [],
  server: [],
  xPoweredBy: [],
  requestBody: "",
  responseBody:
    "jakarta.servlet.ServletException at org.apache.catalina.core.ApplicationFilterChain.doFilter(ApplicationFilterChain.java:166)",
};

function allStrings(assessment: unknown): string {
  return JSON.stringify(assessment);
}

describe("analyzeJava4Shell status ladder", () => {
  it("is not-applicable when a Base64 surface exists but no Java evidence survives", () => {
    expect(analyzeJava4Shell({ ...base, responseBody: "", server: [], xPoweredBy: [], authorization: [`Basic ${SECRET_B64}`] }).status).toBe("not-applicable");
  });

  it("is inconclusive when Java evidence and a Base64 surface coexist without an exact runtime", () => {
    expect(analyzeJava4Shell({ ...base, authorization: [`Basic ${SECRET_B64}`], server: ["Apache-Coyote/1.1"] }).status).toBe("inconclusive");
  });

  it("is suspected when an affected exact Java runtime is disclosed", () => {
    expect(analyzeJava4Shell({ ...base, authorization: [`Basic ${SECRET_B64}`], responseBody: "java.runtime.version=21.0.13" }).status).toBe("suspected");
  });

  it("is not-applicable when the exact Java runtime is a fixed build", () => {
    expect(analyzeJava4Shell({ ...base, authorization: [`Basic ${SECRET_B64}`], responseBody: "java.runtime.version=21.0.13.1" }).status).toBe("not-applicable");
  });

  it("never exceeds suspected even with runtime, banner and surface combined", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      authorization: [`Basic ${SECRET_B64}`],
      server: ["Apache-Coyote/1.1"],
      responseBody: "java.runtime.version=17.0.5",
    });
    expect(assessment.status).toBe("suspected");
  });

  it("is inconclusive when an unknown-major exact runtime (19.0.2) plus a surface exist without other Java signals", () => {
    const assessment = analyzeJava4Shell({
      url: "https://app.example.test/login",
      query: `state=${SECRET_QUERY_VALUE}`,
      contentType: "text/html",
      authorization: [],
      cookie: [],
      server: [],
      xPoweredBy: [],
      requestBody: "",
      responseBody: "java.runtime.version=19.0.2",
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.runtimeVersion).toBe("19.0.2");
    expect(assessment.javaEvidence.length).toBeGreaterThan(0);
  });

  it("keeps an untracked runtime not-applicable when no Base64 surface exists", () => {
    const assessment = analyzeJava4Shell({
      url: "https://app.example.test/login",
      query: "",
      contentType: "text/html",
      authorization: [],
      cookie: [],
      server: [],
      xPoweredBy: [],
      requestBody: "",
      responseBody: "java.runtime.version=19.0.2",
    });
    expect(assessment.status).toBe("not-applicable");
  });
});

describe("analyzeJava4Shell surface kinds", () => {
  it("detects a SAML response parameter as a surface", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      authorization: [],
      query: `SAMLResponse=${SECRET_QUERY_VALUE}`,
      server: ["Apache-Coyote/1.1"],
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.surfaces.some((surface) => surface.kind === "saml")).toBe(true);
  });

  it("detects canonical Base64-like query parameters as surfaces", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      query: `state=${SECRET_QUERY_VALUE}`,
      server: ["Jetty(9.4.51)"],
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.surfaces.some((surface) => surface.kind === "query-parameter")).toBe(true);
  });

  it("detects Base64-like form fields in urlencoded request bodies", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      contentType: "application/x-www-form-urlencoded",
      requestBody: `viewstate=${SECRET_QUERY_VALUE}`,
      server: ["Apache-Coyote/1.1"],
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.surfaces.some((surface) => surface.kind === "form-parameter")).toBe(true);
  });

  it("detects Base64-like JSON fields in request bodies", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      contentType: "application/json",
      requestBody: JSON.stringify({ token: SECRET_QUERY_VALUE, nested: { relay: SECRET_B64 } }),
      server: ["Apache-Coyote/1.1"],
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.surfaces.some((surface) => surface.kind === "json-field")).toBe(true);
  });

  it("detects Base64-like cookie values as surfaces", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      cookie: [`session=${SECRET_COOKIE_VALUE}; theme=light`],
      server: ["Apache-Coyote/1.1"],
    });
    expect(assessment.status).toBe("inconclusive");
    expect(assessment.surfaces.some((surface) => surface.kind === "cookie")).toBe(true);
  });

  it("ignores duplicate keys without failing or double-counting surfaces", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      query: `state=${SECRET_QUERY_VALUE}&state=${SECRET_QUERY_VALUE}`,
      server: ["Apache-Coyote/1.1"],
    });
    expect(assessment.status).toBe("inconclusive");
    const kinds = assessment.surfaces.map((surface) => `${surface.kind}:${surface.name ?? ""}`);
    expect(new Set(kinds).size).toBe(kinds.length);
  });
});

describe("analyzeJava4Shell bounds and malformed input", () => {
  it("caps parsing at 100 parameters per location", () => {
    const many = Array.from({ length: 150 }, (_, index) => `p${index}=${SECRET_QUERY_VALUE}`).join("&");
    const assessment = analyzeJava4Shell({ ...base, query: many, server: ["Apache-Coyote/1.1"] });
    expect(assessment.surfaces.filter((surface) => surface.kind === "query-parameter").length).toBeLessThanOrEqual(100);
    expect(assessment.status).toBe("inconclusive");
  });

  it("caps body parsing at 1 MiB without throwing", () => {
    const marker = "java.runtime.version=21.0.13";
    const beforeCap = analyzeJava4Shell({
      ...base,
      authorization: [`Basic ${SECRET_B64}`],
      responseBody: `${"A".repeat(1000)}${marker}${"B".repeat(2 * 1024 * 1024)}`,
    });
    expect(beforeCap.status).toBe("suspected");

    const afterCap = analyzeJava4Shell({
      ...base,
      authorization: [`Basic ${SECRET_B64}`],
      server: [],
      responseBody: `${"A".repeat(1024 * 1024)}${marker}`,
    });
    expect(afterCap.status).not.toBe("suspected");
    expect(afterCap.runtimeVersion).toBeUndefined();
  });

  it("returns a bounded assessment on malformed JSON bodies", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      contentType: "application/json",
      requestBody: `{"token": "${SECRET_QUERY_VALUE}", broken`,
      server: ["Apache-Coyote/1.1"],
    });
    expect(["not-applicable", "inconclusive", "suspected"]).toContain(assessment.status);
    expect(assessment.surfaces.filter((surface) => surface.kind === "json-field")).toHaveLength(0);
  });

  it("survives malformed query strings and empty bodies", () => {
    expect(() =>
      analyzeJava4Shell({ ...base, query: "%%%=&==%&", requestBody: "", responseBody: "" }),
    ).not.toThrow();
  });

  it("treats non-Java Base64 content as not-applicable without Java evidence", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      query: `state=${SECRET_QUERY_VALUE}`,
      cookie: [`session=${SECRET_COOKIE_VALUE}`],
      authorization: [`Basic ${SECRET_B64}`],
      server: ["nginx/1.25.0"],
      responseBody: "<html>static</html>",
    });
    expect(assessment.status).toBe("not-applicable");
  });
});

describe("analyzeJava4Shell runtime extraction and redaction", () => {
  it("populates runtimeVersion only from an explicit Java runtime version", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      authorization: [`Basic ${SECRET_B64}`],
      responseBody: "java.runtime.version=21.0.13",
    });
    expect(assessment.runtimeVersion).toBe("21.0.13");
  });

  it("never populates runtimeVersion from application-server versions", () => {
    const assessment = analyzeJava4Shell({
      ...base,
      authorization: [`Basic ${SECRET_B64}`],
      server: ["Apache-Coyote/1.1"],
      xPoweredBy: ["Servlet/4.0", "JSP/2.3"],
    });
    expect(assessment.runtimeVersion).toBeUndefined();
  });

  it("redacts every secret from assessment strings", () => {
    const scenarios: Java4ShellInput[] = [
      { ...base, authorization: [`Basic ${SECRET_B64}`], server: ["Apache-Coyote/1.1"] },
      { ...base, query: `state=${SECRET_QUERY_VALUE}`, cookie: [`session=${SECRET_COOKIE_VALUE}`], server: ["Jetty(9.4.51)"] },
      { ...base, contentType: "application/json", requestBody: JSON.stringify({ token: SECRET_B64 }), responseBody: "java.runtime.version=21.0.13" },
      { ...base, contentType: "application/x-www-form-urlencoded", requestBody: `data=${SECRET_QUERY_VALUE}&SAMLResponse=${SECRET_B64}` },
    ];
    for (const scenario of scenarios) {
      const serialized = allStrings(analyzeJava4Shell(scenario));
      expect(serialized).not.toContain(SECRET_B64);
      expect(serialized).not.toContain(SECRET_PLAIN);
      expect(serialized).not.toContain(SECRET_COOKIE_VALUE);
      expect(serialized).not.toContain(SECRET_QUERY_VALUE);
    }
  });
});

import { ScanAggressivity, type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import java4shellExposure from "./index";
import { checks } from "../index";

type AdapterTarget = {
  url?: string;
  query?: string;
  contentType?: string;
  authorization?: string[];
  cookie?: string[];
  server?: string[];
  xPoweredBy?: string[];
  requestBody?: string;
  responseBody?: string;
};

function adapterContext(target: AdapterTarget, sdk: RuntimeContext["sdk"]): RuntimeContext {
  const requestHeaders: Record<string, string[] | undefined> = {
    "content-type": target.contentType === undefined ? undefined : [target.contentType],
    authorization: target.authorization,
    cookie: target.cookie,
  };
  const responseHeaders: Record<string, string[] | undefined> = {
    server: target.server,
    "x-powered-by": target.xPoweredBy,
  };
  return {
    target: {
      request: {
        getId: () => "req-adapter-1",
        getHost: () => "app.example.test",
        getPort: () => 443,
        getTls: () => true,
        getMethod: () => "GET",
        getPath: () => "/login",
        getUrl: () => target.url ?? "https://app.example.test/login",
        getQuery: () => target.query ?? "",
        getHeader: (name: string) => requestHeaders[name.toLowerCase()],
        getBody: () =>
          target.requestBody === undefined ? undefined : { toText: () => target.requestBody! },
      },
      response: {
        getCode: () => 200,
        getHeader: (name: string) => responseHeaders[name.toLowerCase()],
        getBody: () => ({ toText: () => target.responseBody ?? "" }),
      },
    },
    config: { motor: defaultMotorConfig(), aggressivity: ScanAggressivity.LOW },
    sdk,
  } as unknown as RuntimeContext;
}

function throwingSdk(): { sdk: RuntimeContext["sdk"]; sendCalls: () => number } {
  let calls = 0;
  const sdk = {
    requests: {
      send: async () => {
        calls++;
        throw new Error("java4shell-exposure must never send a request");
      },
    },
  } as unknown as RuntimeContext["sdk"];
  return { sdk, sendCalls: () => calls };
}

describe("java4shell-exposure metadata", () => {
  it("is a passive, zero-request check with not-applicable completion coverage", () => {
    const { metadata } = java4shellExposure;
    expect(metadata.id).toBe("java4shell-exposure");
    expect(metadata.type).toBe("passive");
    expect(metadata.tags).toEqual(expect.arrayContaining(["rce", "framework", "information-disclosure"]));
    expect(metadata.severities).toEqual(expect.arrayContaining(["medium", "high"]));
    expect(metadata.aggressivity).toEqual({ minRequests: 0, maxRequests: 0 });
    expect(metadata.completionCoverage).toBe("not-applicable");
  });

  it("is registered exactly once in the checks registry", () => {
    const matches = checks.filter((check) => check.metadata.id === "java4shell-exposure");
    expect(matches).toHaveLength(1);
  });
});

describe("java4shell-exposure adapter", () => {
  it("reports suspected HIGH with the exact applicability phrase for an affected runtime", async () => {
    const { sdk, sendCalls } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext(
        {
          authorization: [`Basic ${SECRET_B64}`],
          responseBody: "java.runtime.version=21.0.13",
        },
        sdk,
      ),
    );
    const result = await task.tick();
    expect(result.status).toBe("done");
    expect(sendCalls()).toBe(0);

    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("high");
    expect(finding?.validationStatus).toBe("suspected");
    expect(finding?.description).toContain("Applicable, exploitation unconfirmed");
  });

  it("reports inconclusive MEDIUM for Java evidence plus a surface without exact runtime", async () => {
    const { sdk, sendCalls } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext(
        {
          authorization: [`Basic ${SECRET_B64}`],
          server: ["Apache-Coyote/1.1"],
        },
        sdk,
      ),
    );
    await task.tick();
    expect(sendCalls()).toBe(0);

    const finding = task.getFindings()[0];
    expect(finding?.severity).toBe("medium");
    expect(finding?.validationStatus).toBe("inconclusive");
    expect(finding?.description).not.toContain("Applicable, exploitation unconfirmed");
  });

  it("stays silent when neither evidence nor surface applies", async () => {
    const { sdk, sendCalls } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext({ server: ["nginx/1.25.0"], responseBody: "<html>ok</html>" }, sdk),
    );
    await task.tick();
    expect(sendCalls()).toBe(0);
    expect(task.getFindings()).toHaveLength(0);
  });

  it("never marks passive evidence validated or exploitable", async () => {
    const { sdk } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext(
        {
          authorization: [`Basic ${SECRET_B64}`],
          server: ["Apache-Coyote/1.1"],
          responseBody: "java.runtime.version=17.0.5",
        },
        sdk,
      ),
    );
    await task.tick();
    for (const finding of task.getFindings()) {
      expect(finding.validationStatus).not.toBe("validated");
      expect(finding.validationStatus).not.toBe("exploitable");
    }
  });

  it("lists the missing CPU/JIT/sink preconditions in finding descriptions", async () => {
    const { sdk } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext({ server: ["Jetty(9.4.51)"], query: `state=${SECRET_B64}` }, sdk),
    );
    await task.tick();
    const description = task.getFindings()[0]?.description ?? "";
    expect(description).toMatch(/CPU/);
    expect(description).toMatch(/AVX-512/);
    expect(description).toMatch(/JIT/);
    expect(description).toMatch(/sink/);
  });

  it("redacts secrets from every finding string", async () => {
    const { sdk } = throwingSdk();
    const task = java4shellExposure.create(
      adapterContext(
        {
          authorization: [`Basic ${SECRET_B64}`],
          cookie: [`session=${SECRET_B64}`],
          query: `state=${SECRET_B64}`,
          server: ["Apache-Coyote/1.1"],
          responseBody: "java.runtime.version=21.0.13",
        },
        sdk,
      ),
    );
    await task.tick();
    const serialized = JSON.stringify(task.getFindings());
    expect(serialized).not.toContain(SECRET_B64);
    expect(serialized).not.toContain(SECRET_PLAIN);
  });

  it("dedupes on host/port/path plus the sorted surface kinds", () => {
    const { sdk } = throwingSdk();
    const left = adapterContext(
      {
        authorization: [`Basic ${SECRET_B64}`],
        query: `state=${SECRET_B64}`,
        server: ["Apache-Coyote/1.1"],
      },
      sdk,
    ).target;
    const sameKindsDifferentValues = adapterContext(
      {
        authorization: [`Basic dGhlIG90aGVyIHNlY3JldCB2YWx1ZSBoZXJl`],
        query: `state=dGhlIG90aGVyIHNlY3JldCB2YWx1ZSBoZXJl`,
        server: ["Jetty(9.4.51)"],
      },
      sdk,
    ).target;
    const differentKinds = adapterContext(
      { cookie: [`session=${SECRET_B64}`], server: ["Apache-Coyote/1.1"] },
      sdk,
    ).target;

    const keyOf = java4shellExposure.dedupeKey;
    expect(keyOf).toBeDefined();
    expect(keyOf!(left)).toBe(keyOf!(sameKindsDifferentValues));
    expect(keyOf!(left)).not.toBe(keyOf!(differentKinds));
  });
});
