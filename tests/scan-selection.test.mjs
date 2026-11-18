import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const bundle = await readFile(new URL("../backend/index.js", import.meta.url), "utf8");
const moduleUrl = `data:text/javascript;base64,${Buffer.from(`${bundle}\nexport { apiStartActiveScan, content_discovery_default, WORDLIST, setSDK, ChecksStore, ScannerStore };`).toString("base64")}`;
const { apiStartActiveScan, content_discovery_default: contentDiscovery, WORDLIST: wordlist, setSDK, ChecksStore, ScannerStore } = await import(moduleUrl);

async function errorMessage(input) {
  try {
    await input();
    return "";
  } catch (error) {
    return error.message;
  }
}

test("active scan requires an explicit per-run selection", async () => {
  setSDK({});
  assert.match(await errorMessage(() => apiStartActiveScan({}, [])), /selection/i);
  assert.match(await errorMessage(() => apiStartActiveScan({}, [], {
    checkIDs: [], crawl: false, directoryBruteforce: false, loginSqlProbes: false,
  })), /Select at least one/i);
  assert.match(await errorMessage(() => apiStartActiveScan({}, [], {
    checkIDs: ["content-discovery"], crawl: false, directoryBruteforce: false, loginSqlProbes: false,
  })), /discovery selected outside/i);
});

test("active scan runs only the explicitly selected check", async () => {
  const seen = [];
  const makeCheck = (id) => ({
    metadata: { id, type: "active" },
    create: () => ({
      getCurrentStepName: () => "synthetic",
      tick: async () => { seen.push(id); return { status: "done" }; },
      getFindings: () => [],
    }),
  });
  ChecksStore.get().register(makeCheck("selected-check"), makeCheck("unselected-check"));
  setSDK({
    requests: { get: async () => ({ request: {}, response: {} }), inScope: () => true },
    findings: { create: () => {} },
    console: { error: () => {} },
  });
  const sessionId = await apiStartActiveScan({}, [42], {
    checkIDs: ["selected-check"], crawl: false, directoryBruteforce: false, loginSqlProbes: false,
  });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(seen, ["selected-check"]);
  assert.deepEqual(ScannerStore.get().getSession(sessionId).config.selectedCheckIDs, ["selected-check"]);
});

async function discoveryPaths(flags) {
  const paths = [];
  let nextId = 1;
  const makeSpec = () => {
    let path = "/";
    let method = "GET";
    return {
      setPath: (value) => { path = value; },
      getPath: () => path,
      setMethod: (value) => { method = value; },
      getMethod: () => method,
      setQuery: () => {},
      setBody: () => {},
    };
  };
  const source = {
    getPath: () => "/",
    getHost: () => "scanner.invalid",
    getPort: () => 443,
    getTls: () => true,
    toSpec: makeSpec,
  };
  const context = {
    target: { request: source, response: { getBody: () => ({ toText: () => '<a href="/selected-link">Link</a>' }) } },
    sdk: { requests: { send: async (spec) => {
      paths.push(spec.getPath());
      return {
        request: { getId: () => nextId++, getHost: () => source.getHost() },
        response: { getCode: () => 404, getBody: () => ({ toText: () => "" }), getHeader: () => [] },
      };
    } } },
    runtime: { discovery: { enqueue: () => {} } },
    config: { profile: "light", aggressivity: "low", ...flags },
  };
  const task = contentDiscovery.create(context);
  for (let i = 0; i < 200; i += 1) {
    const result = await task.tick();
    if (result.status === "done") return paths;
  }
  throw new Error("Discovery did not finish within the synthetic request bound");
}

test("crawl-only does not probe the directory wordlist", async () => {
  const paths = await discoveryPaths({ allowCrawling: true, allowDirectoryBruteforce: false });
  assert.ok(paths.includes("/robots.txt"));
  assert.ok(paths.includes("/selected-link"));
  assert.ok(!paths.includes(`/${wordlist[0]}`));
});

test("directory-only does not fetch crawl seeds or follow page links", async () => {
  const paths = await discoveryPaths({ allowCrawling: false, allowDirectoryBruteforce: true });
  assert.ok(paths.includes(`/${wordlist[0]}`));
  assert.ok(paths.filter((path) => path === "/robots.txt").length <= 1);
  assert.ok(paths.filter((path) => path === "/sitemap.xml").length <= 1);
  assert.ok(!paths.includes("/selected-link"));
});
