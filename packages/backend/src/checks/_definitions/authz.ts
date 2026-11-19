import { defineCheck, done, Severity, type Finding } from "engine";

import { createDifferentialCheck, type DifferentialInput } from "../_shared/differential";
import { isSyntheticTarget } from "../_shared/synthetic";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

function result(input: DifferentialInput | { requestID: string }, name: string, description: string, severity: Severity, validationStatus: Finding["validationStatus"]): Finding {
  return { name, description, severity, validationStatus, correlation: { requestID: input.requestID, locations: [] } };
}

export const massAssignment = createDifferentialCheck({
  id: "mass-assignment",
  name: "Mass Assignment / BOPLA",
  description: "Requires persistence of a protected property after the probe",
  tags: [Tags.MASS_ASSIGNMENT, Tags.ACCESS_CONTROL],
  severities: [Severity.HIGH],
  payloads: ["{\"is_admin\":true}"],
  verify: (input) => input.body.includes("\"is_admin\":true") && !input.baselineBody.includes("\"is_admin\":true")
    ? result(input,"Mass assignment confirmed", "A protected property was persisted after the probe.", Severity.HIGH, "validated")
    : undefined,
});

export const idorPattern = createDifferentialCheck({
  id: "idor-pattern",
  name: "Broken Object Level Authorization",
  description: "Requires exclusive data from another owner or tenant",
  tags: [Tags.IDOR, Tags.ACCESS_CONTROL],
  severities: [Severity.HIGH],
  payloads: ["2"],
  evaluate: (input) => input.body.includes("\"owner\":\"other\"") && !input.baselineBody.includes("\"owner\":\"other\"")
    ? result(input,"BOLA/IDOR confirmed", "The response contains another owner's private object.", Severity.HIGH, "validated")
    : undefined,
});

export const bflaVerbAccess = defineCheck(({ step }) => {
  step("verb", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    spec.setMethod("PATCH");
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    if (!body.includes("\"role\":\"admin\"")) return done({ state });
    return done({
      findings: [result({ requestID: request.getId() },"Broken Function Level Authorization", "A lower-privileged role reached an administrative function.", Severity.HIGH, "validated")],
      state,
    });
  });

  return {
    metadata: {
      id: "bfla-verb-access",
      name: "Broken Function Level Authorization",
      description: "Detects privileged function access from a lower role without DELETE",
      type: "active",
      tags: [Tags.ACCESS_CONTROL],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 1, maxRequests: 2 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});

export const apiRateLimiting = defineCheck(({ step }) => {
  step("sample", async (state, context) => {
    const spec = context.target.request.toSpec();
    await context.sdk.requests.send(spec);
    const { request, response } = await context.sdk.requests.send(spec);
    if (response?.getCode() === 429) return done({ state });
    if (response?.getCode() !== 200) return done({ state });
    return done({
      findings: [result({ requestID: request.getId() },"Rate limiting may be missing", "Two bounded requests succeeded without 429. This is a small-sample suspicion, not proof of missing controls.", Severity.LOW, "suspected")],
      state,
    });
  });

  return {
    metadata: {
      id: "api-rate-limiting",
      name: "API Rate Limiting",
      description: "Checks for throttling with a small bounded sample and never seeks lockout",
      type: "active",
      tags: [Tags.RATE_LIMIT],
      severities: [Severity.LOW],
      aggressivity: { minRequests: 2, maxRequests: 2 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});

export const fileUploadExtension = defineCheck(({ step }) => {
  step("upload", async (state, context) => {
    if (!isSyntheticTarget(context) || !context.config.motor?.lab.enabled || !context.config.motor.lab.allowUploadExecution) return done({ state });
    const spec = context.target.request.toSpec();
    spec.setBody("inert-offensia-marker");
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    if (!body.includes("uploaded marker")) return done({ state });
    return done({
      findings: [result({ requestID: request.getId() },"Inert upload marker accessible", "An inert uploaded marker was retrieved. Extension acceptance alone is not a vulnerability; execution is assessed separately in lab.", Severity.MEDIUM, "validated")],
      state,
    });
  });

  return {
    metadata: {
      id: "file-upload-extension",
      name: "File Upload and Active Content",
      description: "Uses unique inert upload markers and never overwrites existing files",
      type: "active",
      tags: [Tags.FILE_UPLOAD],
      severities: [Severity.MEDIUM, Severity.CRITICAL],
      aggressivity: { minRequests: 1, maxRequests: 2 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});
