import type { OobConfig } from "shared";

import { DnshookProvider } from "./dnshook";
import { GenericJsonProvider } from "./generic-json";
import { defaultOobFetch, type OobFetch, type OobProvider, type OobProviderOptions } from "./types";

const provisioning = new WeakMap<OobConfig, Promise<OobProvider>>();

async function provisionDnshookZone(fetch: OobFetch, apiKey?: string): Promise<string> {
  const headers: Record<string, string> = { Accept: "application/json", "Content-Type": "application/json" };
  if (apiKey) headers["Api-Key"] = apiKey;
  const response = await fetch("https://webhook.site/token", {
    method: "POST",
    headers,
    body: JSON.stringify({ default_status: 200, default_content: "", default_content_type: "text/plain", expiry: 604800, request_limit: 1000, actions: false }),
  });
  if (response.status < 200 || response.status >= 300) throw new Error(`Unable to provision DNSHook token: HTTP ${response.status}`);
  const body = await response.json() as { uuid?: unknown };
  if (typeof body.uuid !== "string" || !/^[a-f0-9-]{36}$/i.test(body.uuid)) throw new Error("DNSHook provisioning returned an invalid token");
  return `${body.uuid.toLowerCase()}.dnshook.site`;
}

export function createOobProvider(config: OobConfig, options: OobProviderOptions = {}): Promise<OobProvider> {
  if (config.provider === "generic-json") return Promise.resolve(new GenericJsonProvider(config, options));
  const existing = provisioning.get(config);
  if (existing) return existing;
  const pending = (async () => {
    const fetch = options.fetch ?? defaultOobFetch;
    const apiKey = options.apiKey;
    const zones = config.zones.length > 0 ? config.zones : [await provisionDnshookZone(fetch, apiKey)];
    return new DnshookProvider({ ...config, zones }, { ...options, fetch, apiKey });
  })();
  provisioning.set(config, pending);
  void pending.catch(() => provisioning.delete(config));
  return pending;
}

export type { OobEvent, OobProvider, OobProviderOptions } from "./types";
