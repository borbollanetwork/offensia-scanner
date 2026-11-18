import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const url = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { java4shell_detection_default, nginx2root_detection_default };`).toString("base64")}`;
const { java4shell_detection_default: java4shell, nginx2root_detection_default: nginx2root } = await import(url);

function message(headers = {}, query = "") {
  return {
    getId: () => 12,
    getHost: () => "lab.invalid",
    getPort: () => 443,
    getPath: () => "/login",
    getQuery: () => query,
    getHeader: (name) => headers[name.toLowerCase()] ?? [],
  };
}

async function findings(check, request, response) {
  const task = check.create({ target: { request, response } });
  for (let i = 0; i < 4; i += 1) {
    const result = await task.tick();
    if (result.status === "done") return task.getFindings();
  }
  throw new Error("passive check did not finish");
}

test("Java4Shell is informational only when Java and a Base64 input surface are observed", async () => {
  const basic = message({ authorization: ["Basic c2VjcmV0OnRlc3Q="] });
  const javaResponse = { getHeader: (name) => name.toLowerCase() === "server" ? ["Apache-Coyote/1.1"] : [] };
  const result = await findings(java4shell, basic, javaResponse);
  assert.equal(result.length, 1);
  assert.equal(result[0].severity, "info");
  assert.equal(result[0].validationStatus, "suspected");
  assert.match(result[0].description, /CVE-2026-114938/);
  assert.doesNotMatch(result[0].description, /c2VjcmV0OnRlc3Q=/);
  assert.deepEqual(await findings(java4shell, message(), javaResponse), []);
  assert.deepEqual(await findings(java4shell, basic, { getHeader: () => [] }), []);
});

test("Java4Shell detects SAML Base64 parameters without recording their values", async () => {
  const request = message({ cookie: ["JSESSIONID=abc"] }, "SAMLRequest=PHNhbWxwOkF1dGhuUmVxdWVzdD4=");
  const result = await findings(java4shell, request, { getHeader: () => [] });
  assert.equal(result.length, 1);
  assert.doesNotMatch(result[0].description, /PHNhbWxw/);
});

test("nginx2root banner stays informational and excludes vendor fixed branches", async () => {
  const request = message();
  const response = (version) => ({ getHeader: (name) => name.toLowerCase() === "server" ? [`nginx/${version}`] : [] });
  for (const version of ["1.30.6", "1.31.8"]) {
    const result = await findings(nginx2root, request, response(version));
    assert.equal(result.length, 1);
    assert.equal(result[0].severity, "info");
    assert.equal(result[0].validationStatus, "suspected");
  }
  for (const version of ["1.30.7", "1.31.9", "1.8.9"]) {
    assert.deepEqual(await findings(nginx2root, request, response(version)), []);
  }
});
