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
};
