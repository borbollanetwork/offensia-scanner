import { describe, expect, it } from "vitest";

import { FAMILY_IDS, INJECTION_FAMILIES } from "./families/injection";
import { generateVariants } from "./generate";

const CONTEXT = {
  seed: "seed-a",
  methods: ["GET", "POST"],
  contentTypes: ["application/json", "application/x-www-form-urlencoded"],
  channels: ["http", "websocket", "async"],
  identities: ["account-a", "account-b"],
};

describe("Payload Forge", () => {
  it("generates at least 1,000 unique variants with complete experiment metadata", () => {
    const variants = INJECTION_FAMILIES.flatMap((family) => generateVariants(family, CONTEXT, 250));
    const ids = new Set(variants.map((variant) => variant.id));
    expect(variants.length).toBeGreaterThanOrEqual(1000);
    expect(ids.size).toBe(variants.length);
    for (const variant of variants) {
      expect(variant.oracle).not.toBe("");
      expect(variant.negativeControl).not.toBe("");
      expect(variant.maxRequests).toBeGreaterThan(0);
      expect(variant.risk).toMatch(/low|medium|high/);
    }
  });

  it("is reproducible by seed and changes ordering with a different seed", () => {
    const family = INJECTION_FAMILIES[0]!;
    const first = generateVariants(family, CONTEXT, 20);
    const second = generateVariants(family, CONTEXT, 20);
    expect(second).toEqual(first);
    const changed = generateVariants(family, { ...CONTEXT, seed: "seed-b" }, 20);
    expect(changed.map((variant) => variant.id)).not.toEqual(first.map((variant) => variant.id));
  });

  it("respects the cap and exposes stable family IDs", () => {
    const family = INJECTION_FAMILIES[0]!;
    expect(generateVariants(family, CONTEXT, 3)).toHaveLength(3);
    expect(FAMILY_IDS).toContain(family.id);
    expect(generateVariants(family, CONTEXT, 0)).toEqual([]);
  });
});
