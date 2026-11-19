import type { ScanAggressivity, ScanConfig } from "./scan";
import type { Severity } from "./severity";
import type { MotorConfig } from "./motor";

export type CheckOverride = {
  enabled: boolean;
};

export type PassiveConfig = {
  enabled: boolean;
  aggressivity: ScanAggressivity;
  scopeIDs: string[];
  concurrentTargets: number;
  concurrentRequests: number;
  severities: Severity[];
  overrides: Record<string, CheckOverride>;
};

export type UserConfig = {
  scanMode: "passive" | "light" | "medium" | "aggressive" | "try-harder" | "bug-bounty";
  activeOverrides: Record<string, CheckOverride>;
  passive: PassiveConfig;
  requestTimeout?: number;
  motor?: MotorConfig;
  defaults: Omit<
    ScanConfig,
    "scopeIDs" | "scanTimeout" | "checkTimeout" | "severities" | "maxRequests" | "maxDiscoveredTargets"
  >;
};
