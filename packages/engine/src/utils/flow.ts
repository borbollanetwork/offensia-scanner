import { type Finding, type StepName, type StepResult } from "../types";

type ContinueParams<T> = {
  nextStep: StepName;
  state: T;
  findings?: Finding[];
};

export const continueWith = <T>(params: ContinueParams<T>): StepResult<T> => {
  return {
    kind: "Continue",
    nextStep: params.nextStep,
    state: params.state,
    findings: params.findings,
  };
};

type DoneParams<T> = {
  findings?: Finding[];
  state: T;
};

export const done = <T>(params: DoneParams<T>): StepResult<T> => {
  return {
    kind: "Done",
    findings: params?.findings,
    state: params?.state,
  };
};
