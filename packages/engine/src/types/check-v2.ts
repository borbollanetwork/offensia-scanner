import type { CheckMetadata, CheckType } from "shared";
import type { RequestSpec } from "caido:utils";

import { type Severity } from "./finding";
import { type RuntimeContext, type ScanTarget } from "./runner";

export type Parameter = {
  name: string;
  value: string;
  source: "query" | "body" | "header";
  inject: (newValue: string) => RequestSpec;
};

export type CheckV2Context = RuntimeContext & {
  parameters: () => Parameter[];
  send: (spec: RequestSpec) => Promise<{ kind: "Ok"; value: { request: { getId: () => string }; response?: unknown } } | { kind: "Err"; error: string }>;
  finding: (finding: { name: string; description: string; severity: Severity; request: { getId: () => string } }) => void;
  limit: <T>(items: T[], limits: Record<string, number>) => T[];
};

export type CheckV2Spec = Omit<CheckMetadata, "id" | "name" | "description" | "type" | "tags" | "severities" | "aggressivity"> & {
  id: string;
  name: string;
  description: string;
  type: CheckType;
  tags: string[];
  severities: Severity[];
  aggressivity: { minRequests: number; maxRequests: number | "Infinity" };
  dedupeKey?: (target: ScanTarget) => string;
  when?: (target: ScanTarget) => boolean;
  execute: (ctx: CheckV2Context) => Promise<void>;
};
