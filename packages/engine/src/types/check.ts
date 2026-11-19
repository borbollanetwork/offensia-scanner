import type { CheckAggressivity, CheckMetadata, CheckType } from "shared";

import { type Finding } from "./finding";
import { type RuntimeContext, type ScanTarget } from "./runner";
import { type JSONSerializable } from "./utils";

export type { CheckAggressivity, CheckMetadata, CheckType };

type CheckBase = {
  metadata: CheckMetadata;
  runOnDiscoveredTarget?: boolean;
  dedupeKey?: (target: ScanTarget) => string;
  when?: (target: ScanTarget) => boolean;
};

export type CheckSpec<T> = CheckBase & {
  initState?: () => T;
  output?: ({
    state,
    context,
  }: {
    state: T;
    context: RuntimeContext;
  }) => CheckOutput;
};

export type Check = CheckBase & {
  create: (context: RuntimeContext) => CheckTask;
};

export type CheckBuilder<T> = {
  step: (name: StepName, action: StepAction<T>) => void;
};

export type StepName = string;

export type StepResult<T> =
  | { kind: "Done"; findings?: Finding[]; state?: T }
  | { kind: "Continue"; nextStep: StepName; state: T; findings?: Finding[] };

export type StepAction<T> = (
  state: T,
  context: RuntimeContext,
) => Promise<StepResult<T>> | StepResult<T>;

export type Step<T> = {
  name: StepName;
  action: StepAction<T>;
};

export type StepTickResult = {
  status: "done" | "continue";
  findings?: Finding[];
};

export type CheckTask = {
  metadata: CheckMetadata;
  tick: () => Promise<StepTickResult>;
  getFindings: () => Finding[];
  getOutput: () => CheckOutput;
  getTarget: () => ScanTarget;
  getCurrentStepName: () => string | undefined;
  getCurrentState: () => JSONSerializable;
};

export type RunState<T> = {
  state: T;
  nextStep: StepName | undefined;
  findings: Finding[];
};

export type CheckOutput = JSONSerializable | undefined;
