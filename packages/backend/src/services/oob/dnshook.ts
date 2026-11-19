import type { OobConfig } from "shared";

import { defaultOobFetch, parseEvents, retryAfterMs, uniqueHost, type OobEvent, type OobFetch, type OobProvider, type OobProviderOptions } from "./types";

export class DnshookProvider implements OobProvider {
  readonly zone: string;
  private readonly config: OobConfig;
  private readonly apiKey?: string;
  private readonly fetch: OobFetch;
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly createNonce: () => string;

  constructor(config: OobConfig, options: OobProviderOptions = {}) {
    this.config = config;
    this.zone = config.zones[0] ?? "";
    Object.defineProperty(this, "apiKey", { value: options.apiKey, enumerable: false });
    this.fetch = options.fetch ?? defaultOobFetch;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    this.createNonce = options.createNonce ?? (() => Math.random().toString(16).slice(2, 8));
  }

  createUniqueHost(prefix: string, testID: string): string {
    return uniqueHost(prefix, testID, this.config.zones[0] ?? "", this.createNonce());
  }

  async healthCheck(zone: string): Promise<boolean> {
    const host = uniqueHost("hc", "control", zone, this.createNonce());
    const since = this.now();
    const response = await this.fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`, {
      headers: { Accept: "application/dns-json" },
    });
    if (response.status !== 200) return false;
    const events = await this.eventsSince(zone, since);
    return events.some((event) => event.hostname === host);
  }

  async eventsSince(zone: string, timestamp: number): Promise<OobEvent[]> {
    const token = zone.toLowerCase().replace(/\.dnshook\.site$/, "");
    if (!/^[a-f0-9-]{36}$/.test(token)) throw new Error("Invalid DNSHook zone");
    const headers: Record<string, string> = { Accept: "application/json" };
    if (this.apiKey) headers["Api-Key"] = this.apiKey;
    const response = await this.fetch(`https://webhook.site/token/${token}/requests?sorting=newest&per_page=${this.config.maxEvents}`, { headers });
    if (response.status === 429) {
      const delay = retryAfterMs(response.headers.get("Retry-After"));
      await this.sleep(delay);
      return [];
    }
    if (response.status !== 200) return [];
    return parseEvents(await response.json(), timestamp);
  }
}
