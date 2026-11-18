import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { checks };`).toString("base64")}`;
const { checks } = await import(moduleUrl);

test("backend bundle loads and registers the RCE engine checks", () => {
  const ids = new Set(checks.map((check) => check.metadata?.id).filter(Boolean));
  for (const id of [
    "log4shell",
    "text4shell",
    "spring4shell",
    "rce-recon",
    "java4shell-detection",
    "nginx2root-detection",
  ]) {
    assert.ok(ids.has(id), `backend bundle is missing check: ${id}`);
  }
});

test("manifest and package versions agree at 3.1.0", async () => {
  const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));
  const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(manifest.version, "3.1.0");
  assert.equal(packageJson.version, manifest.version);
});
