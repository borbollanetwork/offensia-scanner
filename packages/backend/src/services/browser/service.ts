import type { BrowserConfig } from "shared";

import { CdpConnection } from "./cdp";

/**
 * Headless-browser (CDP) service — NEUTRALIZED for the Caido sandbox runtime.
 *
 * Launching Chromium needs `child_process`, a temp profile (`fs`/`os`/`path`)
 * and a local CDP port (`net`) — none exist in the backend sandbox. `BrowserPage`
 * is kept intact (it only drives an already-open CDP connection), but
 * `BrowserService.open` throws when invoked. The browser-based checks already
 * guard on `config.motor.browser.enabled` and the engine isolates per-check
 * errors, so the plugin loads and scans run without the browser features.
 */

type RequestPaused = {
  requestId: string;
  request: { url: string };
  responseStatusCode?: number;
  responseHeaders?: Array<{ name: string; value: string }>;
};

export class BrowserPage {
  private readonly violations: string[] = [];

  constructor(
    private readonly id: string,
    private readonly connection: CdpConnection,
    private readonly debugBase: string,
    private readonly allowedOrigins: string[],
  ) {
    this.connection.on("Fetch.requestPaused", (params) => {
      void this.handleRequestPaused(params as RequestPaused);
    });
  }

  async initialize(): Promise<void> {
    await this.connection.send("Page.enable");
    await this.connection.send("Runtime.enable");
    await this.connection.send("Network.enable");
    await this.connection.send("Fetch.enable", {
      patterns: [
        { urlPattern: "*", requestStage: "Request" },
        { urlPattern: "*", requestStage: "Response" },
      ],
    });
  }

  private async handleRequestPaused(params: RequestPaused): Promise<void> {
    const redirect = params.responseHeaders?.find((header) => header.name.toLowerCase() === "location")?.value;
    const destination = redirect ? new URL(redirect, params.request.url).toString() : undefined;
    const blockedUrl = isOutsideScope(params.request.url, this.allowedOrigins)
      ? params.request.url
      : destination && isOutsideScope(destination, this.allowedOrigins)
        ? destination
        : undefined;
    if (blockedUrl) {
      if (!this.violations.includes(blockedUrl)) this.violations.push(blockedUrl);
      await this.connection.send("Fetch.failRequest", { requestId: params.requestId, errorReason: "Aborted" }).catch(() => undefined);
      return;
    }
    await this.connection.send("Fetch.continueRequest", { requestId: params.requestId }).catch(() => undefined);
  }

  scopeViolations(): string[] {
    return [...this.violations];
  }

  async evaluate<T>(expression: string): Promise<T> {
    const response = await this.connection.send<{ result?: { value?: T }; exceptionDetails?: { text?: string } }>("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text ?? "Browser evaluation failed");
    return response.result?.value as T;
  }

  async setCookie(name: string, value: string, url: string): Promise<void> {
    assertOrigin(url, this.allowedOrigins);
    await this.connection.send("Network.setCookie", { name, value, url });
  }

  async navigate(url: string): Promise<void> {
    assertOrigin(url, this.allowedOrigins);
    const loaded = this.connection.waitFor("Page.loadEventFired");
    const result = await this.connection.send<{ errorText?: string }>("Page.navigate", { url });
    if (result.errorText) throw new Error(`Browser navigation failed: ${result.errorText}`);
    await loaded;
  }

  async close(): Promise<void> {
    this.connection.close();
    await fetch(`${this.debugBase}/json/close/${this.id}`, { method: "PUT" });
  }
}

export class BrowserService {
  profileDirectory = "";
  closed = false;
  private readonly pages = new Set<BrowserPage>();

  constructor(private readonly config: BrowserConfig) {}

  async open(_url: string): Promise<BrowserPage> {
    void this.config;
    void this.pages;
    throw new Error("Headless browser automation is not available in the Caido sandbox runtime");
  }

  async close(): Promise<void> {
    this.closed = true;
    this.pages.clear();
  }
}

function isOutsideScope(url: string, allowedOrigins: string[]): boolean {
  if (url === "about:blank" || url.startsWith("data:") || url.startsWith("blob:")) return false;
  return !allowedOrigins.includes(new URL(url).origin);
}

function assertOrigin(url: string, allowedOrigins: string[]): void {
  if (isOutsideScope(url, allowedOrigins)) throw new Error(`Browser origin is outside scope: ${new URL(url).origin}`);
}
