import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { storedFindingFor, reporterForFinding, publishConfirmedFinding, FindingsStore, HistoryHighlightStore, RequestLogStore, apiConfirmFinding, apiStartActiveScan, apiGetRequestLogs, setSDK, createRegistry, ChecksStore };`).toString("base64")}`;
const { init, storedFindingFor, reporterForFinding, publishConfirmedFinding, FindingsStore, HistoryHighlightStore, RequestLogStore, apiConfirmFinding, apiStartActiveScan, apiGetRequestLogs, setSDK, createRegistry, ChecksStore } = await import(moduleUrl);

test("native Findings group confirmed vulnerabilities by exact normalized host", async () => {
  const native = [];
  const sdk = { findings: { create: async (spec) => {
    native.push(spec);
    return { getId: () => native.length };
  } } };
  for (const [id, host] of [["a", "API.Example.Test."], ["b", "api.example.test"], ["c", "admin.example.test"]]) {
    await publishConfirmedFinding(sdk, {
      id, name: `Proof ${id}`, description: "Reproduced proof", severity: "medium",
      validationStatus: "confirmed", confirmationMethod: "automatic", checkID: "proof-check",
    }, { getHost: () => host });
  }
  assert.equal(native[0].reporter, "OffensIA Scanner · api.example.test");
  assert.equal(native[1].reporter, native[0].reporter);
  assert.equal(native[2].reporter, "OffensIA Scanner · admin.example.test");
  assert.deepEqual(native.map((item) => item.dedupeKey), ["offensia-confirmed:a", "offensia-confirmed:b", "offensia-confirmed:c"]);
  assert.equal(reporterForFinding({ host: "Fallback.Test" }, {}), "OffensIA Scanner · fallback.test");
});

test("passive monitoring checks the project's configured scopes when none was selected explicitly", async () => {
  let onResponse;
  const checked = [];
  const sdk = {
    api: { register: () => {} },
    projects: { getCurrent: async () => ({ getId: () => "lab" }) },
    events: { onInterceptResponse: (callback) => { onResponse = callback; }, onProjectChange: () => {} },
    scope: { getAll: async () => [{ id: "scope-local" }] },
    requests: { inScope: (_request, scopeIDs) => { checked.push(scopeIDs); return false; } },
    console: { error: (message) => { throw new Error(message); } },
  };
  await init(sdk);
  onResponse(sdk, { getId: () => 7 });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(checked, [["scope-local"]]);
});

test("HTTP History uses native Caido colors and keeps the highest verified severity", async () => {
  const colors = [];
  const sdk = { graphql: { execute: async (query, variables) => {
    assert.match(query, /updateRequestMetadata/);
    colors.push(variables.input.color);
    return { data: { updateRequestMetadata: { metadata: { id: variables.id, color: variables.input.color } } } };
  } } };
  const store = HistoryHighlightStore.get();
  store.switchProject();
  await Promise.all([store.mark(sdk, 51, "info"), store.mark(sdk, 51, "high"), store.mark(sdk, 51, "low")]);
  assert.deepEqual(colors, ["var(--c-highlight-color-gray)", "var(--c-highlight-color-red)"]);
  store.switchProject();
  await store.mark(sdk, 51, "critical");
  assert.equal(colors.at(-1), "var(--c-highlight-color-purple)");
});

test("unconfirmed high-severity signals remain informational and outside native Findings", async () => {
  const potential = storedFindingFor({ name: "JSF state", description: "A marker was observed", severity: "high" }, { id: "potential-1", checkID: "java-deser-watch" });
  assert.equal(potential.severity, "info");
  assert.equal(potential.suggestedSeverity, "high");
  assert.equal(potential.validationStatus, "suspected");
  const confirmed = storedFindingFor({ name: "Proven issue", description: "Repeated proof", severity: "medium", validationStatus: "confirmed" }, { id: "confirmed-1", checkID: "proof-check" });
  assert.equal(confirmed.severity, "medium");
  assert.equal(confirmed.confirmationMethod, "automatic");
  const invalidProof = storedFindingFor({ name: "Informational marker", description: "No impact", severity: "info", validationStatus: "confirmed" }, { id: "invalid-proof", checkID: "marker-check" });
  assert.equal(invalidProof.validationStatus, "informational");
});

test("SameSite configuration is one host issue with every cookie and History request", () => {
  const store = FindingsStore.get();
  store.clear();
  const make = (id, name, path) => storedFindingFor({
    name: "Cookie SameSite configuration", description: "Configuration signal, not CSRF proof",
    severity: "low", validationStatus: "suspected", groupKey: "same-site-policy",
    affectedCookies: [{ name, issue: "missing-samesite", requestID: id, path }],
  }, { id: `cookie-${id}`, checkID: "cookie-samesite", host: "lab.invalid", path, requestID: id + 100, historyRequestID: id, detectedAt: id });
  assert.equal(store.add(make(41, "SESSION", "/login")), true);
  assert.equal(store.add(make(42, "PREF", "/account")), false);
  const [finding] = store.getAll();
  assert.equal(store.getAll().length, 1);
  assert.equal(finding.severity, "info");
  assert.deepEqual(finding.occurrences.map((item) => item.requestID), [41, 42]);
  assert.deepEqual(finding.affectedCookies.map((item) => item.name), ["SESSION", "PREF"]);
  assert.equal(store.add(make(43, "SESSION", "/login")), false);
  assert.equal(finding.affectedCookies.length, 3);
  store.clear();
});

test("manual confirmation publishes once with selected severity and evidence", async () => {
  const native = [];
  const highlights = [];
  setSDK({
    requests: { get: async () => ({ request: { getId: () => 77, getHost: () => "test.invalid" } }) },
    findings: { create: async (spec) => { native.push(spec); return { getId: () => 91 }; } },
    graphql: { execute: async (_query, variables) => {
      highlights.push(variables);
      return { data: { updateRequestMetadata: { metadata: { id: variables.id, color: variables.input.color } } } };
    } },
  });
  const stored = storedFindingFor({ name: "Potential secret", description: "Secret-like token", severity: "high" }, {
    id: "manual-1", checkID: "secrets-disclosure", requestID: 77, historyRequestID: 52, host: "test.invalid", path: "/test",
  });
  FindingsStore.get().add(stored);
  await assert.rejects(apiConfirmFinding({}, "manual-1", "info", "Reproduced with a controlled request"), /severity/i);
  assert.equal(native.length, 0);
  const result = await apiConfirmFinding({}, "manual-1", "low", "Reproduced with a controlled request");
  assert.equal(result.validationStatus, "confirmed");
  assert.equal(result.severity, "low");
  assert.equal(result.nativeFindingID, 91);
  assert.equal(native[0].reporter, "OffensIA Scanner · test.invalid");
  assert.match(native[0].description, /Manual verification: Reproduced/);
  assert.deepEqual(highlights, [{ id: "52", input: { color: "var(--c-highlight-color-blue)" } }]);
  await apiConfirmFinding({}, "manual-1", "low", "Reproduced with a controlled request");
  assert.equal(native.length, 1);
});

test("active scan publishes only a check with explicit reproduced proof", async () => {
  FindingsStore.get().clear();
  const native = [];
  const request = { getId: () => 42, getHost: () => "test.invalid", getPath: () => "/target" };
  setSDK({
    requests: { get: async () => ({ request, response: {} }), inScope: () => true },
    findings: { create: async (spec) => { native.push(spec); return { getId: () => native.length }; } },
    console: { error: () => {} },
  });
  const check = (id, validationStatus) => ({ metadata: { id, type: "active" }, create: () => ({
    getCurrentStepName: () => "synthetic",
    tick: async () => ({ status: "done" }),
    getFindings: () => [{ name: id, description: "Synthetic evidence", severity: "high", validationStatus, correlation: { requestID: 42 } }],
  }) });
  ChecksStore.get().register(check("potential-check", "suspected"), check("proven-check", "confirmed"));
  await apiStartActiveScan({}, [42], { checkIDs: ["potential-check", "proven-check"], crawl: false, directoryBruteforce: false, loginSqlProbes: false });
  await new Promise((resolve) => setImmediate(resolve));
  const findings = FindingsStore.get().getAll().filter((item) => item.checkID.endsWith("-check"));
  assert.equal(findings.length, 2);
  assert.equal(findings.find((item) => item.checkID === "potential-check").severity, "info");
  assert.equal(findings.find((item) => item.checkID === "proven-check").severity, "high");
  assert.deepEqual(native.map((item) => item.title), ["proven-check"]);
});

test("failed native publication keeps a proof as informational for retry", async () => {
  FindingsStore.get().clear();
  const request = { getId: () => 42, getHost: () => "test.invalid", getPath: () => "/target" };
  setSDK({
    requests: { get: async () => ({ request, response: {} }), inScope: () => true },
    findings: { create: async () => { throw new Error("Synthetic Caido failure"); } },
    console: { error: () => {} },
  });
  ChecksStore.get().register({ metadata: { id: "proof-with-publication-error", type: "active" }, create: () => ({
    getCurrentStepName: () => "synthetic",
    tick: async () => ({ status: "done" }),
    getFindings: () => [{ name: "Proof", description: "Synthetic evidence", severity: "high", validationStatus: "confirmed", correlation: { requestID: 42 } }],
  }) });
  await apiStartActiveScan({}, [42], { checkIDs: ["proof-with-publication-error"], crawl: false, directoryBruteforce: false, loginSqlProbes: false });
  await new Promise((resolve) => setImmediate(resolve));
  const stored = FindingsStore.get().getAll().find((item) => item.checkID === "proof-with-publication-error");
  assert.equal(stored.severity, "info");
  assert.equal(stored.validationStatus, "suspected");
  assert.match(stored.publicationError, /Synthetic Caido failure/);
});

test("scan requests are explicitly saved and their Caido IDs are logged", async () => {
  const sent = [];
  const spec = { getMethod: () => "GET", getHost: () => "test.invalid", getPath: () => "/probe" };
  const sdk = {
    requests: {
      get: async () => ({ request: { getId: () => 1 }, response: {} }),
      inScope: () => true,
      send: async (_spec, options) => { sent.push(options); return { request: { getId: () => 12 }, response: { getCode: () => 200, getBody: () => ({ length: 2 }) } }; },
    },
  };
  const registry = createRegistry();
  registry.register({ metadata: { id: "synthetic" }, create: (context) => ({
    getCurrentStepName: () => "probe",
    tick: async () => { await context.sdk.requests.send(spec, { save: false }); return { status: "done" }; },
    getFindings: () => [],
  }) });
  const runnable = registry.create(sdk, { scopeIDs: [], maxRequests: 5, concurrentChecks: 1 });
  const logs = [];
  runnable.on("scan:request-log", (entry) => logs.push(entry));
  await runnable.run([1]);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].save, true);
  assert.equal(logs.at(-1).requestID, 12);
  assert.equal(logs.at(-1).status, "completed");
});

test("request log store retains all entries and updates pending entries", () => {
  const store = RequestLogStore.get();
  store.clear();
  for (let id = 1; id <= 225; id += 1) store.upsert("session", { id, status: "pending" });
  store.upsert("session", { id: 1, status: "completed", requestID: 90 });
  assert.equal(store.getAll().length, 225);
  assert.equal(store.getAll()[0].requestID, 90);
  assert.equal(apiGetRequestLogs({}, 200).entries.length, 200);
  assert.equal(apiGetRequestLogs({}, 400).entries.length, 225);
  store.clear();
  assert.equal(store.getAll().length, 0);
});
