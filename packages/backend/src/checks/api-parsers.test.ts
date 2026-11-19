import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import { graphqlDepthLimit } from "./_definitions/api-parsers";
import { createJwtCheck } from "./_definitions/jwt";

function context(body: string | string[], authorization?: string) {
  const bodies = Array.isArray(body) ? body : [body];
  let index = 0;
  const spec = {
    setBody: () => undefined,
    setHeader: () => undefined,
    setQuery: () => undefined,
  };
  return {
    target: { request: {
      toSpec: () => spec,
      getHeader: (name: string) => name === "Authorization" && authorization ? [authorization] : undefined,
      getBody: () => undefined,
      getQuery: () => "",
      getMethod: () => "POST",
    } },
    config: { aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async () => {
      const body = bodies[Math.min(index++, bodies.length - 1)]!;
      return {
        request: { getId: () => `probe-${index}` },
        response: { getCode: () => 200, getBody: () => ({ toText: () => body }) },
      };
    } } },
  } as unknown as RuntimeContext;
}

describe("GraphQL", () => {
  it("classifies introspection as informational, not a validated vulnerability", async () => {
    const task = graphqlDepthLimit.create(context("{\"data\":{\"__schema\":{\"types\":[]}}}"));
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("informational");
  });

  it("validates resolver authorization independently", async () => {
    const task = graphqlDepthLimit.create(context(["{\"data\":{\"user\":{\"name\":\"public\"}}}", "{\"data\":{\"user\":{\"ssn\":\"private\"}}}"]));
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("JWT", () => {
  it("validates an expired token only when it is accepted as authenticated", async () => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(JSON.stringify({ sub: "user", exp: 1 })).toString("base64url");
    const task = createJwtCheck().create(context("{\"authenticated\":true}", `Bearer ${header}.${payload}.sig`));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
    expect(task.getFindings()[0]?.description).toContain("expired");
  });

  it("does not validate a token fetch or a 401 response", async () => {
    const task = createJwtCheck().create(context("{\"error\":\"unauthorized\"}"));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
