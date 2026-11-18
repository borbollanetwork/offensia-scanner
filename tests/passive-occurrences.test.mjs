import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const url = `data:text/javascript;base64,${Buffer.from(`${source}\nexport { ChecksStore, ConfigStore, FindingsStore, apiGetHostRequests, setSDK };`).toString("base64")}`;
const { init, ChecksStore, ConfigStore, FindingsStore, apiGetHostRequests, setSDK } = await import(url);

test("repeated passive matches color every intercepted request and retain every occurrence", async () => {
  let onResponse;
  const colored = [];
  const request = (id) => ({ getId: () => id, getHost: () => "lab.invalid", getPath: () => "/same", getPort: () => 443, getMethod: () => "GET", getQuery: () => "", getBody: () => undefined });
  const sdk = {
    api: { register: () => {} },
    projects: { getCurrent: async () => ({ getId: () => "lab" }) },
    events: { onInterceptResponse: (fn) => { onResponse = fn; }, onProjectChange: () => {} },
    scope: { getAll: async () => [{ id: "lab" }] },
    requests: { inScope: () => true, get: async (id) => ({ request: request(id), response: {} }) },
    graphql: { execute: async (_query, variables) => { colored.push(variables.id); return { data: { updateRequestMetadata: { metadata: { id: variables.id } } } }; } },
    console: { error: (message) => { throw new Error(message); } },
  };
  await init(sdk);
  const checks = ChecksStore.get();
  const overrides = Object.fromEntries(checks.getAll().filter((check) => check.metadata.type === "passive").map((check) => [check.metadata.id, { enabled: false }]));
  ConfigStore.get().updateUserConfig({ passive: { ...ConfigStore.get().getUserConfig().passive, overrides } });
  checks.register({
    metadata: { id: "repeat-test", type: "passive" },
    dedupeKey: () => "same-host-and-path",
    create: ({ target }) => ({
      getCurrentStepName: () => "inspect",
      tick: async () => ({ status: "done" }),
      getFindings: () => [{ name: "Repeated candidate", description: "Observed marker", severity: "info", correlation: { requestID: target.request.getId() } }],
    }),
  });
  onResponse(sdk, request(101));
  onResponse(sdk, request(102));
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(colored.sort(), ["101", "102"]);
  const matches = FindingsStore.get().getAll().filter((finding) => finding.checkID === "repeat-test");
  assert.equal(matches.length, 1);
  assert.deepEqual(matches[0].occurrences.map((item) => item.requestID).sort(), [101, 102]);
});

test("host scan enumerates exact host with pagination and excludes out-of-scope requests", async () => {
  const seen = [];
  const query = { filter(value) { seen.push(value); return this; }, descending() { return this; }, first() { return this; }, after(value) { seen.push(value); return this; }, async execute() {
    const second = seen.includes("cursor-1");
    return second
      ? { items: [{ request: { getHost: () => "lab.invalid", getId: () => 3 } }], pageInfo: { hasNextPage: false } }
      : { items: [{ request: { getHost: () => "lab.invalid", getId: () => 1 } }, { request: { getHost: () => "other.invalid", getId: () => 2 } }], pageInfo: { hasNextPage: true, endCursor: "cursor-1" } };
  } };
  setSDK({ requests: { query: () => query, inScope: (request) => request.getId() !== 3 } });
  assert.deepEqual(await apiGetHostRequests({}, "lab.invalid"), [1]);
  assert.equal(seen[0], 'req.host.eq:"lab.invalid"');
});
