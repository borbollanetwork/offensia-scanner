import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { spring4shell_passive_default, spring4shell_jsp_proof_default, spring4ShellFormSpec, apiStartActiveScan, setSDK };`).toString("base64")}`;
const { spring4shell_passive_default: passive, spring4shell_jsp_proof_default: proof, spring4ShellFormSpec, apiStartActiveScan, setSDK } = await import(moduleUrl);

function request({ query = "", body = "", contentType = "", path = "/greeting" } = {}) {
  return {
    getId: () => 42,
    getHost: () => "lab.invalid",
    getPort: () => 8080,
    getTls: () => false,
    getMethod: () => "POST",
    getPath: () => path,
    getQuery: () => query,
    getHeader: (name) => name.toLowerCase() === "content-type" ? [contentType] : [],
    getBody: () => body ? { toText: () => body } : undefined,
    toSpec: () => {
      const spec = { method: "POST", path, query, body: "", headers: {} };
      spec.setMethod = (value) => { spec.method = value; };
      spec.setPath = (value) => { spec.path = value; };
      spec.setQuery = (value) => { spec.query = value; };
      spec.setBody = (value) => { spec.body = value; };
      spec.setHeader = (name, value) => { spec.headers[name] = value; };
      return spec;
    },
  };
}

async function tick(check, context) {
  const run = check.create(context);
  for (let i = 0; i < 8; i += 1) {
    const result = await run.tick();
    if (result.status === "done") return run.getFindings();
  }
  throw new Error("check did not complete");
}

test("passive Spring4Shell detects encoded data-binding path without traffic or native proof", async () => {
  const target = request({ query: "name=a&Class%2Emodule%2EclassLoader%2Eresources%2Econtext%2Eparent%2Epipeline%2Efirst%2Epattern=x" });
  const findings = await tick(passive, { target: { request: target, response: {} } });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "info");
  assert.equal(findings[0].validationStatus, "suspected");
  assert.match(findings[0].description, /candidate|possibilidade/i);
  assert.doesNotMatch(findings[0].description, /name=a/);
});

test("passive Spring4Shell detects form fields but ignores JSON and unrelated class names", async () => {
  const form = request({ body: "class.module.classLoader.resources.context.parent.pipeline.first.suffix=.jsp", contentType: "application/x-www-form-urlencoded" });
  assert.equal((await tick(passive, { target: { request: form, response: {} } })).length, 1);
  const json = request({ body: '{"class.module.classLoader.resources.context.parent.pipeline.first.suffix":".jsp"}', contentType: "application/json" });
  assert.deepEqual(await tick(passive, { target: { request: json, response: {} } }), []);
  const nearMiss = request({ query: "myclass.module.classLoader.resources.context.parent.pipeline.first.pattern=x" });
  assert.deepEqual(await tick(passive, { target: { request: nearMiss, response: {} } }), []);
});

test("JSP proof requires a separate explicit write opt-in", async () => {
  setSDK({});
  await assert.rejects(apiStartActiveScan({}, [42], {
    checkIDs: ["spring4shell-jsp-proof"], crawl: false, directoryBruteforce: false, loginSqlProbes: false,
  }), /JSP|write|grava/i);
});

test("Spring4Shell property probe preserves a GET-only target route", () => {
  const source = request({ query: "name=Bob" });
  source.getMethod = () => "GET";
  const spec = spring4ShellFormSpec(source, { pattern: "marker" });
  assert.equal(spec.method, "GET");
  assert.match(spec.query, /^name=Bob&class\.module\.classLoader\.resources\.context\.parent\.pipeline\.first\.pattern=marker$/);
  assert.equal(spec.body, "");
});

test("optional JSP proof confirms only its own marker and restores log settings", async () => {
  const calls = [];
  let marker = "";
  const source = request();
  const send = async (spec) => {
    calls.push(spec);
    if (spec.method === "POST" && spec.body.includes(".first.pattern=")) {
      const pattern = new URLSearchParams(spec.body).get("class.module.classLoader.resources.context.parent.pipeline.first.pattern");
      if (pattern?.includes("OFFENSIA_S4S_PROOF:")) marker = pattern.match(/OFFENSIA_S4S_PROOF:[a-z0-9]+/)[0];
    }
    const body = spec.path.endsWith(".jsp") && calls.length > 1 ? marker : "";
    return { request: { getId: () => calls.length + 100 }, response: { getCode: () => body ? 200 : 404, getBody: () => ({ toText: () => body }) } };
  };
  const findings = await tick(proof, {
    target: { request: source, response: {} },
    config: { allowSpring4ShellWriteProbe: true },
    sdk: { requests: { send } },
  });
  assert.equal(findings.length, 1);
  assert.equal(findings[0].validationStatus, "confirmed");
  assert.equal(findings[0].severity, "critical");
  assert.ok(calls.some((spec) => spec.method === "POST" && new URLSearchParams(spec.body).get("class.module.classLoader.resources.context.parent.pipeline.first.pattern") === "common"));
  assert.ok(calls.some((spec) => spec.method === "GET" && spec.path.endsWith(".jsp")));
  assert.ok(calls.every((spec) => !/Runtime\.getRuntime|request\.getParameter\("cmd"\)/.test(spec.body)));
});

test("optional JSP proof does not confirm a missing or mismatched marker", async () => {
  const calls = [];
  const findings = await tick(proof, {
    target: { request: request(), response: {} },
    config: { allowSpring4ShellWriteProbe: true },
    sdk: { requests: { send: async (spec) => {
      calls.push(spec);
      return { request: { getId: () => calls.length + 100 }, response: { getCode: () => 404, getBody: () => ({ toText: () => "unrelated" }) } };
    } } },
  });
  assert.deepEqual(findings, []);
  assert.ok(calls.some((spec) => spec.method === "POST" && new URLSearchParams(spec.body).get("class.module.classLoader.resources.context.parent.pipeline.first.pattern") === "common"));
});
