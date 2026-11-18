import { defineCheck, done, type Finding, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

function cookieName(setCookie: string): string {
  const firstPair = setCookie.split(";")[0] ?? "";
  const eqIdx = firstPair.indexOf("=");
  return eqIdx === -1 ? firstPair.trim() : firstPair.slice(0, eqIdx).trim();
}

function hasAttribute(setCookie: string, attr: string): boolean {
  return setCookie
    .split(";")
    .slice(1)
    .some((part) => part.trim().toLowerCase() === attr.toLowerCase());
}

export default defineCheck<State>(({ step }) => {
  step("checkSecureFlag", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const isHttps = new URL(request.getUrl()).protocol === "https:";
    if (!isHttps) {
      return done({ state });
    }

    const setCookies = response.getHeader("set-cookie");
    if (setCookies === undefined || setCookies.length === 0) {
      return done({ state });
    }

    const findings: Finding[] = [];
    for (const cookie of setCookies) {
      if (!hasAttribute(cookie, "Secure")) {
        const name = cookieName(cookie);
        findings.push({
          name: `Cookie '${name}' missing Secure flag`,
          description: `The cookie \`${name}\` is set over HTTPS without the \`Secure\` attribute. It may therefore be transmitted over plaintext HTTP, exposing it to network interception.\n\n**Remediation:** Add the \`Secure\` attribute to the \`Set-Cookie\` header.`,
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
      id: "cookie-secure-flag",
      name: "Cookie Without Secure Flag",
      description:
        "Detects cookies set over HTTPS that lack the Secure attribute, allowing transmission over plaintext HTTP",
      type: "passive",
      tags: [Tags.COOKIES, Tags.SECURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
    when: (target) => target.response !== undefined,
  };
});
