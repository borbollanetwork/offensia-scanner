export type Result<T, E = string> =
  | { kind: "Ok"; value: T }
  | { kind: "Err"; error: E };

export function ok<T>(value: T): Result<T, never> {
  return { kind: "Ok", value };
}

export function err<E>(error: E): Result<never, E> {
  return { kind: "Err", error };
}
