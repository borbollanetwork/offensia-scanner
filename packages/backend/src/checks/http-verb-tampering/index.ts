import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  methodsToTest: string[];
  originalMethod: string;
  originalStatus: number;
};

function getMethodsToTest(originalMethod: string): string[] {
  const upper = originalMethod.toUpperCase();
  if (upper === "GET") {
    return ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"];
  }
  if (upper === "POST") {
    return ["GET", "PUT", "DELETE", "OPTIONS"];
  }
  return ["GET", "POST", "OPTIONS"];
}

export default defineCheck<State>(({ step }) => {
  step("prepare", (state, context) => {
    const { request, response } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const originalMethod = request.getMethod().toUpperCase();
    const originalStatus = response.getCode();
    const methodsToTest = getMethodsToTest(originalMethod);

    return continueWith({
      nextStep: "testMethod",
      state: {
        methodsToTest,
        originalMethod,
        originalStatus,
      },
    });
  });

  step("testMethod", async (state, context) => {
    if (state.methodsToTest.length === 0) {
      return done({ state });
    }

    const [currentMethod, ...remaining] = state.methodsToTest;
    if (currentMethod === undefined) {
      return done({ state });
    }

    try {
      const spec = context.target.request.toSpec();
      spec.setMethod(currentMethod);

      const { request: testRequest, response: testResponse } =
        await context.sdk.requests.send(spec);

      if (testResponse !== undefined) {
        const testStatus = testResponse.getCode();

        if (currentMethod === "OPTIONS") {
          const allowMethods = testResponse.getHeader(
            "access-control-allow-methods",
          )?.[0];
          if (
            allowMethods !== undefined &&
            /\b(PUT|DELETE|PATCH)\b/i.test(allowMethods)
          ) {
            return done({
              findings: [
                {
                  name: "Dangerous HTTP Methods Allowed via CORS",
                  description: `The \`OPTIONS\` preflight response includes dangerous methods in \`Access-Control-Allow-Methods\`.\n\n**Allowed methods:** \`${allowMethods}\`\n\nThis may allow cross-origin write operations if credentials are also permitted.`,
                  severity: Severity.LOW,
                  correlation: {
                    requestID: testRequest.getId(),
                    locations: [],
                  },
                },
              ],
              state: { ...state, methodsToTest: remaining },
            });
          }
        }

        const restrictedStatuses = [401, 403, 405];
        if (
          restrictedStatuses.includes(state.originalStatus) &&
          testStatus >= 200 &&
          testStatus < 300
        ) {
          return done({
            findings: [
              {
                name: `HTTP Verb Tampering Bypass (${currentMethod})`,
                description: `The original \`${state.originalMethod}\` request returned status \`${state.originalStatus}\`, but switching to \`${currentMethod}\` returned status \`${testStatus}\`. This suggests the access control is based on HTTP method and can be bypassed.\n\n**Original:** \`${state.originalMethod}\` → \`${state.originalStatus}\`\n**Tampered:** \`${currentMethod}\` → \`${testStatus}\``,
                severity: Severity.MEDIUM,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: [],
                },
              },
            ],
            state: { ...state, methodsToTest: remaining },
          });
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "testMethod",
      state: { ...state, methodsToTest: remaining },
    });
  });

  return {
    metadata: {
      id: "http-verb-tampering",
      name: "HTTP Verb Tampering",
      description:
        "Detects access control bypasses by switching HTTP methods and checks for dangerous methods in CORS preflight responses",
      type: "active",
      tags: [Tags.ENFORCEMENT],
      severities: [Severity.MEDIUM, Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: 6,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({
      methodsToTest: [],
      originalMethod: "",
      originalStatus: 0,
    }),
  };
});
