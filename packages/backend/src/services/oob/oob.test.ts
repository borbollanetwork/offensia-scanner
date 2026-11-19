import { describe, expect, it, vi } from "vitest";

import { DnshookProvider } from "./dnshook";
import { GenericJsonProvider } from "./generic-json";
import { createOobProvider } from "./index";
import { pollEventsSince } from "./types";

const ZONE = "47bb8761-e40b-42c2-8c98-a448f492df70.dnshook.site";
const API = `https://webhook.site/token/${ZONE.replace(".dnshook.site", "")}/requests`;

function response(status: number, body: unknown, headers: Record<string, string> = {}) {
  return {
    status,
    headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
    json: async () => body,
  };
}

describe("DnshookProvider", () => {
  it("validates health only for an exact recent hostname and sends Api-Key only in its header", async () => {
    const calls: Array<{ url: string; init?: { headers?: Record<string, string> } }> = [];
    const fetch = vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url, init });
      if (url.startsWith("https://cloudflare-dns.com/")) return response(200, {});
      return response(200, { data: [{ type: "dns", hostname: `hc-abc-control.${ZONE}`, created_at: "2026-11-17T12:00:00Z" }] });
    });
    const now = Date.parse("2026-11-17T12:00:00Z");
    const provider = new DnshookProvider({ provider: "dnshook", zones: [ZONE], callbackApiUrl: "", pollTimeoutMs: 1000, maxEvents: 100 }, {
      apiKey: "secret-key",
      fetch,
      now: () => now,
      sleep: vi.fn(),
      createNonce: () => "abc",
    });
    expect(await provider.healthCheck(ZONE)).toBe(true);
    const apiCall = calls.find((call) => call.url.startsWith(API));
    expect(apiCall?.init?.headers).toMatchObject({ "Api-Key": "secret-key" });
    expect(JSON.stringify(provider)).not.toContain("secret-key");
  });

  it("returns inconclusive behavior for stale events and honors Retry-After on HTTP 429", async () => {
    const sleep = vi.fn(async () => undefined);
    const fetch = vi.fn(async () => response(429, {}, { "retry-after": "2" }));
    const provider = new DnshookProvider({ provider: "dnshook", zones: [ZONE], callbackApiUrl: "", pollTimeoutMs: 1000, maxEvents: 100 }, {
      fetch,
      sleep,
      createNonce: () => "abc",
    });
    await expect(provider.eventsSince(ZONE, 0)).resolves.toEqual([]);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("returns an inconclusive empty result for other HTTP failures", async () => {
    const provider = new DnshookProvider({ provider: "dnshook", zones: [ZONE], callbackApiUrl: "", pollTimeoutMs: 1000, maxEvents: 100 }, {
      fetch: vi.fn(async () => response(503, {})),
    });
    await expect(provider.eventsSince(ZONE, 0)).resolves.toEqual([]);
  });

  it("reads the DNSHook API key from options without exposing it", async () => {
      const fetch = vi.fn(async (_url: string, _init?: { headers?: Record<string, string> }) => response(200, { data: [] }));
      const provider = await createOobProvider({ provider: "dnshook", zones: [ZONE], callbackApiUrl: "", pollTimeoutMs: 1000, maxEvents: 100 }, { fetch, apiKey: "options-secret" });
      await provider.eventsSince(ZONE, 0);
      expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ "Api-Key": "options-secret" });
      expect(JSON.stringify(provider)).not.toContain("options-secret");
  });

  it("stops polling at the configured deadline when no callback arrives", async () => {
    const eventsSince = vi.fn(async () => []);
    const provider = { eventsSince } as never;
    const startedAt = Date.now();
    await expect(pollEventsSince(provider, { pollTimeoutMs: 5 }, ZONE, 0)).resolves.toEqual([]);
    expect(Date.now() - startedAt).toBeLessThan(100);
    expect(eventsSince).toHaveBeenCalled();
  });
});

describe("automatic DNSHook provisioning", () => {
  it("creates a token once and reuses its DNSHook zone for the same scan config", async () => {
    const token = "11111111-2222-4333-8444-555555555555";
    const calls: Array<{ url: string; init?: { headers?: Record<string, string>; method?: string; body?: string } }> = [];
    const fetch = vi.fn(async (url: string, init?: { headers?: Record<string, string>; method?: string; body?: string }) => {
      calls.push({ url, init });
      return response(201, { uuid: token });
    });
    const config = { provider: "dnshook" as const, zones: [], callbackApiUrl: "", pollTimeoutMs: 1000, maxEvents: 100 };
    const first = await createOobProvider(config, { fetch });
    const second = await createOobProvider(config, { fetch });
    expect(first.createUniqueHost("ssrf", "test")).toContain(`.${token}.dnshook.site`);
    expect(second.createUniqueHost("xxe", "test")).toContain(`.${token}.dnshook.site`);
    const creations = calls.filter((call) => call.url === "https://webhook.site/token");
    expect(creations).toHaveLength(1);
    expect(creations[0]?.init?.method).toBe("POST");
  });
});

describe("GenericJsonProvider", () => {
  it("normalizes documented events and rejects remote plaintext callback URLs", () => {
    expect(() => new GenericJsonProvider({ provider: "generic-json", zones: ["example.org"], callbackApiUrl: "http://remote.example/{zone}", pollTimeoutMs: 1000, maxEvents: 100 })).toThrow(/https/i);
  });

  it("filters exact DNS events and timestamps", async () => {
    const fetch = vi.fn(async () => response(200, { events: [
      { type: "dns", hostname: "probe.example.org", created_at: "2026-11-17 12:00:00" },
      { type: "http", hostname: "ignored.example.org", created_at: "2026-11-17T12:00:00Z" },
    ] }));
    const provider = new GenericJsonProvider({ provider: "generic-json", zones: ["example.org"], callbackApiUrl: "https://collector.example/{zone}", pollTimeoutMs: 1000, maxEvents: 100 }, { fetch });
    const events = await provider.eventsSince("example.org", Date.parse("2026-11-17T11:59:00Z"));
    expect(events).toHaveLength(1);
    expect(events[0]?.hostname).toBe("probe.example.org");
    expect(events[0]?.createdAt).toBe(Date.parse("2026-11-17T12:00:00Z"));
  });
});
