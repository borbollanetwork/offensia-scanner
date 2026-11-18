import { defineCheck, done, type Finding, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

export default defineCheck<State>(({ step }) => {
  step("evaluateCsp", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const findings: Finding[] = [];
    const push = (name: string, description: string, severity: Severity) => {
      findings.push({
        name,
        description,
        severity,
        correlation: { requestID: request.getId(), locations: [] },
      });
    };

    const csp = response.getHeader("content-security-policy")?.[0];

    if (csp === undefined || csp.trim() === "") {
      push(
        "Missing Content-Security-Policy",
        "The response does not include a `Content-Security-Policy` header. A well-configured CSP is a strong defense-in-depth mitigation against XSS and data injection attacks.",
        Severity.LOW,
      );
      return done({ findings, state });
    }

    const cspLower = csp.toLowerCase();

    const directives = new Map<string, string>();
    for (const part of cspLower.split(";")) {
      const trimmed = part.trim();
      if (trimmed === "") continue;
      const spaceIdx = trimmed.indexOf(" ");
      const name = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
      const value = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1);
      directives.set(name, value);
    }

    const scriptSrc = directives.get("script-src") ?? directives.get("default-src");
    const defaultSrc = directives.get("default-src");

    if (scriptSrc !== undefined && scriptSrc.includes("'unsafe-inline'")) {
      push(
        "CSP allows 'unsafe-inline' scripts",
        `The CSP \`script-src\` (or fallback \`default-src\`) directive includes \`'unsafe-inline'\`, which permits inline scripts and largely defeats the XSS protection CSP is meant to provide.\n\n**Policy:**\n\`\`\`\n${csp}\n\`\`\``,
        Severity.MEDIUM,
      );
    }

    if (scriptSrc !== undefined && scriptSrc.includes("'unsafe-eval'")) {
      push(
        "CSP allows 'unsafe-eval'",
        `The CSP includes \`'unsafe-eval'\`, allowing \`eval()\` and similar string-to-code APIs that broaden the XSS attack surface.\n\n**Policy:**\n\`\`\`\n${csp}\n\`\`\``,
        Severity.MEDIUM,
      );
    }

    const hasWildcard = (value: string | undefined): boolean => {
      if (value === undefined) return false;
      return value
        .split(/\s+/)
        .some((token) => token === "*" || token === "http:" || token === "https:");
    };

    if (hasWildcard(scriptSrc) || hasWildcard(defaultSrc)) {
      push(
        "CSP uses a wildcard source",
        `The CSP \`script-src\`/\`default-src\` directive uses a wildcard (\`*\`, \`http:\` or \`https:\`), allowing scripts from any origin and negating most of the policy's value.\n\n**Policy:**\n\`\`\`\n${csp}\n\`\`\``,
        Severity.MEDIUM,
      );
    }

    if (!directives.has("object-src")) {
      push(
        "CSP missing object-src 'none'",
        "The CSP does not define `object-src 'none'`. Without it, legacy plugin content (`<object>`, `<embed>`) can be used to bypass script restrictions.",
        Severity.LOW,
      );
    }

    if (!directives.has("frame-ancestors")) {
      push(
        "CSP missing frame-ancestors",
        "The CSP does not define a `frame-ancestors` directive, so the page may be framed by other origins (clickjacking) unless `X-Frame-Options` is set.",
        Severity.LOW,
      );
    }

    if (findings.length === 0) {
      return done({ state });
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "csp-evaluation",
      name: "Content-Security-Policy Weaknesses",
      description:
        "Evaluates the Content-Security-Policy header for weaknesses such as unsafe-inline, unsafe-eval, wildcard sources, and missing object-src/frame-ancestors directives",
      type: "passive",
      tags: [Tags.CSP, Tags.SECURITY_HEADERS],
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
