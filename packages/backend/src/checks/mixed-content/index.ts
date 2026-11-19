import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

const MIXED_CONTENT_REGEX = /(?:src|href)\s*=\s*["']http:\/\/[^"']+/gi;

export default defineCheck<State>(({ step }) => {
  step("checkMixedContent", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const isHttps = new URL(request.getUrl()).protocol === "https:";
    if (!isHttps) {
      return done({ state });
    }

    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (contentType === undefined || !contentType.includes("text/html")) {
      return done({ state });
    }

    const body = response.getBody()?.toText();
    if (body === undefined) {
      return done({ state });
    }

    const matches = body.match(MIXED_CONTENT_REGEX);
    if (matches === null || matches.length === 0) {
      return done({ state });
    }

    const unique = [...new Set(matches)].slice(0, 10);

    return done({
      findings: [
        {
          name: "Mixed Content Over HTTPS",
          description: `This page is served over HTTPS but references ${matches.length} resource(s) over insecure \`http://\`. Mixed content can be intercepted or modified by a network attacker and may be blocked by browsers.\n\n**Sample references:**\n\`\`\`\n${unique.join("\n")}\n\`\`\``,
          severity: Severity.MEDIUM,
          correlation: { requestID: request.getId(), locations: [] },
        },
      ],
      state,
    });
  });

  return {
    metadata: {
      id: "mixed-content",
      name: "Mixed Content",
      description:
        "Detects HTTPS pages that load scripts, styles, images, or frames over insecure HTTP",
      type: "passive",
      tags: [Tags.MIXED_CONTENT],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
    when: (target) => target.response !== undefined,
  };
});
