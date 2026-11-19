import { describe, expect, it } from "vitest";
import type { Finding } from "shared";

import { validationStatusFor } from "./validation";

const finding = (severity: Finding["severity"]): Finding => ({
  name: "signal", description: "synthetic", severity,
  correlation: { requestID: "request", locations: [] },
});

describe("finding validation status", () => {
  it("does not promote severity to validation", () => {
    expect(validationStatusFor(finding("critical"))).toBe("suspected");
    expect(validationStatusFor(finding("info"))).toBe("informational");
  });

  it("preserves explicit check evidence status", () => {
    expect(validationStatusFor({ ...finding("high"), validationStatus: "inconclusive" })).toBe("inconclusive");
  });
});
