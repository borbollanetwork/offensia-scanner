import { type SDK } from "caido:plugin";
import { type Request, type Response } from "caido:utils";
import {
  type InterruptReason,
  ScanAggressivity,
  type ScanConfig,
  type ScanRequestLog,
} from "shared";

import { type Check, type CheckOutput } from "./check";
import { type Finding } from "./finding";
import { type JSONSerializable } from "./utils";

export { ScanAggressivity, type InterruptReason, type ScanConfig };

export type ScanRegistry = {
  register: (check: Check) => void;
  create: (sdk: SDK, config: ScanConfig) => ScanRunnable;
};

export type ScanRunnable = {
  run: (requestIDs: string[]) => Promise<ScanResult>;
  estimate: (requestIDs: string[]) => Promise<ScanEstimateResult>;
  cancel: (reason: InterruptReason) => Promise<void>;
  pause: () => void;
  resume: () => void;
  externalDedupeKeys: (dedupeKeys: Map<string, Set<string>>) => void;
  getExecutionHistory: () => ExecutionHistory;
  on: <T extends keyof ScanEvents>(
    event: T,
    callback: (data: ScanEvents[T]) => void,
  ) => void;
  emit: (event: keyof ScanEvents, data: ScanEvents[keyof ScanEvents]) => void;
};

export type ScanResult =
  | { kind: "Finished"; findings: Finding[] }
  | { kind: "Interrupted"; reason: InterruptReason; findings: Finding[] }
  | { kind: "Error"; error: string };

export type ScanEstimateResult =
  | { kind: "Ok"; checksTotal: number }
  | { kind: "Error"; error: string };

export type ScanEvents = {
  "scan:request-log": ScanRequestLog;
  "scan:target-discovered": { requestID: string; checksTotal: number };
  "scan:started": unknown;
  "scan:finished": unknown;
  "scan:interrupted": { reason: InterruptReason };
  "scan:finding": {
    targetRequestID: string;
    checkID: string;
    finding: Finding;
  };
  "scan:check-started": { checkID: string; targetRequestID: string };
  "scan:check-progress": {
    checkID: string;
    targetRequestID: string;
    stepName: string;
    requestsSent: number;
  };
  "scan:check-skipped": { checkID: string; targetRequestID: string };
  "scan:check-finished": { checkID: string; targetRequestID: string };
  "scan:check-failed": {
    checkID: string;
    targetRequestID: string;
    errorCode: string;
    errorMessage: string;
  };
  "scan:request-pending": {
    pendingRequestID: string;
    targetRequestID: string;
    checkID: string;
  };
  "scan:request-completed": {
    pendingRequestID: string;
    requestID: string;
    responseID: string;
    checkID: string;
    targetRequestID: string;
  };
  "scan:request-failed": {
    pendingRequestID: string;
    targetRequestID: string;
    checkID: string;
    error: string;
  };
};

export type ScanTarget = {
  request: Request;
  response?: Response;
};

export type RuntimeContext = {
  target: ScanTarget;
  sdk: SDK;
  runtime: {
    discovery: {
      enqueue: (requestID: string) => void;
    };
    html: {
      parse: (requestID: string) => Promise<unknown>;
    };
    dependencies: {
      get: (key: string) => JSONSerializable | undefined;
    };
  };
  config: ScanConfig;
};

export type StepExecutionRecord = {
  stepName: string;
  stateBefore: JSONSerializable;
  stateAfter: JSONSerializable;
  findings: Finding[];
} & ({ result: "done" } | { result: "continue"; nextStep: string });

export type CheckExecutionRecord = {
  checkId: string;
  targetRequestId: string;
  steps: StepExecutionRecord[];
} & (
  | { status: "completed"; finalOutput: CheckOutput }
  | { status: "failed"; error: { code: string; message: string } }
);

export type ExecutionHistory = CheckExecutionRecord[];
