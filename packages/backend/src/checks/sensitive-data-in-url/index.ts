import { defineCheck, done, type Finding, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

const SENSITIVE_NAMES = [
  "token",
  "access_token",
  "refresh_token",
  "api_key",
  "apikey",
  "secret",
  "password",
  "passwd",
  "pwd",
  "session",
  "sessionid",
  "sid",
  "auth",
  "jwt",
  "key",
  "credential",
];

const JWT_REGEX = /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/;
const LONG_SECRET_REGEX = /^[A-Za-z0-9+/_-]{32,}={0,2}$/;

export default defineCheck<State>(({ step }) => {
  step("checkUrl", (state, context) => {
    const { request } = context.target;

    const query = request.getQuery();
    if (query === undefined || query === "") {
      return done({ state });
    }

    const pairs: [string, string][] = [];
    try {
      new URLSearchParams(query).forEach((value, name) => {
        pairs.push([name, value]);
      });
    } catch {
      return done({ state });
    }

    const findings: Finding[] = [];
    const flagged = new Set<string>();

    for (const [name, value] of pairs) {
      if (flagged.has(name)) continue;

      const nameLower = name.toLowerCase();
      const nameMatch = SENSITIVE_NAMES.some((candidate) =>
        nameLower.includes(candidate),
      );
      const valueMatch =
        JWT_REGEX.test(value) || LONG_SECRET_REGEX.test(value);

      if (nameMatch || valueMatch) {
        flagged.add(name);
        const reason = nameMatch
          ? `the parameter name \`${name}\` suggests sensitive content`
          : `the parameter \`${name}\` carries a token-like value`;
        findings.push({
          name: `Sensitive Data in URL parameter '${name}'`,
          description: `The request transmits sensitive data in the URL query string (${reason}). Values in the query string are commonly logged by servers, proxies, and browser history, and leak via the \`Referer\` header to third parties.\n\n**Remediation:** Transmit secrets in the request body or an \`Authorization\` header, never in the URL.`,
          severity: Severity.MEDIUM,
          correlation: { requestID: request.getId(), locations: [] },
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
      id: "sensitive-data-in-url",
      name: "Sensitive Data in URL",
      description:
        "Detects tokens, credentials, and session identifiers passed in the URL query string where they can leak via logs and the Referer header",
      type: "passive",
      tags: [Tags.SENSITIVE_DATA, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
  };
});
