import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

function parseCookieName(setCookie: string): string {
  const eqIndex = setCookie.indexOf("=");
  if (eqIndex === -1) return setCookie.trim();
  return setCookie.substring(0, eqIndex).trim();
}

function hasSameSite(setCookie: string): boolean {
  return /;\s*samesite\s*=/i.test(setCookie);
}

function getSameSiteValue(setCookie: string): string | undefined {
  const match = setCookie.match(/;\s*samesite\s*=\s*(\w+)/i);
  return match?.[1]?.toLowerCase();
}

function hasSecureFlag(setCookie: string): boolean {
  return /;\s*secure\b/i.test(setCookie);
}

export default defineCheck<State>(({ step }) => {
  step("checkCookies", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const setCookieHeaders = response.getHeader("set-cookie");
    if (setCookieHeaders === undefined || setCookieHeaders.length === 0) {
      return done({ state });
    }

    const findings: import("engine").Finding[] = [];

    for (const header of setCookieHeaders) {
      const cookieName = parseCookieName(header);
      if (cookieName === "") continue;

      if (!hasSameSite(header)) {
        findings.push({
          name: `Missing SameSite attribute on cookie '${cookieName}'`,
          description: `The cookie \`${cookieName}\` does not have the \`SameSite\` attribute set. Without this attribute, the browser defaults to \`SameSite=Lax\` in modern browsers, but older browsers may treat it as \`None\`, making the cookie susceptible to cross-site request forgery (CSRF) attacks.\n\n**Set-Cookie header:**\n\`\`\`\n${header}\n\`\`\``,
          severity: Severity.LOW,
          correlation: {
            requestID: request.getId(),
            locations: [],
          },
        });
      } else {
        const sameSiteValue = getSameSiteValue(header);
        if (sameSiteValue === "none" && !hasSecureFlag(header)) {
          findings.push({
            name: `SameSite=None without Secure on cookie '${cookieName}'`,
            description: `The cookie \`${cookieName}\` has \`SameSite=None\` but lacks the \`Secure\` flag. Browsers will reject cookies with \`SameSite=None\` that are not also marked \`Secure\`, but this misconfiguration indicates the developer intended cross-site usage without proper transport security.\n\n**Set-Cookie header:**\n\`\`\`\n${header}\n\`\`\``,
            severity: Severity.MEDIUM,
            correlation: {
              requestID: request.getId(),
              locations: [],
            },
          });
        }
      }
    }

    if (findings.length === 0) {
      return done({ state });
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "cookie-samesite",
      name: "Cookie SameSite Attribute",
      description:
        "Detects cookies missing the SameSite attribute or using SameSite=None without the Secure flag",
      type: "passive",
      tags: [Tags.COOKIES, Tags.CSRF],
      severities: [Severity.MEDIUM, Severity.LOW],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
  };
});
