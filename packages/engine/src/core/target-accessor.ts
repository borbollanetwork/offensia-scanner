import type { ScanTarget } from "../types";

export type TargetAccessor = {
  hasParameters: () => boolean;
};

export function createTargetAccessor(target: ScanTarget): TargetAccessor {
  return {
    hasParameters: () => {
      const query = target.request.getQuery();
      const hasQueryParams = query !== undefined && query !== "";
      const hasBody = target.request.getBody() !== undefined;
      return hasQueryParams || hasBody;
    },
  };
}
