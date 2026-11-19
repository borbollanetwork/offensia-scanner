import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  pathsToTest: string[];
  baseUrl: string;
};

const API_DOC_PATHS = [
  "/swagger.json",
  "/swagger/v1/swagger.json",
  "/swagger/v2/swagger.json",
  "/swagger-ui.html",
  "/api-docs",
  "/v2/api-docs",
  "/v3/api-docs",
  "/openapi.json",
  "/openapi.yaml",
  "/.well-known/openapi",
  "/docs",
  "/redoc",
  "/api/docs",
  "/api/swagger.json",
  "/api/openapi.json",
];

const API_DOC_SIGNATURES = [
  '"swagger"',
  '"openapi"',
  '"paths"',
  '"info"',
  "swagger-ui",
  "redoc",
];

function looksLikeApiDocs(body: string): boolean {
  const lower = body.toLowerCase();
  let matches = 0;
  for (const sig of API_DOC_SIGNATURES) {
    if (lower.includes(sig.toLowerCase())) {
      matches++;
    }
  }
  return matches >= 2;
}

export default defineCheck<State>(({ step }) => {
  step("prepare", (state, context) => {
    const { request } = context.target;
    const url = new URL(request.getUrl());
    const baseUrl = `${url.protocol}//${url.host}`;

    return continueWith({
      nextStep: "probe",
      state: {
        pathsToTest: [...API_DOC_PATHS],
        baseUrl,
      },
    });
  });

  step("probe", async (state, context) => {
    if (state.pathsToTest.length === 0) {
      return done({ state });
    }

    const [currentPath, ...remaining] = state.pathsToTest;
    if (currentPath === undefined) {
      return done({ state });
    }

    try {
      const spec = context.target.request.toSpec();
      spec.setMethod("GET");
      spec.setPath(currentPath);

      const { request: testRequest, response: testResponse } =
        await context.sdk.requests.send(spec);

      if (testResponse !== undefined) {
        const status = testResponse.getCode();
        if (status >= 200 && status < 300) {
          const body = testResponse.getBody()?.toText();
          if (body !== undefined && looksLikeApiDocs(body)) {
            return done({
              findings: [
                {
                  name: `API Documentation Exposed at ${currentPath}`,
                  description: `The endpoint \`${currentPath}\` exposes API documentation (Swagger/OpenAPI/Redoc). This provides attackers with a complete map of API endpoints, parameters, and expected data types.\n\n**URL:** \`${state.baseUrl}${currentPath}\`\n**Status:** \`${status}\``,
                  severity: Severity.LOW,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: [],
                  },
                },
              ],
              state: { ...state, pathsToTest: remaining },
            });
          }
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "probe",
      state: { ...state, pathsToTest: remaining },
    });
  });

  return {
    metadata: {
      id: "swagger-exposure",
      name: "API Documentation Exposure",
      description:
        "Probes for exposed Swagger, OpenAPI, and Redoc API documentation endpoints",
      type: "active",
      tags: [Tags.INFORMATION_DISCLOSURE, Tags.ATTACK_SURFACE],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: API_DOC_PATHS.length,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      pathsToTest: [],
      baseUrl: "",
    }),
  };
});
