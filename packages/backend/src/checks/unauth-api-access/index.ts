import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  baselineStatus: number;
  baselineLength: number;
};

function hasAuth(
  request: { getHeader: (name: string) => string[] | undefined },
): boolean {
  const auth = request.getHeader("authorization");
  const cookie = request.getHeader("cookie");
  return (
    (auth !== undefined && auth.length > 0) ||
    (cookie !== undefined && cookie.length > 0)
  );
}

export default defineCheck<State>(({ step }) => {
  step("prepare", (state, context) => {
    const { response } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const baselineStatus = response.getCode();
    if (baselineStatus < 200 || baselineStatus >= 300) {
      return done({ state });
    }

    const baselineLength = response.getBody()?.toText()?.length ?? 0;

    return continueWith({
      nextStep: "stripAuth",
      state: { baselineStatus, baselineLength },
    });
  });

  step("stripAuth", async (state, context) => {
    try {
      const spec = context.target.request.toSpec();
      spec.removeHeader("Authorization");
      spec.removeHeader("Cookie");

      const { request: testRequest, response: testResponse } =
        await context.sdk.requests.send(spec);

      if (testResponse !== undefined) {
        const status = testResponse.getCode();
        const length = testResponse.getBody()?.toText()?.length ?? 0;

        const sameStatus = status >= 200 && status < 300;
        const similarLength =
          state.baselineLength === 0
            ? length === 0
            : Math.abs(length - state.baselineLength) /
                state.baselineLength <=
              0.1;

        if (sameStatus && similarLength) {
          return done({
            findings: [
              {
                name: "Endpoint Accessible Without Authentication",
                description: `The request carried authentication (\`Authorization\` and/or \`Cookie\`). After removing those credentials the endpoint still returned status \`${status}\` with a nearly identical body (baseline ${state.baselineLength} bytes vs ${length} bytes).\n\nThis indicates authentication is not enforced server-side — a broken authentication / access-control weakness.`,
                severity: Severity.HIGH,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: [],
                },
              },
            ],
            state,
          });
        }
      }
    } catch {
      // inconclusive
    }

    return done({ state });
  });

  return {
    metadata: {
      id: "unauth-api-access",
      name: "Broken Authentication Enforcement",
      description:
        "Resends authenticated requests without credentials to detect endpoints that do not enforce authentication",
      type: "active",
      tags: [Tags.AUTH, Tags.ACCESS_CONTROL, Tags.API],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 1,
        maxRequests: 2,
      },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    when: (target) => hasAuth(target.request),
    initState: () => ({ baselineStatus: 0, baselineLength: 0 }),
  };
});
