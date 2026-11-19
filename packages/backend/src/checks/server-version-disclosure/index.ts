import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

const VERSION_HEADERS = [
  "server",
  "x-powered-by",
  "x-aspnet-version",
  "x-aspnetmvc-version",
  "x-generator",
  "x-drupal-cache",
];

const VERSION_PATTERN = /\d+\.\d+/;

export default defineCheck<State>(({ step }) => {
  step("checkHeaders", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const findings: import("engine").Finding[] = [];

    for (const headerName of VERSION_HEADERS) {
      const values = response.getHeader(headerName);
      const value = values?.[0];

      if (value !== undefined && VERSION_PATTERN.test(value)) {
        findings.push({
          name: `Server Version Disclosed in '${headerName}'`,
          description: `The response header \`${headerName}\` discloses version information: \`${value}\`. Exposing server software versions aids attackers in identifying known vulnerabilities for the specific version.\n\n**Header:** \`${headerName}: ${value}\``,
          severity: Severity.INFO,
          correlation: {
            requestID: request.getId(),
            locations: [],
          },
        });
      }
    }

    if (findings.length === 0) {
      return done({ state });
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "server-version-disclosure",
      name: "Server Version Disclosure",
      description:
        "Detects server software version information leaked through response headers",
      type: "passive",
      tags: [Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
  };
});
