import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

const SENSITIVE_FIELDS = [
  "password",
  "passwd",
  "pwd",
  "ssn",
  "social_security",
  "credit_card",
  "card_number",
  "cvv",
  "secret",
  "api_key",
  "apikey",
  "private_key",
  "token",
  "salt",
  "password_hash",
  "hash",
];

function isJson(contentType: string | undefined): boolean {
  if (contentType === undefined) return false;
  return contentType.toLowerCase().includes("json");
}

export default defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { response } = context.target;
    if (response === undefined) {
      return done({ state });
    }

    const contentType = response.getHeader("content-type")?.[0];
    if (!isJson(contentType)) {
      return done({ state });
    }

    const body = response.getBody()?.toText();
    if (body === undefined || body.length === 0) {
      return done({ state });
    }

    const found = new Set<string>();
    for (const field of SENSITIVE_FIELDS) {
      // match "field": <non-empty value>
      const pattern = new RegExp(
        `"${field}"\\s*:\\s*("(?!"\\s*[,}])[^"]+"|[^,}\\s"][^,}]*)`,
        "i",
      );
      if (pattern.test(body)) {
        found.add(field);
      }
    }

    if (found.size === 0) {
      return done({ state });
    }

    const findings = Array.from(found).map((field) => ({
      name: `Excessive Data Exposure: '${field}' field returned by API`,
      description: `The JSON API response exposes a sensitive field \`${field}\` with a populated value. APIs should not return secrets, credentials, or sensitive PII to clients.\n\n**Field detected:** \`${field}\`\n\nReview whether this field should be serialized in the API response at all; filter it server-side.`,
      severity: Severity.MEDIUM,
      correlation: {
        requestID: context.target.request.getId(),
        locations: [],
      },
    }));

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "excessive-data-exposure",
      name: "Excessive Data Exposure",
      description:
        "Detects sensitive fields (credentials, secrets, PII) returned in JSON API responses",
      type: "passive",
      tags: [
        Tags.PII,
        Tags.SENSITIVE_DATA,
        Tags.API,
        Tags.INFORMATION_DISCLOSURE,
      ],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    when: (target) => target.response !== undefined,
  };
});
