import type { Request, Response } from "caido:utils";

export function bodyMatchesAny(
  target: Request | Response | undefined,
  patterns: RegExp[],
): boolean {
  if (target === undefined) return false;

  const body = target.getBody()?.toText()?.trim();
  if (body === undefined) return false;

  return patterns.some((pattern) => pattern.test(body));
}

export function bodyContains(
  target: Request | Response | undefined,
  search: string,
): boolean {
  if (target === undefined) return false;

  const body = target.getBody()?.toText();
  if (body === undefined) return false;

  return body.includes(search);
}

export function getResponseBody(
  target: Response | undefined,
): string | undefined {
  return target?.getBody()?.toText();
}
