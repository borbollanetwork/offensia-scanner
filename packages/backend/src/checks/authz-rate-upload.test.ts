import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";
import { defaultMotorConfig } from "shared";

import { apiRateLimiting, bflaVerbAccess, fileUploadExtension, idorPattern, massAssignment } from "./_definitions/authz";

function contextWithResponses(responses: Array<{ code: number; body: string }>, lab = true) {
  const motor = defaultMotorConfig();
  motor.identities.syntheticObjectRequestIDs = ["request-1"];
  motor.lab.enabled = lab;
  motor.lab.allowUploadExecution = lab;
  let index = 0;
  const spec = {
    setBody: () => undefined,
    setHeader: () => undefined,
    setQuery: () => undefined,
    setMethod: () => undefined,
    setPath: () => undefined,
  };
  const request = {
    toSpec: () => spec,
    getQuery: () => "id=1",
    getBody: () => undefined,
    getMethod: () => "GET",
    getId: () => "request-1",
  };
  return {
    target: { request },
    config: { motor, aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async () => {
      const response = responses[Math.min(index++, responses.length - 1)]!;
      return {
        request: { getId: () => `request-${index}` },
        response: { getCode: () => response.code, getBody: () => ({ toText: () => response.body }) },
      };
    } } },
  } as unknown as RuntimeContext;
}

describe("mass assignment", () => {
  it("requires persistence of a protected property", async () => {
    const task = massAssignment.create(contextWithResponses([{ code: 200, body: "ok" }, { code: 200, body: "{\"is_admin\":true}" }, { code: 200, body: "{\"is_admin\":true}" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("BOLA/IDOR", () => {
  it("requires exclusive data from another owner", async () => {
    const task = idorPattern.create(contextWithResponses([{ code: 200, body: "ok" }, { code: 200, body: "{\"owner\":\"other\",\"ssn\":\"private\"}" }, { code: 200, body: "{\"owner\":\"other\",\"ssn\":\"private\"}" }]));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("BFLA", () => {
  it("requires a privileged effect from a lower role", async () => {
    const task = bflaVerbAccess.create(contextWithResponses([{ code: 200, body: "{\"role\":\"admin\"}" }]));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("rate limiting", () => {
  it("marks missing limits only as suspected after a tiny sample", async () => {
    const task = apiRateLimiting.create(contextWithResponses([{ code: 200, body: "ok" }, { code: 200, body: "ok" }]));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("suspected");
  });

  it("does not report when the server returns 429", async () => {
    const task = apiRateLimiting.create(contextWithResponses([{ code: 200, body: "ok" }, { code: 429, body: "limited" }]));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("file upload", () => {
  it("validates only an accessible inert marker, not extension acceptance alone", async () => {
    const task = fileUploadExtension.create(contextWithResponses([{ code: 200, body: "uploaded marker" }]));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not overwrite a multipart request outside lab mode", async () => {
    const task = fileUploadExtension.create(contextWithResponses([{ code: 200, body: "uploaded marker" }], false));
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
