import { continueWith, defineCheck, done, Severity } from "engine";

import { extractParameters, hasParameters, keyStrategy, type Parameter } from "../../utils";
import { createOobProvider } from "../../services/oob";
import { pollEventsSince, type OobProviderFactory } from "../../services/oob/types";

export type OobCheckConfig = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  severity: Severity;
  payload: (host: string) => string;
  oracle: string;
};

type State = {
  params: Parameter[];
  currentParamIndex: number;
  host: string;
};

export function createOobCheck(config: OobCheckConfig, providerFactory: OobProviderFactory = createOobProvider) {
  return defineCheck<State>(({ step }) => {
    step("findParameters", (state, context) => {
      const params = extractParameters(context);
      if (params.length === 0) return done({ state });
      return continueWith({ nextStep: "healthCheck", state: { ...state, params, currentParamIndex: 0, host: "" } });
    });

    step("healthCheck", async (state, context) => {
      const configMotor = context.config.motor!;
      const provider = await providerFactory(configMotor.oob);
      if (!(await provider.healthCheck(provider.zone))) return done({ state });
      const host = provider.createUniqueHost(config.id, config.id);
      return continueWith({ nextStep: "sendProbe", state: { ...state, host } });
    });

    step("sendProbe", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const provider = await providerFactory(context.config.motor!.oob);
      const { request } = await context.sdk.requests.send(param.inject(config.payload(state.host)));
      const events = await pollEventsSince(
        provider,
        context.config.motor!.oob,
        provider.zone,
        Date.now() - 5000,
        (event) => event.hostname === state.host,
      );
      if (events.some((event) => event.hostname === state.host)) {
        return done({
          findings: [{
            name: `${config.name} in parameter '${param.name}'`,
            description: `${config.oracle}\n\nCallback host: ${state.host}\nRequest ID: ${request.getId()}\nNegative control: no matching callback is required for a negative result; absence remains inconclusive.`,
            severity: config.severity,
            validationStatus: "validated",
            correlation: { requestID: request.getId(), locations: [] },
          }],
          state,
        });
      }
      return continueWith({
        nextStep: "nextParameter",
        state: { ...state, currentParamIndex: state.currentParamIndex + 1 },
      });
    });

    step("nextParameter", (state) => done({ state }));

    return {
      metadata: {
        id: config.id,
        name: config.name,
        description: config.description,
        type: "active",
        tags: config.tags,
        severities: [config.severity],
        aggressivity: { minRequests: 2, maxRequests: 3 },
        requiredCapabilities: ["oob"],
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ params: [], currentParamIndex: 0, host: "" }),
      when: (target) => hasParameters(target),
    };
  });
}
