import { randomHex } from "../../utils/crypto-lite";
import type { OobConfig } from "shared";

export type OobEvent = {
  type: "dns";
  hostname: string;
  createdAt: number;
};

export type OobProvider = {
  readonly zone: string;
  healthCheck(zone: string): Promise<boolean>;
  createUniqueHost(prefix: string, testID: string): string;
  eventsSince(zone: string, timestamp: number): Promise<OobEvent[]>;
};

export type OobResponse = {
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
};

export type OobRequestInit = {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
};

export type OobFetch = (url: string, init?: OobRequestInit) => Promise<OobResponse>;

export const defaultOobFetch: OobFetch = async (url, init) => globalThis.fetch(url, init);

export type OobProviderFactory = (config: OobConfig, options?: OobProviderOptions) => OobProvider | Promise<OobProvider>;

export type OobProviderOptions = {
  apiKey?: string;
  fetch?: OobFetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  createNonce?: () => string;
};

export async function pollEventsSince(
  provider: OobProvider,
  config: Pick<OobConfig, "pollTimeoutMs">,
  zone: string,
  timestamp: number,
  match: (event: OobEvent) => boolean = () => true,
): Promise<OobEvent[]> {
  const deadline = Date.now() + Math.max(0, config.pollTimeoutMs);
  while (true) {
    const remaining = Math.max(0, deadline - Date.now());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const events = await Promise.race([
      provider.eventsSince(zone, timestamp),
      new Promise<OobEvent[]>((resolve) => {
        timer = setTimeout(() => resolve([]), remaining);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    const matching = events.filter(match);
    if (matching.length > 0 || Date.now() >= deadline) return matching;
    const delay = Math.min(1000, deadline - Date.now());
    if (delay <= 0) return [];
    await new Promise<void>((resolve) => setTimeout(resolve, delay));
  }
}

export function uniqueHost(prefix: string, testID: string, zone: string, nonce = randomHex(6)): string {
  const label = `${prefix.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")}-${nonce}`;
  return `${label}-${testID.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-")}.${zone}`.replace(/\.+/g, ".");
}

export function eventTime(value: string): number {
  const iso = value.replace(" ", "T");
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/i.test(iso) ? iso : `${iso}Z`);
}

export function parseEvents(value: unknown, since: number): OobEvent[] {
  if (typeof value !== "object" || value === null) return [];
  const object = value as { data?: unknown; events?: unknown };
  const list = Array.isArray(object.data) ? object.data : Array.isArray(object.events) ? object.events : [];
  const events: OobEvent[] = [];
  for (const item of list) {
    if (typeof item !== "object" || item === null) continue;
    const event = item as { type?: unknown; hostname?: unknown; created_at?: unknown };
    if (event.type !== "dns" || typeof event.hostname !== "string" || typeof event.created_at !== "string") continue;
    const createdAt = eventTime(event.created_at);
    if (!Number.isFinite(createdAt)) continue;
    events.push({ type: "dns", hostname: event.hostname.toLowerCase().replace(/\.$/, ""), createdAt });
  }
  return events.filter((event) => event.createdAt >= since - 5000);
}

export function retryAfterMs(value: string | null): number {
  if (!value) return 60000;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(1000, Math.min(seconds * 1000, 60000));
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(1000, Math.min(date - Date.now(), 60000)) : 60000;
}
