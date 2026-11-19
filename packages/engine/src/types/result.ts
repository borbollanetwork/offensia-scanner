export type Result<T, E = string> =
  | { kind: "Ok"; value: T }
  | { kind: "Err"; error: E };

export const Result = {
  isOk: <T, E>(r: Result<T, E>): r is { kind: "Ok"; value: T } =>
    r.kind === "Ok",
  isErr: <T, E>(r: Result<T, E>): r is { kind: "Err"; error: E } =>
    r.kind === "Err",
};
