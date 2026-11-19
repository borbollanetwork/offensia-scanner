import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import { hostHeaderAdvanced, openRedirectAdvanced } from "./_definitions/redirect-host";

function contextWithResponses(responses: Array<{ body: string; location?: string | ((next?: string) => string) }>) {
  let index = 0;
  let query = "next=/home";
  const spec = {
    setHeader: () => undefined,
    setQuery: (value: string) => { query = value; },
    getQuery: () => query,
    setPath: () => undefined,
  };
  const request = {
    toSpec: () => spec,
    getQuery: () => "next=/home",
    getBody: () => undefined,
    getMethod: () => "GET",
    getId: () => "request-1",
  };
  return {
    target: { request },
    config: { aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async (requestSpec?: { getQuery: () => string }) => {
      const response = responses[Math.min(index++, responses.length - 1)]!;
      const next = requestSpec ? new URLSearchParams(requestSpec.getQuery()).get("next") ?? undefined : undefined;
      const location = typeof response.location === "function" ? response.location(next) : response.location;
      return {
        request: { getId: () => `request-${index}` },
        response: {
          getCode: () => 302,
          getBody: () => ({ toText: () => response.body }),
          getHeader: (name: string) => name === "Location" && location ? [location] : undefined,
        },
      };
    } } },
  } as unknown as RuntimeContext;
}

describe("open redirect", () => {
  it("validates an external Location containing the injected marker", async () => {
    const task = openRedirectAdvanced.create(contextWithResponses([
      { body: "ok" },
      { body: "redirect", location: (next) => `https://${next?.replace(/^\/+/, "") ?? "example.invalid"}/` },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not validate an unrelated external redirect", async () => {
    const task = openRedirectAdvanced.create(contextWithResponses([
      { body: "ok" },
      { body: "redirect", location: "https://www.example.com/" },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });

  it("does not validate a relative redirect", async () => {
    const task = openRedirectAdvanced.create(contextWithResponses([
      { body: "ok" },
      { body: "redirect", location: "/home" },
    ]));
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("Host header", () => {
  it("requires a generated link or reset effect", async () => {
    const task = hostHeaderAdvanced.create(contextWithResponses([
      { body: "ok" },
      { body: "reset-link-changed" },
      { body: "ok" },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not validate a reset link that was already present", async () => {
    const task = hostHeaderAdvanced.create(contextWithResponses([
      { body: "reset-link-changed" },
      { body: "reset-link-changed" },
      { body: "reset-link-changed" },
    ]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
