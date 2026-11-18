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
};

type PayloadPair = {
  truePayload: string;
  falsePayload: string;
  flavor: string;
};

function buildPairs(baseValue: string): PayloadPair[] {
  return [
    {
      truePayload: baseValue + "' AND '1'='1",
      falsePayload: baseValue + "' AND '1'='2",
      flavor: "single-quote string context",
    },
    {
      truePayload: baseValue + " AND 1=1",
      falsePayload: baseValue + " AND 1=2",
      flavor: "numeric context",
    },
  ];
}

function bodyLength(text: string | undefined): number {
  return text === undefined ? -1 : text.length;
}

function pctDiff(a: number, b: number): number {
  const base = Math.max(a, 1);
  return Math.abs(a - b) / base;
}

export default defineCheck<State>(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters(context);

    if (testParams.length === 0) {
      return done({ state });
    }

    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0,
      },
    });
  });

  step("testParam", async (state, context) => {
    if (
      state.testParams.length === 0 ||
      state.currentParamIndex >= state.testParams.length
    ) {
      return done({ state });
    }

    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === undefined) {
      return done({ state });
    }

    const advance = () =>
      continueWith({
        nextStep: "testParam",
        state: {
          ...state,
          currentParamIndex: state.currentParamIndex + 1,
        },
      });

    // Baseline request (original value)
    const baselineSpec = currentParam.inject(currentParam.value);
    const baselineResult = await context.sdk.requests.send(baselineSpec);
    const baselineRepeat = await context.sdk.requests.send(currentParam.inject(currentParam.value));
    const baselineLen = bodyLength(baselineResult.response?.getBody()?.toText());
    const repeatLen = bodyLength(baselineRepeat.response?.getBody()?.toText());
    if (baselineLen <= 0 || repeatLen <= 0 || pctDiff(baselineLen, repeatLen) > 0.02 ||
        baselineResult.response?.getCode() !== baselineRepeat.response?.getCode()) {
      return advance();
    }

    for (const pair of buildPairs(currentParam.value)) {
      const trueResult = await context.sdk.requests.send(
        currentParam.inject(pair.truePayload),
      );
      const falseResult = await context.sdk.requests.send(
        currentParam.inject(pair.falsePayload),
      );
      const trueRepeat = await context.sdk.requests.send(currentParam.inject(pair.truePayload));
      const falseRepeat = await context.sdk.requests.send(currentParam.inject(pair.falsePayload));

      const trueLen = bodyLength(trueResult.response?.getBody()?.toText());
      const falseLen = bodyLength(falseResult.response?.getBody()?.toText());
      const trueRepeatLen = bodyLength(trueRepeat.response?.getBody()?.toText());
      const falseRepeatLen = bodyLength(falseRepeat.response?.getBody()?.toText());

      if (trueLen <= 0 || falseLen <= 0 || trueRepeatLen <= 0 || falseRepeatLen <= 0) {
        continue;
      }

      // TRUE must closely match baseline (<=5%), FALSE must diverge (>10%)
      // from both baseline and TRUE. This differential confirms the boolean
      // condition influences the query result.
      const trueMatchesBaseline = pctDiff(baselineLen, trueLen) <= 0.05;
      const falseDiffersBaseline = pctDiff(baselineLen, falseLen) > 0.1;
      const falseDiffersTrue = pctDiff(trueLen, falseLen) > 0.1;

      const repeatStable = pctDiff(trueLen, trueRepeatLen) <= 0.02 &&
        pctDiff(falseLen, falseRepeatLen) <= 0.02;
      const statusStable = trueResult.response?.getCode() === baselineResult.response?.getCode() &&
        trueRepeat.response?.getCode() === baselineResult.response?.getCode() &&
        falseResult.response?.getCode() === falseRepeat.response?.getCode();
      if (trueMatchesBaseline && falseDiffersBaseline && falseDiffersTrue &&
          pctDiff(baselineLen, trueRepeatLen) <= 0.05 &&
          pctDiff(baselineLen, falseRepeatLen) > 0.1 && repeatStable && statusStable) {
        return done({
          findings: [
            {
              name:
                "Reproducible boolean differential in '" +
                currentParam.name +
                "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} showed a repeatable boolean differential (${pair.flavor}). This is a strong SQL injection signal; query control and impact still require manual validation. Original parameter value is omitted from this report.\n\n**TRUE suffix:** \`${pair.truePayload.slice(currentParam.value.length)}\`\n**FALSE suffix:** \`${pair.falsePayload.slice(currentParam.value.length)}\`\n\n**Response lengths:** baseline ${baselineLen}/${repeatLen}; TRUE ${trueLen}/${trueRepeatLen}; FALSE ${falseLen}/${falseRepeatLen} bytes.`,
              severity: Severity.HIGH,
              correlation: {
                requestID: trueResult.request.getId(),
                locations: [],
              },
            },
          ],
          state,
        });
      }
    }

    return advance();
  });

  return {
    runOnDiscoveredTarget: true,
    metadata: {
      id: "boolean-blind-sqli",
      name: "Boolean-Based Blind SQL Injection",
      description:
        "Detects boolean-based blind SQL injection using a TRUE/FALSE differential against a baseline to confirm the finding with high confidence",
      type: "active",
      tags: [Tags.SQLI, Tags.INJECTION],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 6,
        maxRequests: "Infinity",
      },
    },
    dedupeKey: keyStrategy()
      .withMethod()
      .withHost()
      .withPort()
      .withPath()
      .withQueryKeys()
      .build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
    }),
    when: (target) => hasParameters(target),
  };
});
