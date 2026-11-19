import { continueWith, defineCheck, done, Severity, type Finding, type RuntimeContext } from "engine";

import { normalizeBody } from "../../evidence/baseline";
import { newMarker } from "../../evidence/sanitize";
import { keyStrategy } from "../../utils/key";

export type HeaderDifferentialInput = {
  context: RuntimeContext;
  requestID: string;
  baselineBody: string;
  probeBody: string;
  cleanBody: string;
  status?: number;
  getHeader: (name: string) => string[] | undefined;
  marker: string;
};

export type HeaderDifferentialConfig = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  severities: Severity[];
  headers: Record<string, string>;
  path?: string;
  evaluate: (input: HeaderDifferentialInput) => Finding | undefined;
};

type State = {
  baselineBody: string;
  probeBody: string;
  status?: number;
  getHeader: (name: string) => string[] | undefined;
  marker: string;
};

export function createHeaderDifferentialCheck(config: HeaderDifferentialConfig) {
  return defineCheck<State>(({ step }) => {
    step("baseline", async (state, context) => {
      const { response } = await context.sdk.requests.send(context.target.request.toSpec());
      return continueWith({
        nextStep: "probe",
        state: {
          ...state,
          baselineBody: normalizeBody(response?.getBody()?.toText() ?? ""),
          status: response?.getCode(),
          getHeader: (name) => response?.getHeader(name),
          marker: newMarker(config.id),
        },
      });
    });

    step("probe", async (state, context) => {
      const spec = context.target.request.toSpec();
      for (const [name, value] of Object.entries(config.headers)) spec.setHeader(name, value.replaceAll("§MARK", state.marker));
      if (config.path) spec.setPath(config.path.replaceAll("§MARK", state.marker));
      const { response } = await context.sdk.requests.send(spec);
      return continueWith({
        nextStep: "clean",
        state: {
          ...state,
          probeBody: normalizeBody(response?.getBody()?.toText() ?? ""),
          status: response?.getCode(),
          getHeader: (name) => response?.getHeader(name),
        },
      });
    });

    step("clean", async (state, context) => {
      const { response } = await context.sdk.requests.send(context.target.request.toSpec());
      const finding = config.evaluate({
        context,
        baselineBody: state.baselineBody,
        probeBody: state.probeBody,
        cleanBody: normalizeBody(response?.getBody()?.toText() ?? ""),
        requestID: context.target.request.getId(),
        status: response?.getCode(),
        getHeader: (name) => response?.getHeader(name),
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
        aggressivity: { minRequests: 3, maxRequests: 3 },
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
      initState: () => ({ baselineBody: "", probeBody: "", getHeader: () => undefined, marker: "" }),
    };
  });
}
