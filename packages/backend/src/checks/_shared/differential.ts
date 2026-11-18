import { continueWith, defineCheck, done, Severity, type Finding, type RuntimeContext } from "engine";

import { extractParameters, hasParameters, keyStrategy, type Parameter } from "../../utils";
import { normalizeBody } from "../../evidence/baseline";
import { newMarker } from "../../evidence/sanitize";
import { generateVariants } from "../../payloads/generate";
import type { PayloadFamily } from "../../payloads/family";

export type DifferentialInput = {
  context: RuntimeContext;
  param: Parameter;
  payload: string;
  baselineBody: string;
  body: string;
  requestID: string;
  status?: number;
  getHeader: (name: string) => string[] | undefined;
  timeDelta: number;
  marker: string;
};

export type DifferentialConfig = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  severities: Severity[];
  payloads: string[];
  family?: PayloadFamily;
  evaluate?: (input: DifferentialInput) => Finding | undefined;
  verify?: (input: DifferentialInput) => Finding | undefined;
  when?: (target: Parameters<typeof hasParameters>[0]) => boolean;
};

type State = {
  params: Parameter[];
  payloads: string[];
  currentParamIndex: number;
  currentPayloadIndex: number;
  baselineBody: string;
  baselineTime: number;
  marker: string;
  candidate?: Finding;
};

export function createDifferentialCheck(config: DifferentialConfig) {
  return defineCheck<State>(({ step }) => {
    step("findParameters", (state, context) => {
      const params = extractParameters(context);
      if (params.length === 0) return done({ state });
      const generated = config.family
        ? generateVariants(
            config.family,
            { seed: context.config.motor?.seed ?? "offensia" },
            Math.min(context.config.motor?.maxVariantsPerFamily ?? config.family.maxRequests, config.family.maxRequests),
          ).map((variant) => variant.value)
        : [];
      return continueWith({
        nextStep: "measureBaseline",
        state: { ...state, params, payloads: [...config.payloads, ...generated], currentParamIndex: 0, currentPayloadIndex: 0, baselineBody: "", baselineTime: 0 },
      });
    });

    step("measureBaseline", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const startedAt = Date.now();
      const { response } = await context.sdk.requests.send(param.inject(param.value));
      const baselineTime = Date.now() - startedAt;
      const baselineBody = normalizeBody(response?.getBody()?.toText() ?? "");
      return continueWith({
        nextStep: "testPayloads",
        state: { ...state, baselineBody, baselineTime, currentPayloadIndex: 0 },
      });
    });

    step("testPayloads", async (state, context) => {
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      if (state.currentPayloadIndex >= state.payloads.length) {
        const nextParamIndex = state.currentParamIndex + 1;
        if (nextParamIndex >= state.params.length) return done({ state });
        return continueWith({
          nextStep: "measureBaseline",
          state: { ...state, currentParamIndex: nextParamIndex, currentPayloadIndex: 0 },
        });
      }
      const marker = newMarker(config.id);
      const payload = state.payloads[state.currentPayloadIndex]!.replaceAll("§MARK", marker);
      const startedAt = Date.now();
      const { request, response } = await context.sdk.requests.send(param.inject(payload));
      const timeDelta = Date.now() - startedAt - state.baselineTime;
      const body = response?.getBody()?.toText() ?? "";
      const finding = config.evaluate?.({
        context,
        param,
        payload,
        baselineBody: state.baselineBody,
        body: normalizeBody(body),
        requestID: request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
        timeDelta,
        marker,
      });
      if (config.verify) {
        return continueWith({
          nextStep: "verify",
          state: { ...state, marker, candidate: finding },
        });
      }
      if (finding) return done({ findings: [finding], state });
      return continueWith({
        nextStep: "testPayloads",
        state: { ...state, currentPayloadIndex: state.currentPayloadIndex + 1 },
      });
    });

    step("verify", async (state, context) => {
      if (!config.verify) return done({ state });
      const param = state.params[state.currentParamIndex];
      if (!param) return done({ state });
      const { request, response } = await context.sdk.requests.send(param.inject(param.value));
      const finding = config.verify({
        context,
        param,
        payload: state.payloads[state.currentPayloadIndex] ?? "",
        baselineBody: state.baselineBody,
        body: normalizeBody(response?.getBody()?.toText() ?? ""),
        requestID: request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
        timeDelta: 0,
        marker: state.marker,
      });
      return done({ findings: finding ? [finding] : undefined, state });
    });

    return {
      metadata: {
        id: config.id,
        name: config.name,
        description: config.description,
        type: "active",
        tags: config.tags,
        severities: config.severities,
        aggressivity: { minRequests: 1, maxRequests: config.payloads.length + (config.family?.maxRequests ?? 0) + 1 },
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ params: [], payloads: config.payloads, currentParamIndex: 0, currentPayloadIndex: 0, baselineBody: "", baselineTime: 0, marker: "" }),
      when: config.when ?? ((target) => hasParameters(target)),
    };
  });
}
