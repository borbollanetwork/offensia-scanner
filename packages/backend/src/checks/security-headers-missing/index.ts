import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type HeaderCheck = {
  header: string;
  severity: Severity;
  name: string;
  description: string;
  validate?: (value: string) => boolean;
};

const HEADER_CHECKS: HeaderCheck[] = [
  {
    header: "strict-transport-security",
    severity: Severity.MEDIUM,
    name: "Missing Strict-Transport-Security (HSTS)",
    description:
      "The response does not include the `Strict-Transport-Security` header. Without HSTS, the browser may allow insecure HTTP connections, making the application vulnerable to protocol downgrade and man-in-the-middle attacks.",
  },
  {
    header: "x-content-type-options",
    severity: Severity.LOW,
    name: "Missing or Incorrect X-Content-Type-Options",
    description:
      "The response does not include `X-Content-Type-Options: nosniff`. Without this header, browsers may MIME-sniff responses, potentially interpreting non-executable content as executable, leading to XSS or other attacks.",
    validate: (value) => value.toLowerCase().trim() === "nosniff",
  },
  {
    header: "referrer-policy",
    severity: Severity.INFO,
    name: "Missing Referrer-Policy",
    description:
      "The response does not include the `Referrer-Policy` header. Without a restrictive referrer policy, sensitive URL information (tokens, paths) may leak to third-party sites.",
  },
  {
    header: "permissions-policy",
    severity: Severity.INFO,
    name: "Missing Permissions-Policy",
    description:
      "The response does not include the `Permissions-Policy` header. This header restricts which browser features (camera, microphone, geolocation) can be used by the page and embedded iframes.",
  },
];

type State = Record<never, never>;

export default defineCheck<State>(({ step }) => {
  step("checkHeaders", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const contentType = response.getHeader("content-type")?.[0]?.toLowerCase();
    if (contentType !== undefined && !contentType.includes("text/html")) {
      return done({ state });
    }

    const findings: import("engine").Finding[] = [];

    for (const check of HEADER_CHECKS) {
      const values = response.getHeader(check.header);
      const value = values?.[0];

      if (value === undefined) {
        findings.push({
          name: check.name,
          description: check.description,
          severity: check.severity,
          correlation: {
            requestID: request.getId(),
            locations: [],
          },
        });
      } else if (check.validate && !check.validate(value)) {
        findings.push({
          name: check.name,
          description: check.description,
          severity: check.severity,
          correlation: {
            requestID: request.getId(),
            locations: [],
          },
        });
      }
    }

    const xFrameOptions = response.getHeader("x-frame-options")?.[0];
    const csp = response.getHeader("content-security-policy")?.[0];
    const hasFrameAncestors =
      csp !== undefined && csp.toLowerCase().includes("frame-ancestors");

    if (xFrameOptions === undefined && !hasFrameAncestors) {
      findings.push({
        name: "Missing X-Frame-Options",
        description:
          "The response does not include `X-Frame-Options` and no CSP `frame-ancestors` directive was found. The page may be embeddable in iframes, allowing clickjacking attacks.",
        severity: Severity.LOW,
        correlation: {
          requestID: request.getId(),
          locations: [],
        },
      });
    }

    const xssProtection = response.getHeader("x-xss-protection")?.[0];
    if (
      xssProtection === undefined ||
      xssProtection.trim() === "0"
    ) {
      findings.push({
        name: "Missing or Disabled X-XSS-Protection",
        description:
          "The response does not include the `X-XSS-Protection` header or it is set to `0`. While modern browsers have deprecated this header, its absence may indicate outdated security posture.",
        severity: Severity.INFO,
        correlation: {
          requestID: request.getId(),
          locations: [],
        },
      });
    }

    if (findings.length === 0) {
      return done({ state });
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "security-headers-missing",
      name: "Missing Security Headers",
      description:
        "Detects missing security headers such as HSTS, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, and Permissions-Policy",
      type: "passive",
      tags: [Tags.SECURITY_HEADERS],
      severities: [Severity.MEDIUM, Severity.LOW, Severity.INFO],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
  };
});
