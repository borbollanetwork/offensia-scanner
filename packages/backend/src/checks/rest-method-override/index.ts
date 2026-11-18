import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type OverrideTest = { header: string; value: string };

type State = {
  baselineStatus: number;
  tests: OverrideTest[];
};

const OVERRIDE_TESTS: OverrideTest[] = [
  { header: "X-HTTP-Method-Override", value: "DELETE" },
  { header: "X-HTTP-Method", value: "PUT" },
  { header: "X-Method-Override", value: "DELETE" },
];

export default defineCheck<State>(({ step }) => {
  step("prepare", (state, context) => {
    const { response } = context.target;
    if (response === undefined) {
      return done({ state });
    }

    return continueWith({
      nextStep: "testOverride",
      state: {
        baselineStatus: response.getCode(),
        tests: [...OVERRIDE_TESTS],
      },
    });
  });

  step("testOverride", async (state, context) => {
    if (state.tests.length === 0) {
      return done({ state });
    }

    const [current, ...remaining] = state.tests;
    if (current === undefined) {
      return done({ state });
    }

    try {
      const spec = context.target.request.toSpec();
      spec.setHeader(current.header, current.value);

      const { request: testRequest, response: testResponse } =
        await context.sdk.requests.send(spec);

      if (testResponse !== undefined) {
        const status = testResponse.getCode();
        const honored =
          status !== state.baselineStatus &&
          (status === 200 ||
            status === 202 ||
            status === 204 ||
            (status >= 200 && status < 300));

        if (honored) {
          return done({
            findings: [
              {
                name: "HTTP Method Override Honored",
                description: `Adding the header \`${current.header}: ${current.value}\` changed the response status from baseline \`${state.baselineStatus}\` to \`${status}\`, indicating the server honors method-override headers.\n\nMethod override can be abused to reach privileged verbs (e.g. \`DELETE\`/\`PUT\`) through a permitted \`GET\`/\`POST\`, bypassing method-based access controls and WAF rules.`,
                severity: Severity.MEDIUM,
                correlation: {
                  requestID: testRequest.getId(),
                  locations: [],
                },
              },
            ],
            state: { ...state, tests: remaining },
          });
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "testOverride",
      state: { ...state, tests: remaining },
    });
  });

  return {
    metadata: {
      id: "rest-method-override",
      name: "HTTP Method Override",
      description:
        "Detects servers that honor X-HTTP-Method-Override style headers, enabling verb-based access-control bypass",
      type: "active",
      tags: [Tags.API, Tags.ENFORCEMENT, Tags.ACCESS_CONTROL],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: 3,
      },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({ baselineStatus: 0, tests: [] }),
  };
});
