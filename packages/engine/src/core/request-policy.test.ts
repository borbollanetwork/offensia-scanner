import { describe, expect, it, vi } from "vitest";

import { RequestPolicy } from "./request-policy";

describe("RequestPolicy", () => {
  it("enforces the request cap and per-host delay", async () => {
    const sleep = vi.fn(async () => undefined);
    const policy = new RequestPolicy({ maxRequests: 1, delayMs: 25, sleep });
    await policy.beforeRequest("check-a");
    expect(sleep).toHaveBeenCalledWith(25);
    await expect(policy.beforeRequest("check-a")).rejects.toThrow(/request limit/i);
    expect(policy.stopReason()).toMatch(/request limit/i);
  });

  it("backs off after rate limiting and resets errors on success", async () => {
    const sleep = vi.fn(async () => undefined);
    const policy = new RequestPolicy({ sleep });
    await policy.afterResponse("rate-limit", 250);
    expect(sleep).toHaveBeenCalledWith(250);
    await policy.afterResponse("server-error");
    await policy.afterResponse("success");
    expect(policy.stopReason()).toBeUndefined();
  });

  it("opens the circuit after consecutive server errors", async () => {
    const policy = new RequestPolicy({ maxConsecutiveServerErrors: 3 });
    await policy.afterResponse("server-error");
    await policy.afterResponse("server-error");
    await expect(policy.beforeRequest("check-a")).resolves.toBeUndefined();
    await policy.afterResponse("server-error");
    await expect(policy.beforeRequest("check-a")).rejects.toThrow(/server errors/i);
    expect(policy.stopReason()).toMatch(/server errors/i);
  });
});
