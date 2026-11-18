import type { OobConfig } from "shared";

import { defaultOobFetch, parseEvents, retryAfterMs, uniqueHost, type OobEvent, type OobFetch, type OobProvider, type OobProviderOptions } from "./types";

export class GenericJsonProvider implements OobProvider {
  readonly zone: string;
  private readonly config: OobConfig;
  private readonly fetch: OobFetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly createNonce: () => string;

  constructor(config: OobConfig, options: OobProviderOptions = {}) {
    const sample = new URL(config.callbackApiUrl.replaceAll("{zone}", "example.org"));
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(sample.hostname);
    if (sample.protocol !== "https:" && !(sample.protocol === "http:" && local)) {
      throw new Error("The callback API must use HTTPS or HTTP on localhost");
    }
    this.config = config;
    this.zone = config.zones[0] ?? "";
    this.fetch = options.fetch ?? defaultOobFetch;
    this.sleep = options.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    this.createNonce = options.createNonce ?? (() => Math.random().toString(16).slice(2, 8));
  }

  createUniqueHost(prefix: string, testID: string): string {
    return uniqueHost(prefix, testID, this.config.zones[0] ?? "", this.createNonce());
  }

  async healthCheck(zone: string): Promise<boolean> {
    const host = uniqueHost("hc", "control", zone, this.createNonce());
    const events = await this.eventsSince(zone, Date.now());
    return events.some((event) => event.hostname === host);
  }

  async eventsSince(zone: string, timestamp: number): Promise<OobEvent[]> {
    const response = await this.fetch(this.config.callbackApiUrl.replaceAll("{zone}", encodeURIComponent(zone)), {
      headers: { Accept: "application/json" },
    });
    if (response.status === 429) {
      await this.sleep(retryAfterMs(response.headers.get("Retry-After")));
      return [];
    }
    if (response.status !== 200) return [];
    return parseEvents(await response.json(), timestamp);
  }
}
