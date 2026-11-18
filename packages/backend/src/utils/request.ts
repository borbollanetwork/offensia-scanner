import type { Request } from "caido:utils";
import type { BasicRequest } from "shared";

export function toBasicRequest(request: Request): BasicRequest {
  return {
    id: request.getId(),
    host: request.getHost(),
    port: request.getPort(),
    path: request.getPath(),
    method: request.getMethod(),
  };
}
