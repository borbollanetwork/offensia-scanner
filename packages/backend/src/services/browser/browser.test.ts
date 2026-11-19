import { describe, expect, it } from "vitest";

import { BrowserService } from "./service";

// Launching a headless browser requires Node `child_process`/`fs`/`os`/`net`,
// none of which exist in the Caido QuickJS backend runtime. BrowserService is
// neutralized: `open` throws only when invoked, so the plugin loads and the
// browser-based checks (which guard on `config.motor.browser.enabled` and are
// isolated per-check by the engine) degrade to a skip.

describe("BrowserService (neutralized in Caido sandbox)", () => {
  it("throws a sandbox error instead of launching a browser", async () => {
    const service = new BrowserService({
      enabled: true,
      executablePath: "chromium",
      maxPages: 1,
      allowedOrigins: ["http://127.0.0.1:1"],
    });
    await expect(service.open("http://127.0.0.1:1/")).rejects.toThrow(/sandbox/i);
    await service.close();
    expect(service.closed).toBe(true);
  });
});
