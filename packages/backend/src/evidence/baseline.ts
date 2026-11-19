import type { RuntimeContext } from "engine";
import type { RequestSpec } from "caido:utils";

export type Baseline = {
  requestID: string;
  status?: number;
  body: string;
  bodyNormalized: string;
  durationMs: number;
};

export function normalizeBody(body: string, dynamicPatterns: RegExp[] = []): string {
  let normalized = body;
  normalized = normalized.replace(/\b\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})\b/gi, "<dynamic>");
  normalized = normalized.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "<dynamic>");
  normalized = normalized.replace(/("request(?:_)?id"\s*:\s*")[^"]+(")/gi, "$1<dynamic>$2");
  normalized = normalized.replace(/\b(createdAt|updatedAt|timestamp)=<dynamic>/gi, "$1=<dynamic>");
  normalized = normalized.replace(/\b(createdAt|updatedAt|timestamp)=\d{4}-\d{2}-\d{2}T[^ ]+/gi, "$1=<dynamic>");
  for (const pattern of dynamicPatterns) normalized = normalized.replace(pattern, "<dynamic>");
  return normalized;
}

export async function captureBaseline(context: RuntimeContext, spec: RequestSpec): Promise<Baseline> {
  const startedAt = Date.now();
  const { request, response } = await context.sdk.requests.send(spec);
  const body = response?.getBody()?.toText() ?? "";
  return {
    requestID: request.getId(),
    status: response?.getCode(),
    body,
    bodyNormalized: normalizeBody(body),
    durationMs: Date.now() - startedAt,
  };
}
