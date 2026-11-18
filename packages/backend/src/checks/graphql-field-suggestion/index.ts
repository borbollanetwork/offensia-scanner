import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  probes: string[];
};

const PROBE_QUERIES = [
  '{"query":"{ __typ }"}',
  '{"query":"{ userr }"}',
];

function isGraphqlTarget(
  request: { getPath: () => string; getBody: () => { toText: () => string } | undefined },
): boolean {
  if (request.getPath().toLowerCase().includes("graphql")) return true;
  const body = request.getBody()?.toText();
  return body !== undefined && body.includes('"query"');
}

export default defineCheck<State>(({ step }) => {
  step("prepare", (state, context) => {
    if (!isGraphqlTarget(context.target.request)) {
      return done({ state });
    }
    return continueWith({
      nextStep: "probe",
      state: { probes: [...PROBE_QUERIES] },
    });
  });

  step("probe", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }

    const [current, ...remaining] = state.probes;
    if (current === undefined) {
      return done({ state });
    }

    try {
      const spec = context.target.request.toSpec();
      spec.setMethod("POST");
      spec.setHeader("Content-Type", "application/json");
      spec.setBody(current);

      const { request: testRequest, response: testResponse } =
        await context.sdk.requests.send(spec);

      if (testResponse !== undefined) {
        const body = testResponse.getBody()?.toText() ?? "";

        if (body.includes("Did you mean")) {
          return done({
            findings: [
              {
                name: "GraphQL Field Suggestions Enabled",
                description: `The GraphQL endpoint responded to an invalid field with a \`"Did you mean"\` suggestion.\n\n**Probe:** \`${current}\`\n\nField suggestions let an attacker reconstruct the schema field-by-field even when introspection is disabled. Disable suggestions in production.`,
                severity: Severity.LOW,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: [],
                },
              },
            ],
            state: { ...state, probes: remaining },
          });
        }

        if (
          body.includes('"errors"') &&
          body.includes("Cannot query field")
        ) {
          return done({
            findings: [
              {
                name: "GraphQL Verbose Schema Errors",
                description: `The GraphQL endpoint returned a verbose \`Cannot query field\` error that can reveal valid field names and schema structure.\n\n**Probe:** \`${current}\`\n\nReturn generic errors in production to avoid aiding schema discovery.`,
                severity: Severity.LOW,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: [],
                },
              },
            ],
            state: { ...state, probes: remaining },
          });
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "probe",
      state: { ...state, probes: remaining },
    });
  });

  return {
    metadata: {
      id: "graphql-field-suggestion",
      name: "GraphQL Field Suggestion Leak",
      description:
        "Detects GraphQL field suggestions and verbose errors that enable schema discovery despite disabled introspection",
      type: "active",
      tags: [Tags.GRAPHQL, Tags.API, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: 2,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({ probes: [] }),
  };
});
