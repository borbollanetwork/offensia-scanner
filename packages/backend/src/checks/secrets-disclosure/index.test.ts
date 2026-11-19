import { describe, expect, it } from "vitest";
import type { RuntimeContext } from "engine";

import check from "./index";

describe("secrets disclosure", () => {
  it("links a finding to the request and shows the complete match", async () => {
    const secret = "AKIAABCDEFGHIJKLMNOP";
    const context = {
      target: {
        request: { getId: () => "saved-request" },
        response: { getBody: () => ({ toText: () => secret }) },
      },
    } as unknown as RuntimeContext;
    const task = check.create(context);
    await task.tick();
    const finding = task.getFindings()[0];
    expect(finding?.correlation.requestID).toBe("saved-request");
    expect(finding?.description).toContain(secret);
    expect(finding?.description).not.toContain("[REDACTED:");
  });
});
