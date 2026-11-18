import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

type SecretPattern = {
  name: string;
  regex: RegExp;
  severity: (typeof Severity)[keyof typeof Severity];
};

function literalCodeBlock(value: string): string {
  const longestRun = Math.max(2, ...[...value.matchAll(/`+/g)].map((match) => match[0].length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence}\n${value}\n${fence}`;
}

const SECRET_PATTERNS: SecretPattern[] = [
  { name: "AWS Access Key", regex: /AKIA[0-9A-Z]{16}/, severity: Severity.HIGH },
  {
    name: "AWS Secret Key",
    regex: /aws_secret_access_key\s*[=:]\s*['"]?[A-Za-z0-9/+]{40}/i,
    severity: Severity.HIGH,
  },
  {
    name: "Google API Key",
    regex: /AIza[0-9A-Za-z_\-]{35}/,
    severity: Severity.HIGH,
  },
  {
    name: "GCP Service Account",
    regex: /"type"\s*:\s*"service_account"/,
    severity: Severity.HIGH,
  },
  {
    name: "GitHub Token",
    regex: /\bgh[pousr]_[0-9A-Za-z]{36,}/,
    severity: Severity.HIGH,
  },
  {
    name: "GitLab Personal Access Token",
    regex: /glpat-[0-9A-Za-z_\-]{20}/,
    severity: Severity.HIGH,
  },
  {
    name: "Slack Token",
    regex: /xox[baprs]-[0-9A-Za-z\-]{10,}/,
    severity: Severity.HIGH,
  },
  {
    name: "Stripe Live Key",
    regex: /(?:sk|rk)_live_[0-9A-Za-z]{24,}/,
    severity: Severity.CRITICAL,
  },
  {
    name: "Private Key",
    regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/,
    severity: Severity.CRITICAL,
  },
  {
    name: "JSON Web Token (JWT)",
    regex: /eyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/,
    severity: Severity.MEDIUM,
  },
  {
    name: "Generic API Key / Secret Assignment",
    regex:
      /(?:api[_-]?key|secret|passwd|password|token)['"]?\s*[:=]\s*['"][0-9A-Za-z_\-]{16,}['"]/i,
    severity: Severity.MEDIUM,
  },
  {
    name: "Firebase Database URL",
    regex: /[a-z0-9.-]+\.firebaseio\.com/,
    severity: Severity.LOW,
  },
  {
    name: "Basic Auth Credentials in URL",
    regex: /https?:\/\/[^/\s:@]+:[^/\s:@]+@/,
    severity: Severity.HIGH,
  },
];

export default defineCheck<State>(({ step }) => {
  step("scanBody", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const body = response.getBody()?.toText();
    if (body === undefined || body.length === 0) {
      return done({ state });
    }

    const findings: import("engine").Finding[] = [];
    const seenTypes = new Set<string>();

    for (const pattern of SECRET_PATTERNS) {
      if (seenTypes.has(pattern.name)) {
        continue;
      }

      const match = pattern.regex.exec(body);
      if (match !== null) {
        seenTypes.add(pattern.name);
        findings.push({
          name: `Secret Disclosure: ${pattern.name}`,
          description: `A potential **${pattern.name}** was detected in the response body. Secrets exposed in responses can be harvested by anyone able to observe the traffic and may grant unauthorized access to systems or data.\n\n**Type:** ${pattern.name}\n**Match:**\n${literalCodeBlock(match[0])}\n\nReview the correlated response in Caido and rotate the credential if it is valid.`,
          severity: pattern.severity,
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
      id: "secrets-disclosure",
      name: "Secret / API Key Disclosure",
      description:
        "Detects secrets, API keys, tokens, and private keys leaked in HTTP response bodies",
      type: "passive",
      tags: [Tags.SECRET, Tags.SENSITIVE_DATA, Tags.INFORMATION_DISCLOSURE],
      severities: [
        Severity.CRITICAL,
        Severity.HIGH,
        Severity.MEDIUM,
        Severity.LOW,
      ],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
  };
});
