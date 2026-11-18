import { type SDK } from "caido:plugin";

import type {
  CheckMetadata,
  CoverageRecord,
  QueueTask,
  ScanSession,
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
};

export type BackendSDK = SDK<BackendAPI>;
