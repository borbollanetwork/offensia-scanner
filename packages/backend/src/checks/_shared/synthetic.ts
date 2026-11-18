import type { RuntimeContext } from "engine";

export function isSyntheticTarget(context: RuntimeContext): boolean {
  const id = context.target.request.getId();
  return context.config.motor?.identities.syntheticObjectRequestIDs.includes(id) ?? false;
}
