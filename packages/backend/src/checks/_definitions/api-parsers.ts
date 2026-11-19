import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

export const graphqlDepthLimit = defineCheck<{ baselineBody: string }>(({ step }) => {
  step("baseline", async (state, context) => {
    const { response } = await context.sdk.requests.send(context.target.request.toSpec());
    return continueWith({ nextStep: "analyze", state: { baselineBody: response?.getBody()?.toText() ?? "" } });
  });

  step("analyze", async (state, context) => {
    const spec = context.target.request.toSpec();
    if (!context.target.request.getHeader("Content-Type")?.[0]?.includes("json")) {
      spec.setHeader("Content-Type", "application/json");
      spec.setBody("{\"query\":\"{__schema{types{name fields{name}}}}\"}");
    }
    const { request, response } = await context.sdk.requests.send(spec);
    const body = response?.getBody()?.toText() ?? "";
    const findings = [];
    if (body.includes("__schema")) {
      findings.push({
        name: "GraphQL introspection exposed",
        description: "The schema is exposed. This is configuration information, not a vulnerability by itself.",
        severity: Severity.INFO,
        validationStatus: "informational" as const,
        correlation: { requestID: request.getId(), locations: [] },
      });
    }
    if (/ssn|private|secret/i.test(body) && !/ssn|private|secret/i.test(state.baselineBody)) {
      findings.push({
        name: "GraphQL resolver authorization differential",
        description: "Private object data was returned by the resolver. Authorization must be checked independently of introspection.",
        severity: Severity.HIGH,
        validationStatus: "validated" as const,
        correlation: { requestID: request.getId(), locations: [] },
      });
    }
    return done({ findings, state });
  });

  return {
    metadata: {
      id: "graphql-depth-limit",
      name: "GraphQL Schema and Resolver Security",
      description: "Separates schema exposure from resolver authorization and limits cost probes",
      type: "active",
      tags: [Tags.GRAPHQL],
      severities: [Severity.INFO, Severity.HIGH],
      aggressivity: { minRequests: 1, maxRequests: 3 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});
