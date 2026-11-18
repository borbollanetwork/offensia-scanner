import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Opt-in integration test. Run only against a disposable Spring/Tomcat lab
// bound to this computer; the check changes the lab's AccessLogValve settings.
const labURL = process.env.OFFENSIA_S4S_LAB_URL;
const localLab = labURL && /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(labURL);

test("Spring4Shell marker-only proof on a disposable local lab", { skip: !localLab }, async () => {
  const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
  const moduleURL = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { spring4shell_jsp_proof_default };`).toString("base64")}`;
  const { spring4shell_jsp_proof_default: check } = await import(moduleURL);
  const calls = [];
  let nextID = 100;
  const source = {
    getId: () => 1,
    getHost: () => "127.0.0.1",
    getPort: () => Number(new URL(labURL).port),
    getMethod: () => "GET",
    getPath: () => "/",
    getQuery: () => "",
    toSpec: () => {
      const spec = { method: "GET", path: "/", query: "", body: "", headers: {} };
      spec.setMethod = (value) => { spec.method = value; };
      spec.setPath = (value) => { spec.path = value; };
      spec.setQuery = (value) => { spec.query = value; };
      spec.setBody = (value) => { spec.body = value; };
      spec.setHeader = (name, value) => { spec.headers[name] = value; };
      return spec;
    },
  };
  const sdk = { requests: { send: async (spec) => {
    const path = `${spec.path}${spec.query ? `?${spec.query}` : ""}`;
    const response = await fetch(new URL(path, labURL), {
      method: spec.method,
      headers: spec.headers,
      body: spec.method === "GET" ? undefined : spec.body,
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const text = await response.text();
    calls.push({ method: spec.method, path: spec.path, status: response.status, bytes: text.length });
    return {
      request: { getId: () => nextID++ },
      response: { getCode: () => response.status, getBody: () => ({ toText: () => text }) },
    };
  } } };
  const task = check.create({ target: { request: source, response: {} }, config: { allowSpring4ShellWriteProbe: true }, sdk });
  let finished = false;
  for (let i = 0; i < 4; i += 1) {
    const result = await task.tick();
    if (result.status === "done") { finished = true; break; }
  }
  assert.ok(finished, "check should finish");
  assert.deepEqual(task.getFindings().map((finding) => finding.validationStatus), ["confirmed"], JSON.stringify(calls));
  assert.equal(task.getFindings()[0].severity, "critical");
});
