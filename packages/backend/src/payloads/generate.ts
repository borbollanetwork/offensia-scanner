import type { PayloadVariant } from "shared";

import { utf8ToBase64 } from "../utils/bytes";

import type { PayloadContext, PayloadFamily } from "./family";

const ENCODINGS = ["raw", "url", "double-url", "base64"] as const;

function hash(value: string): string {
  let result = 2166136261;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 16777619);
  }
  return (result >>> 0).toString(16).padStart(8, "0");
}

function encode(value: string, encoding: typeof ENCODINGS[number]): string {
  if (encoding === "url") return encodeURIComponent(value);
  if (encoding === "double-url") return encodeURIComponent(encodeURIComponent(value));
  if (encoding === "base64") return utf8ToBase64(value);
  return value;
}

export function generateVariants(family: PayloadFamily, context: PayloadContext, cap: number): PayloadVariant[] {
  if (cap <= 0) return [];
  const variants: PayloadVariant[] = [];
  const methods = context.methods ?? ["GET"];
  const contentTypes = context.contentTypes ?? ["application/json"];
  const channels = context.channels ?? ["http"];
  const identities = context.identities ?? ["default"];
  for (const baseValue of family.baseValues) {
    for (const encoding of ENCODINGS) {
      const value = encode(baseValue, encoding);
      for (const method of methods) {
        for (const contentType of contentTypes) {
          for (const channel of channels) {
            for (const identity of identities) {
              const identityKey = `${family.id}|${baseValue}|${encoding}|${method}|${contentType}|${channel}|${identity}`;
              variants.push({
                id: hash(identityKey),
                family: family.id,
                value,
                encoding,
                method,
                contentType,
                channel,
                identity,
                risk: family.risk,
                oracle: family.oracle,
                negativeControl: family.negativeControl,
                maxRequests: family.maxRequests,
              });
            }
          }
        }
      }
    }
  }
  variants.sort((left, right) => hash(`${context.seed}|${left.id}`).localeCompare(hash(`${context.seed}|${right.id}`)));
  return variants.slice(0, cap);
}
