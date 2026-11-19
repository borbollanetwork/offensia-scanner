import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

const LISTING_SIGNATURES = [
  "Index of /",
  "<title>Directory listing for",
  "[To Parent Directory]",
];

export default defineCheck<State>(({ step }) => {
  step("checkListing", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const body = response.getBody()?.toText();
    if (body === undefined || body.length === 0) {
      return done({ state });
    }

    for (const signature of LISTING_SIGNATURES) {
      if (body.includes(signature)) {
        return done({
          findings: [
            {
              name: "Directory Listing Enabled",
              description: `The response exposes an automatic directory listing, revealing the names of files and subdirectories. This can disclose backups, source, or other sensitive files not meant to be enumerable.\n\n**Signature detected:**\n\`\`\`\n${signature}\n\`\`\`\n\n**Remediation:** Disable automatic directory indexing on the web server.`,
              severity: Severity.MEDIUM,
              correlation: { requestID: request.getId(), locations: [] },
            },
          ],
          state,
        });
      }
    }

    return done({ state });
  });

  return {
    metadata: {
      id: "directory-listing",
      name: "Directory Listing Enabled",
      description:
        "Detects responses that expose automatic directory listings revealing file and directory names",
      type: "passive",
      tags: [Tags.DIRECTORY_LISTING, Tags.INFORMATION_DISCLOSURE],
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
