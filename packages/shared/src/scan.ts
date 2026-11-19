import type { Severity } from "./severity";
import type { MotorConfig } from "./motor";

export type CheckType = "passive" | "active";

export const ScanAggressivity = {
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
} as const;

export type ScanAggressivity =
  (typeof ScanAggressivity)[keyof typeof ScanAggressivity];

export type InterruptReason =
  | "Cancelled"
  | "RequestLimit"
  | "Timeout"
  | "ProjectChanged"
  | "RuntimeStopped";

export type ScanConfig = {
  profile?: UserConfigScanMode;
  aggressivity: ScanAggressivity;
  scopeIDs: string[];
  concurrentChecks: number;
  maxRequests?: number;
  maxDiscoveredTargets?: number;
  allowLoginSqlProbes?: boolean;
  concurrentRequests: number;
  concurrentTargets: number;
  requestsDelayMs: number;
  scanTimeout: number;
  checkTimeout: number;
  requestTimeout?: number;
  motor?: MotorConfig;
  severities: Severity[];
};

export type UserConfigScanMode = "passive" | "light" | "medium" | "aggressive" | "try-harder" | "bug-bounty";
