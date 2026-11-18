export const CheckDefinitionErrorCode = {
  NO_STEPS_DEFINED: "NO_STEPS_DEFINED",
  NO_NEXT_STEP: "NO_NEXT_STEP",
  STEP_NOT_FOUND: "STEP_NOT_FOUND",
  INVALID_SEVERITY: "INVALID_SEVERITY",
} as const;

export type CheckDefinitionErrorCode =
  (typeof CheckDefinitionErrorCode)[keyof typeof CheckDefinitionErrorCode];

export class CheckDefinitionError extends Error {
  code: CheckDefinitionErrorCode;

  constructor(message: string, code: CheckDefinitionErrorCode) {
    super(message);
    this.name = "CheckDefinitionError";
    this.code = code;
  }
}
