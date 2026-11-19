import type { Severity } from "./severity";

export type ValidationStatus = "informational" | "suspected" | "validated" | "exploitable" | "false-positive" | "inconclusive";

export type Finding = {
  name: string;
  description: string;
  severity: Severity;
  validationStatus?: ValidationStatus;
  correlation: {
    requestID: string;
    locations: {
      start: number;
      end: number;
      hint?: string;
    }[];
  };
};

export type FindingOccurrence = {
  requestID: string;
  path?: string;
  detectedAt: number;
};

export type AffectedCookie = {
  name: string;
  issue: string;
  requestID: string;
};

export type StoredFinding = {
  id: string;
  name: string;
  description: string;
  severity: Severity;
  validationStatus: ValidationStatus;
  checkID: string;
  sessionID: string;
  requestID: string;
  host?: string;
  path?: string;
  detectedAt: number;
  // Phase 2 (v2.0.x findings model port): grouping + classification + native
  // publication state. All optional so existing producers keep working.
  historyRequestID?: string;
  occurrences?: FindingOccurrence[];
  affectedCookies?: AffectedCookie[];
  groupKey?: string;
  suggestedSeverity?: Severity;
  confirmationMethod?: "automatic" | "manual";
  confirmedAt?: number;
  nativeFindingID?: string;
  publicationError?: string;
};
