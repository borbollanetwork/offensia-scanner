import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import test from "node:test";

const source = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const exports = "export { apiGetOobSettings, apiSaveOobSettings, jsfOobSettings, jsfUrlDnsPayload, jsfRcePayload, jsfB64Decode, jsfHasCallback, jsfRceOutput, jsfProbeSpec, setSDK };";
const mod = await import(`data:text/javascript;base64,${Buffer.from(`${source}\n${exports}`).toString("base64")}`);

test("OOB setup validates zone and API, persists the key without returning it", async () => {
  let row;
  const db = {
    exec: async () => {},
    prepare: async (sql) => sql.startsWith("SELECT")
      ? { get: async () => row }
      : { run: async (zone, api_url, api_key) => { row = { zone, api_url, api_key }; } },
  };
  mod.setSDK({ meta: { db: async () => db } });
  await assert.rejects(mod.apiSaveOobSettings(null, { zone: "bad zone", apiURL: "https://oob.invalid" }), /domínio DNS/);
  await assert.rejects(mod.apiSaveOobSettings(null, { zone: "oob.invalid", apiURL: "http://remote.invalid" }), /HTTPS/);
  const saved = await mod.apiSaveOobSettings(null, { zone: "Probe.Example", apiURL: "https://api.example/events?zone={zone}", apiKey: "secret" });
  assert.deepEqual(saved, { zone: "probe.example", apiURL: "https://api.example/events?zone={zone}", hasApiKey: true });
  assert.equal(JSON.stringify(await mod.apiGetOobSettings()).includes("secret"), false);
  assert.equal((await mod.jsfOobSettings({ meta: { db: async () => db } })).apiURL, "https://api.example/events?zone=probe.example");
  await mod.apiSaveOobSettings(null, { zone: "probe.example", apiURL: "https://api.example/events?zone={zone}", apiKey: "" });
  assert.equal(row.api_key, "secret");
});

test("JSF DNS and RCE streams replace placeholder and remain valid GZIP Java streams", () => {
  const dns = gunzipSync(Buffer.from(mod.jsfB64Decode(mod.jsfUrlDnsPayload("jsf-abc.probe.example"))));
  assert.equal(dns.subarray(0, 4).toString("hex"), "aced0005");
  assert.equal(dns.includes(Buffer.from("jsf-abc.probe.example")), true);
  assert.equal(dns.includes(Buffer.from("probe-placeholder.example.invalid")), false);
  const rce = gunzipSync(Buffer.from(mod.jsfB64Decode(mod.jsfRcePayload("rce-abc.probe.example"))));
  assert.equal(rce.subarray(0, 4).toString("hex"), "aced0005");
  assert.equal(rce.includes(Buffer.from("rce-abc.probe.example")), true);
  assert.equal(rce.includes(Buffer.from("rce-placeholder.example.invalid")), false);
});

test("RCE output requires the marker and a label bound to that same nonce", () => {
  const since = Date.parse("2026-11-18T20:00:00Z");
  const marker = "rce-abc.probe.example";
  const events = [
    { type: "dns", hostname: "alice.rce-other.probe.example", created_at: "2026-11-18T20:00:02Z" },
    { type: "dns", hostname: marker, created_at: "2026-11-18T20:00:03Z" },
    { type: "dns", hostname: "alice.rce-abc.probe.example", created_at: "2026-11-18T20:00:04Z" },
  ];
  assert.equal(mod.jsfHasCallback(events, marker, since), true);
  assert.equal(mod.jsfRceOutput(events, marker, "probe.example", since), "alice");
  assert.equal(mod.jsfRceOutput(events.slice(0, 2), marker, "probe.example", since), undefined);
});

test("JSF POST probe changes only the tree field and removes stale length", () => {
  const spec = { setBody(value) { this.body = value; }, removeHeader(name) { this.removed = name; } };
  const sourceRequest = { getMethod: () => "POST", getBody: () => ({ toText: () => "a=1&jsf_tree_64=old&b=2" }), toSpec: () => spec };
  assert.equal(mod.jsfProbeSpec(sourceRequest, "new+/=").body, "a=1&jsf_tree_64=new%2B%2F%3D&b=2");
  assert.equal(spec.removed, "Content-Length");
});
