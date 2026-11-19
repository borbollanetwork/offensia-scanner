import { type SDK } from "caido:plugin";

import type {
  CheckMetadata,
  CoverageRecord,
  QueueTask,
  ScanSession,
  Severity,
  StoredFinding,
  UserConfig,
} from "shared";

export type BackendAPI = {
  getChecks: () => CheckMetadata[];
  getUserConfig: () => UserConfig;
  updateUserConfig: (config: Partial<UserConfig>) => UserConfig;
  getQueueTasks: () => QueueTask[];
  getQueueTask: (id: string) => QueueTask | undefined;
  clearQueueTasks: () => void;
  startActiveScan: (requestIDs: string[]) => Promise<string>;
  getScanSession: (id: string) => ScanSession | undefined;
  getScanSessions: () => ScanSession[];
  cancelScanSession: (id: string) => Promise<void>;
  pauseScanSession: (id: string) => void;
  resumeScanSession: (id: string) => void;
  deleteScanSession: (id: string) => void;
  getFindings: () => StoredFinding[];
  getCoverage: () => CoverageRecord[];
  clearFindings: () => void;
  getFindingInvestigation: (findingID: string) => Promise<FindingInvestigation>;
  startFindingInvestigation: (findingID: string, requestID: string, stage: string, consent: boolean) => Promise<string>;
  confirmFinding: (id: string, severity: Severity, evidence: string) => Promise<StoredFinding>;
  getHostRequests: (host: string) => Promise<string[]>;
};

export type InvestigationOccurrence = {
  requestID: string;
  path: string;
  method: string;
  triageEligible: boolean;
  proofEligible: boolean;
  dnsConfirmed: boolean;
};

export type FindingInvestigation = {
  findingID: string;
  kind: "jsf" | "spring4shell";
  name: string;
  host: string;
  occurrences: InvestigationOccurrence[];
};

export type BackendSDK = SDK<BackendAPI>;
