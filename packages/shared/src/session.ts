import type { Finding } from "./finding";
import type { InterruptReason, ScanConfig } from "./scan";

export type SessionStatus =
  | "running"
  | "paused"
  | "stopping"
  | "completed"
  | "cancelled"
  | "failed";

export type CheckProgress = {
  checkID: string;
  targetRequestID: string;
  status: "running" | "completed" | "failed";
  findings: number;
  stepName?: string;
  requestsSent?: number;
  errorMessage?: string;
};

export type ScanRequestLog = {
  id: number;
  at: number;
  checkID: string;
  method: string;
  host: string;
  path: string;
  status: "pending" | "completed" | "failed";
  responseCode?: number;
  responseBytes?: number;
  durationMs?: number;
  error?: string;
};

export type ScanSession = {
  id: string;
  title?: string;
  status: SessionStatus;
  config: ScanConfig;
  requestIDs: string[];
  discoveredTargets?: number;
  findings: Finding[];
  checksTotal: number;
  checksCompleted: number;
  progress: CheckProgress[];
  requestLogs: ScanRequestLog[];
  requestsTotal: number;
  startedAt: number;
  finishedAt?: number;
  interruptReason?: InterruptReason;
  error?: string;
};
