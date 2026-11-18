import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const api = await import(`data:text/javascript;base64,${Buffer.from(`${source}\nexport { apiGetFindingInvestigation, apiStartFindingInvestigation, FindingsStore, ChecksStore, ScannerStore, setSDK, storedFindingFor };`).toString("base64")}`);

test("a JSF finding investigates saved requests and gates command proof on request-specific DNS evidence", async () => {
  const requests = new Map([
    [41, { path: "/view", method: "POST", body: "jsf_tree_64=observed" }],
    [42, { path: "/other", method: "GET", query: "jsf_tree_64=observed" }],
    [43, { path: "/excluded", method: "POST", body: "jsf_tree_64=observed", inScope: false }],
  ]);
  const requestFor = (id) => {
    const spec = requests.get(id);
    if (!spec) return;
    return {
      getId: () => id, getHost: () => "lab.invalid", getPath: () => spec.path,
      getMethod: () => spec.method, getQuery: () => spec.query ?? "",
      getBody: () => ({ toText: () => spec.body ?? "" }), inScope: spec.inScope !== false,
    };
  };
  const row = { zone: "oob.lab.invalid", api_url: "https://api.lab.invalid/events?zone={zone}", api_key: "" };
  api.setSDK({
    requests: { get: async (id) => ({ request: requestFor(Number(id)), response: {} }), inScope: (request) => request?.inScope },
    meta: { db: async () => ({ exec: async () => {}, prepare: async () => ({ get: async () => row }) }) },
    console: { error: () => {} },
  });
  const store = api.FindingsStore.get();
  store.clear();
  for (const id of requests.keys()) store.add(api.storedFindingFor({ name: "JSF serialized ViewState observed", description: "Synthetic marker", severity: "info", validationStatus: "suspected" }, {
    id: `finding-${id}`, checkID: "java-deser-watch", host: "lab.invalid", path: requests.get(id).path, requestID: id, historyRequestID: id, detectedAt: id,
  }));
  const plan = await api.apiGetFindingInvestigation(null, "finding-41");
  assert.deepEqual(plan.occurrences.map((item) => item.requestID), [41, 42]);
  assert.deepEqual(plan.occurrences.map((item) => item.proofEligible), [true, false]);
  await assert.rejects(api.apiStartFindingInvestigation(null, "finding-41", 42, "dns", false), /POST.*jsf_tree_64/i);
  await assert.rejects(api.apiStartFindingInvestigation(null, "finding-41", 41, "rce", true), /DNS confirmado/i);
  await assert.rejects(api.apiStartFindingInvestigation(null, "finding-41", 99, "dns", false), /request original/i);

  api.ChecksStore.get().register({ metadata: { id: "jsf-deser-dns-proof", type: "active" }, create: () => ({ getCurrentStepName: () => "synthetic", tick: async () => ({ status: "done" }), getFindings: () => [] }) });
  const dnsSessionID = await api.apiStartFindingInvestigation(null, "finding-41", 41, "dns", false);
  const dnsSession = api.ScannerStore.get().getSession(dnsSessionID);
  assert.deepEqual(dnsSession.config.selectedCheckIDs, ["jsf-deser-dns-proof"]);
  assert.equal(dnsSession.config.allowCrawling, false);

  store.add(api.storedFindingFor({ name: "JSF Java deserialization DNS callback", description: "Synthetic verified callback", severity: "medium", validationStatus: "confirmed" }, {
    id: "dns-proof", checkID: "jsf-deser-dns-proof", host: "lab.invalid", path: "/view", requestID: 141, historyRequestID: 41, detectedAt: 50,
  }));
  const advanced = await api.apiGetFindingInvestigation(null, "finding-41");
  assert.equal(advanced.occurrences[0].dnsConfirmed, true);
  assert.equal(advanced.occurrences[1].dnsConfirmed, false);
  await assert.rejects(api.apiStartFindingInvestigation(null, "finding-41", 41, "rce", false), /opt-in/i);

  api.ChecksStore.get().register({ metadata: { id: "jsf-deser-rce-proof", type: "active" }, create: () => ({ getCurrentStepName: () => "synthetic", tick: async () => ({ status: "done" }), getFindings: () => [] }) });
  const sessionID = await api.apiStartFindingInvestigation(null, "finding-41", 41, "rce", true);
  const session = api.ScannerStore.get().getSession(sessionID);
  assert.deepEqual(session.config.selectedCheckIDs, ["jsf-deser-rce-proof"]);
  assert.equal(session.config.allowJsfRceProof, true);
  assert.equal(session.config.allowCrawling, false);
  store.clear();
});

test("Spring4Shell investigation starts only its JSP proof after explicit write consent", async () => {
  const request = { getId: () => 72, getHost: () => "spring.lab.invalid", getPath: () => "/form", getMethod: () => "POST", getBody: () => ({ toText: () => "class.module.classLoader=1" }), getQuery: () => "" };
  api.setSDK({ requests: { get: async () => ({ request, response: {} }), inScope: () => true }, console: { error: () => {} } });
  const store = api.FindingsStore.get();
  store.clear();
  store.add(api.storedFindingFor({ name: "Spring4Shell binding path observed", description: "Synthetic signal", severity: "info", validationStatus: "suspected" }, {
    id: "spring-candidate", checkID: "spring4shell-passive", host: "spring.lab.invalid", path: "/form", requestID: 72, historyRequestID: 72, detectedAt: 1,
  }));
  await assert.rejects(api.apiStartFindingInvestigation(null, "spring-candidate", 72, "jsp", false), /opt-in/i);
  await assert.rejects(api.apiStartFindingInvestigation(null, "spring-candidate", 72, "dns", true), /Spring4Shell/i);
  api.ChecksStore.get().register({ metadata: { id: "spring4shell-jsp-proof", type: "active" }, create: () => ({ getCurrentStepName: () => "synthetic", tick: async () => ({ status: "done" }), getFindings: () => [] }) });
  const sessionID = await api.apiStartFindingInvestigation(null, "spring-candidate", 72, "jsp", true);
  const session = api.ScannerStore.get().getSession(sessionID);
  assert.deepEqual(session.config.selectedCheckIDs, ["spring4shell-jsp-proof"]);
  assert.equal(session.config.allowSpring4ShellWriteProbe, true);
  assert.equal(session.config.allowDirectoryBruteforce, false);
  store.clear();
});
