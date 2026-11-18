import { continueWith, defineCheck, done, Severity } from "engine";

import { extractParameters, type Parameter } from "../../utils";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

const CALLBACK_PARAM_NAMES = ["callback", "cb", "jsonp", "jsonpcallback", "func", "fn"];
const CANARY = "evil_callback_12345";

type State = {
  testParams: Parameter[];
  currentParamIndex: number;
};

export default defineCheck<State>(({ step }) => {
  step("findCallbackParams", (state, context) => {
    const allParams = extractParameters(context);
    const callbackParams = allParams.filter((param) =>
      CALLBACK_PARAM_NAMES.includes(param.name.toLowerCase()),
    );

    if (callbackParams.length === 0) {
      const responseBody = context.target.response?.getBody()?.toText();
      if (responseBody !== undefined && /\w+\s*\(/.test(responseBody)) {
        const queryParams = allParams.filter((p) => p.source === "query");
        if (queryParams.length > 0) {
          return continueWith({
            nextStep: "testCallback",
            state: { testParams: queryParams, currentParamIndex: 0 },
          });
        }
      }
      return done({ state });
    }

    return continueWith({
      nextStep: "testCallback",
      state: { testParams: callbackParams, currentParamIndex: 0 },
    });
  });

  step("testCallback", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }

    const param = state.testParams[state.currentParamIndex];
    if (param === undefined) {
      return done({ state });
    }

    try {
      const spec = param.inject(CANARY);
      const { request, response } = await context.sdk.requests.send(spec);

      if (response !== undefined) {
        const body = response.getBody()?.toText() ?? "";

        if (body.includes(CANARY + "(")) {
          return done({
            findings: [
              {
                name: `JSONP Callback Injection in parameter '${param.name}'`,
                description: `Parameter \`${param.name}\` controls a JSONP callback function name. An attacker can use this to exfiltrate data cross-origin.\n\n**Payload used:**\n\`\`\`\n${CANARY}\n\`\`\`\n\nThe response contained \`${CANARY}(\` confirming the callback is reflected.`,
                severity: Severity.MEDIUM,
                correlation: {
                  requestID: request.getId(),
                  locations: [],
                },
              },
            ],
            state,
          });
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "testCallback",
      state: { ...state, currentParamIndex: state.currentParamIndex + 1 },
    });
  });

  return {
    metadata: {
      id: "jsonp-callback",
      name: "JSONP Callback Injection",
      description: "Detects JSONP endpoints that allow callback function name injection",
      type: "active",
      tags: [Tags.XSS, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity",
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
    }),
    when: (target) => {
      const query = target.request.getQuery();
      return query !== undefined && query !== "";
    },
  };
});
