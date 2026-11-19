import { describe, expect, it, vi } from "vitest";
import type { StoredFinding } from "shared";

import { apiConfirmFinding, apiGetHostRequests } from "./index";
import { FindingsStore } from "../stores/findings";
import { setSDK } from "../sdk";

describe("apiGetHostRequests", () => {
  it("enumerates exact in-scope host requests and uses the host filter", async () => {
    const seenFilters: string[] = [];
    const makeRequest = (id: string, host: string) => ({ getId: () => id, getHost: () => host });
    setSDK({
      requests: {
        query: () => {
          const builder = {
            filter: (f: string) => { seenFilters.push(f); return builder; },
            descending: () => builder,
            first: () => builder,
            after: () => builder,
            execute: async () => ({
              items: [
                { request: makeRequest("1", "lab.invalid") },
                { request: makeRequest("2", "other.invalid") },
                { request: makeRequest("3", "lab.invalid") },
              ],
              pageInfo: { hasNextPage: false },
            }),
          };
          return builder;
        },
        inScope: (request: { getId: () => string }) => request.getId() !== "3",
      },
    } as never);

    const ids = await apiGetHostRequests({}, "LAB.invalid.");
    expect(ids).toEqual(["1"]);
    expect(seenFilters[0]).toBe('req.host.eq:"lab.invalid"');
  });

  it("rejects an invalid host", async () => {
    setSDK({ requests: { query: () => ({}), inScope: () => true } } as never);
    await expect(apiGetHostRequests({}, "not a host")).rejects.toThrow(/Invalid host/i);
  });
});

describe("apiConfirmFinding", () => {
  it("publishes a confirmed native finding and marks the stored candidate validated", async () => {
    const store = FindingsStore.get();
    store.clear();
    const candidate: StoredFinding = {
      id: "cand-1", name: "SQL injection", description: "candidate", severity: "info",
      checkID: "boolean-blind-sqli", sessionID: "s", requestID: "req-1", host: "api.example.test",
      path: "/item", detectedAt: 1, validationStatus: "suspected", suggestedSeverity: "high",
    };
    store.add(candidate);
    const create = vi.fn(async (_input: Record<string, unknown>) => ({ getId: () => "native-9" }));
    setSDK({
      requests: { get: async () => ({ request: { getHost: () => "api.example.test" }, response: {} }) },
      findings: { create },
      graphql: { execute: async () => ({ data: { updateRequestMetadata: { metadata: { id: "1" } } } }) },
      console: { error: () => {} },
    } as never);

    await expect(apiConfirmFinding({}, "cand-1", "high", "short")).rejects.toThrow(/evidence/i);
    const confirmed = await apiConfirmFinding({}, "cand-1", "high", "Verified by manual replay in a lab environment.");
    expect(confirmed.validationStatus).toBe("validated");
    expect(confirmed.severity).toBe("high");
    expect(confirmed.confirmationMethod).toBe("manual");
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0]).toMatchObject({ reporter: "OffensIA Scanner · api.example.test", dedupeKey: "offensia-confirmed:cand-1" });
    store.clear();
  });
});
