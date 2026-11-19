import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import { createCsrfCheck, createStoredXssCheck, createXssCheck, oauthOidc, sessionLifecycle, storedXssDetection } from "./_definitions/client-identity";

function requestEntry(url: string, cookie?: string) {
  let query = new URL(url).search.slice(1);
  let body: string | undefined;
  const spec = {
    setQuery: (value: string) => { query = value; },
    getQuery: () => query,
    setBody: (value: string) => { body = value; },
    getBody: () => body ? ({ toText: () => body }) : undefined,
    setHeader: () => undefined,
    setMethod: () => undefined,
  };
  return {
    request: {
      toSpec: () => spec,
      getUrl: () => url,
      getQuery: () => query,
      getBody: () => body ? ({ toText: () => body }) : undefined,
      getMethod: () => "GET",
      getHeader: (name: string) => name === "Cookie" && cookie ? [cookie] : undefined,
      getId: () => `stored-${url}`,
    },
  };
}

function context(body = "ok") {
  const motor = defaultMotorConfig();
  motor.browser.enabled = true;
  motor.browser.allowedOrigins = ["http://app.example"];
  motor.identities = {
    accountARequestID: "account-a",
    accountBRequestID: "account-b",
    syntheticObjectRequestIDs: ["synthetic-read"],
  };
  let index = 0;
  return {
    target: {
      request: {
        toSpec: () => ({ setBody: () => undefined, setHeader: () => undefined, setQuery: () => undefined, setMethod: () => undefined }),
        getUrl: () => "http://app.example/protected?next=1",
        getHeader: () => undefined,
        getBody: () => undefined,
        getQuery: () => "next=1",
        getMethod: () => "GET",
        getId: () => "request-1",
      },
      response: { getBody: () => ({ toText: () => body }) },
    },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: {
      requests: {
        get: async (id: string) => {
          if (id === "account-a") return requestEntry("http://app.example/store");
          if (id === "account-b") return requestEntry("http://app.example/view", "session=account-b");
          if (id === "synthetic-read") return requestEntry("http://app.example/object/synthetic");
          return undefined;
        },
        send: async () => ({
          request: { getId: () => `probe-${++index}` },
          response: { getCode: () => 200, getBody: () => ({ toText: () => body }) },
        }),
      },
    },
  } as unknown as RuntimeContext;
}

function browserWithExecution(globalName: "__offensia_xss_proof" | "__offensia_stored_proof") {
  let currentUrl = "";
  let storedMarker = "";
  return {
    storedMarker: () => storedMarker,
    store: (value: string) => { storedMarker = value; },
    open: async () => ({
      navigate: async (url: string) => { currentUrl = url; },
      setCookie: async () => undefined,
      evaluate: async () => {
        if (globalName === "__offensia_stored_proof" && storedMarker) return storedMarker;
        const match = decodeURIComponent(currentUrl).match(new RegExp(`${globalName}='([^']+)'`));
        return match?.[1];
      },
      close: async () => undefined,
    }),
    close: async () => undefined,
  };
}

describe("XSS", () => {
  it("navigates with an inert payload and requires browser execution", async () => {
    const browser = browserWithExecution("__offensia_xss_proof");
    const task = createXssCheck(() => browser as never).create(context());
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("validates stored XSS only after a second-account browser view", async () => {
    const browser = browserWithExecution("__offensia_stored_proof");
    const ctx = context();
    ctx.sdk.requests.send = async (spec: never) => {
      const marker = decodeURIComponent((spec as { getQuery: () => string }).getQuery()).match(/__offensia_stored_proof='([^']+)'/)?.[1];
      if (marker) browser.store(marker);
      return {
        request: { getId: () => "stored-probe" },
        response: { getCode: () => 200, getBody: () => ({ toText: () => "stored" }) },
      } as never;
    };
    const task = createStoredXssCheck(() => browser as never).create(ctx);
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not validate stored XSS from response text alone", async () => {
    const ctx = context("stored-xss-executed");
    ctx.config.motor!.identities = { syntheticObjectRequestIDs: [] };
    const task = storedXssDetection.create(ctx);
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("CSRF", () => {
  it("requires a cross-origin request and an independent changed read", async () => {
    const ctx = context();
    let marker = "";
    let reads = 0;
    const browser = {
      open: async () => ({
        evaluate: async (expression: string) => {
          marker = expression.match(/offensia_csrf=([a-z0-9-]+)/)?.[1] ?? "";
          return { sent: true };
        },
        close: async () => undefined,
      }),
      close: async () => undefined,
    };
    ctx.sdk.requests.send = async () => {
      reads += 1;
      return {
        request: { getId: () => `read-${reads}` },
        response: { getCode: () => 200, getBody: () => ({ toText: () => reads === 1 ? "unchanged" : marker }) },
      } as never;
    };
    const task = createCsrfCheck(() => browser as never).create(ctx);
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
    expect(marker).not.toBe("");
  });
});

describe("OAuth/OIDC", () => {
  it("validates authorization-code replay only when both responses issue a token", async () => {
    const task = oauthOidc.create(context("{\"access_token\":\"synthetic-token\"}"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
    expect(task.getFindings()[0]?.name).toContain("replay");
  });

  it("does not validate a flow failure from a code-reused string alone", async () => {
    const task = oauthOidc.create(context("code-reused account-linked"));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("session lifecycle", () => {
  it("replays the protected request after logout and classifies non-revocation", async () => {
    const task = sessionLifecycle.create(context("authenticated:true logout:true"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
    expect(task.getFindings()[0]?.description).toContain("non-revocation");
  });

  it("does not validate non-revocation without an identity-backed replay", async () => {
    const ctx = context("authenticated:true logout:true");
    ctx.config.motor!.identities = { syntheticObjectRequestIDs: [] };
    const task = sessionLifecycle.create(ctx);
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
