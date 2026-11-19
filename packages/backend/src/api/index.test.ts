import { describe, expect, it } from "vitest";

import { scanBudgetForProfile } from "./index";

describe("scan profile budgets", () => {
  it("uses bounded traffic without a request-count input", () => {
    expect(scanBudgetForProfile("light")).toEqual({ maxRequests: 600, maxDiscoveredTargets: 5 });
    expect(scanBudgetForProfile("bug-bounty")).toEqual({ maxRequests: 10000, maxDiscoveredTargets: 100 });
  });
});
