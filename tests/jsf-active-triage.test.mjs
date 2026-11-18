import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const url = `data:text/javascript;base64,${Buffer.from(`${source}\nexport { jsf_deser_active_triage_default };`).toString("base64")}`;
const { jsf_deser_active_triage_default: check } = await import(url);

test("JSF active triage sends one same-origin GET and stays informational", async () => {
  const sent = [];
  const sourceRequest = {
    getId: () => 77, getMethod: () => "POST", getHost: () => "lab.invalid", getPort: () => 443,
    getPath: () => "/submit", getQuery: () => "", getUrl: () => "https://lab.invalid/submit",
    getBody: () => ({ toText: () => "jsf_tree_64=AAAA&jsf_state_64=BBBB&jsf_viewid=123" }),
    getHeader: (name) => name === "Referer" ? ["https://lab.invalid/form"] : undefined,
    toSpec: () => ({ setMethod(value) { this.method = value; }, setBody(value) { this.body = value; }, setQuery(value) { this.query = value; }, setPath(value) { this.path = value; }, removeHeader() {} }),
  };
  const sdk = { requests: { send: async (spec) => { sent.push(spec); return { response: { getCode: () => 200, getBody: () => ({ toText: () => '<input name="jsf_tree_64" value="fresh">' }) } }; } } };
  const task = check.create({ target: { request: sourceRequest, response: {} }, sdk });
  const result = await task.tick();
  assert.equal(result.status, "done");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].method, "GET");
  assert.equal(sent[0].path, "/form");
  assert.equal(sent[0].body, "");
  assert.equal(task.getFindings()[0].severity, "info");
  assert.equal(task.getFindings()[0].validationStatus, "informational");
});
