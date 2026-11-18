import { Severity } from "engine";

import { createDifferentialCheck } from "../_shared/differential";
import { createHeaderDifferentialCheck } from "../_shared/header-check";
import { Tags } from "../tags";

export const openRedirectAdvanced = createDifferentialCheck({
  id: "open-redirect-advanced",
  name: "Open Redirect",
  description: "Validates an external redirect destination without following it",
  tags: [Tags.OPEN_REDIRECT, Tags.REDIRECT],
  severities: [Severity.MEDIUM, Severity.HIGH],
  payloads: ["//§MARK", "https://§MARK"],
  evaluate: (input) => {
    const location = input.getHeader("Location")?.[0] ?? "";
    if (!/^(?:https?:)?\/\/[^/]/i.test(location) || !location.includes(input.marker)) return undefined;
    return {
      name: `Open redirect in parameter '${input.param.name}'`,
      description: `The response redirects to an external destination: ${location}. The check does not follow the redirect.`,
      severity: Severity.MEDIUM,
      validationStatus: "validated",
      correlation: { requestID: input.requestID, locations: [] },
    };
  },
});

export const hostHeaderAdvanced = createHeaderDifferentialCheck({
  id: "host-header-advanced",
  name: "Host Header Attacks",
  description: "Requires a generated link, reset or routing effect rather than reflection alone",
  tags: [Tags.HOST_HEADER],
  severities: [Severity.MEDIUM, Severity.HIGH],
  headers: { "X-Forwarded-Host": "§MARK" },
  evaluate: (input) => (input.probeBody.includes("reset-link") && !input.cleanBody.includes("reset-link")) || (input.probeBody.includes("routing-changed") && !input.cleanBody.includes("routing-changed"))
    ? {
        name: "Host header reset/routing poisoning",
        description: "The generated reset link or routing behavior changed after the forwarded Host header probe.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: input.requestID, locations: [] },
      }
    : undefined,
});
