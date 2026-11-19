import { continueWith, defineCheck, done, Severity } from "engine";

import {
  extractParameters,
  hasParameters,
  type Parameter,
} from "../../utils";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  testParams: Parameter[];
  currentParamIndex: number;
  baselineBodyLength: number;
};

export default defineCheck<State>(({ step }) => {
  step("baseline", (state, context) => {
    const testParams = extractParameters(context);
    if (testParams.length === 0) {
      return done({ state });
    }

    const baselineBodyLength =
      context.target.response?.getBody()?.toText()?.length ?? 0;

    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0,
        baselineBodyLength,
      },
    });
  });

  step("testParams", async (state, context) => {
    if (state.currentParamIndex >= state.testParams.length) {
      return done({ state });
    }

    const param = state.testParams[state.currentParamIndex];
    if (param === undefined) {
      return done({ state });
    }

    const spec = context.target.request.toSpec();
    const currentQuery = context.target.request.getQuery();
    const duplicateValue = param.value + "_hpp_test";
    const hppParam = `${encodeURIComponent(param.name)}=${encodeURIComponent(duplicateValue)}`;
    const newQuery = currentQuery ? currentQuery + "&" + hppParam : hppParam;
    spec.setQuery(newQuery);

    try {
      const { request, response } = await context.sdk.requests.send(spec);

      if (response !== undefined) {
        const responseBody = response.getBody()?.toText() ?? "";
        const responseLength = responseBody.length;

        const lengthDiff = Math.abs(responseLength - state.baselineBodyLength);
        const hasDuplicate = responseBody.includes(duplicateValue);

        if (hasDuplicate && lengthDiff > 10) {
          return done({
            findings: [
              {
                name: `HTTP Parameter Pollution in '${param.name}'`,
                description: `Parameter \`${param.name}\` in ${param.source} is susceptible to HTTP parameter pollution. Duplicating the parameter with value \`${duplicateValue}\` resulted in a different response (body length changed by ${lengthDiff} bytes), and the duplicate value appeared in the response.\n\nDifferent server-side technologies handle duplicate parameters differently (first wins, last wins, concatenation), which can be exploited to bypass input validation or WAF rules.`,
                severity: Severity.LOW,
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
      // Skip on error
    }

    return continueWith({
      nextStep: "testParams",
      state: {
        ...state,
        currentParamIndex: state.currentParamIndex + 1,
      },
    });
  });

  return {
    metadata: {
      id: "http-param-pollution",
      name: "HTTP Parameter Pollution",
      description:
        "Detects HTTP parameter pollution by duplicating query and body parameters and comparing responses",
      type: "active",
      tags: [Tags.PARAMETER_POLLUTION, Tags.INPUT_VALIDATION],
      severities: [Severity.LOW],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity",
      },
    },
    dedupeKey: keyStrategy()
      .withMethod()
      .withHost()
      .withPort()
      .withPath()
      .build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
      baselineBodyLength: 0,
    }),
    when: (target) => hasParameters(target),
  };
});
