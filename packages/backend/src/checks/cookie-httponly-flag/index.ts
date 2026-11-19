import { defineCheck, done, type Finding, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

const SESSION_NAMES = [
  "session",
  "sess",
  "sid",
  "auth",
  "token",
  "jsessionid",
  "phpsessid",
  "asp.net_sessionid",
  "aspsessionid",
  "connect.sid",
];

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

function isSessionLike(name: string): boolean {
  const lower = name.toLowerCase();
  return SESSION_NAMES.some((candidate) => lower.includes(candidate));
}

export default defineCheck<State>(({ step }) => {
  step("checkHttpOnly", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const setCookies = response.getHeader("set-cookie");
    if (setCookies === undefined || setCookies.length === 0) {
      return done({ state });
    }

    const findings: Finding[] = [];
    for (const cookie of setCookies) {
      if (!hasAttribute(cookie, "HttpOnly")) {
        const name = cookieName(cookie);
        const sessionLike = isSessionLike(name);
        findings.push({
          name: `Cookie '${name}' missing HttpOnly flag`,
          description: `The cookie \`${name}\` is set without the \`HttpOnly\` attribute, so it is readable by client-side JavaScript. If the application is affected by XSS, an attacker can steal this cookie.${sessionLike ? " This cookie name looks session/authentication related, increasing the impact." : ""}\n\n**Remediation:** Add the \`HttpOnly\` attribute to the \`Set-Cookie\` header.`,
          severity: sessionLike ? Severity.MEDIUM : Severity.LOW,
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
      id: "cookie-httponly-flag",
      name: "Cookie Without HttpOnly Flag",
      description:
        "Detects cookies lacking the HttpOnly attribute, making them accessible to JavaScript and stealable via XSS",
      type: "passive",
      tags: [Tags.COOKIES, Tags.HTTPONLY],
      severities: [Severity.MEDIUM, Severity.LOW],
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
