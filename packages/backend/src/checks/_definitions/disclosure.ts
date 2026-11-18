import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

function createDisclosureCheck(id: string, name: string, description: string, kind: "backup" | "debug" | "error" | "source-map") {
  return defineCheck(({ step }) => {
    step("analyze", (state, context) => {
      const body = context.target.response?.getBody()?.toText() ?? "";
      const hasSecret = /\b(?:DB_PASSWORD|SECRET_KEY|API[-_]?KEY|CLIENT_SECRET|PASSWORD|TOKEN)\s*=/i.test(body);
      const hasInternals = /SQLException|WEB-INF|stack trace|SELECT\s+[\w*,\s]+FROM/i.test(body);
      const hasDebugSurface = /actuator|sourceMappingURL|\.env|backup|debug/i.test(body);
      const validationStatus = hasSecret || (kind === "error" && hasInternals)
        ? "validated"
        : hasDebugSurface ? "informational" : undefined;
      if (!validationStatus) return done({ state });
      return done({
        findings: [{
          name,
          description: `${description}\n\nSensitive content is never used as a credential by this check.`,
          severity: validationStatus === "validated" ? Severity.HIGH : Severity.INFO,
          validationStatus,
          correlation: { requestID: context.target.request.getId(), locations: [] },
        }],
        state,
      });
    });

    return {
      metadata: {
        id,
        name,
        description,
        type: "passive",
        tags: [Tags.INFORMATION_DISCLOSURE, Tags.DEBUG],
        severities: [Severity.INFO, Severity.HIGH],
        aggressivity: { minRequests: 0, maxRequests: 0 },
      },
      dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    };
  });
}

export const backupFiles = createDisclosureCheck("backup-files", "Sensitive backup/config exposure", "Backup or configuration content contains secrets or private data.", "backup");

export const debugPanelDiscovery = createDisclosureCheck("debug-panel-discovery", "Debug/management endpoint exposure", "A debug or management surface exists; sensitive content determines the impact.", "debug");

export const verboseErrorDisclosure = createDisclosureCheck("verbose-error-disclosure", "Verbose error and internals disclosure", "Errors reveal SQL, repository, filesystem or framework internals.", "error");

export const sourceMapDisclosure = createDisclosureCheck("source-map-disclosure", "Source map and client-side disclosure", "Source maps reveal client-side routes or secrets, not just public code.", "source-map");
