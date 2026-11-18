import type { Finding, ValidationStatus } from "shared";

export function validationStatusFor(finding: Finding): ValidationStatus {
  return finding.validationStatus ?? (finding.severity === "info" ? "informational" : "suspected");
}
