import { execFileSync } from "child_process";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

import { checks } from "./checks";

const ROOT = join(__dirname, "../../..");
const FAMILY_IDS = [
  "ssrf-detection", "xxe-detection", "time-based-multi-sqli", "command-injection-advanced",
  "ssti-advanced", "insecure-deserialization", "http-smuggling", "cache-poisoning",
  "crlf-injection", "prototype-pollution", "graphql-depth-limit", "jwt-weak-signing",
  "nosql-injection", "ldap-injection", "xpath-injection", "ssi-injection",
  "open-redirect-advanced", "host-header-advanced", "mass-assignment", "bfla-verb-access",
  "idor-pattern", "api-rate-limiting", "file-upload-extension", "cors-advanced",
  "clickjacking-header", "outdated-server", "eol-components", "reflected-xss-advanced",
  "stored-xss-detection", "path-traversal-advanced", "csrf-missing", "oauth-oidc",
  "session-lifecycle", "websocket-security", "business-logic", "api-inventory",
  "webhook-security", "backup-files", "debug-panel-discovery", "verbose-error-disclosure",
  "source-map-disclosure", "fail-open", "richfaces-deserialization", "java4shell-exposure",
];

function filesUnder(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    if (["node_modules", "dist"].includes(entry)) return [];
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

describe("package coverage", () => {
  it("registers every family exactly once", () => {
    const ids = checks.map((check) => check.metadata.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of FAMILY_IDS) expect(ids).toContain(id);
  });

  it("documents every family in COVERAGE.md", () => {
    const coverage = readFileSync(join(ROOT, "COVERAGE.md"), "utf8");
    for (const id of FAMILY_IDS) expect(coverage).toContain(`\`${id}\``);
  });
});

describe("version and artifact hygiene", () => {
  it("uses version 3.1.1 and the versioned artifact name", () => {
    expect(readFileSync(join(ROOT, "package.json"), "utf8")).toContain('"version": "3.1.1"');
    expect(readFileSync(join(ROOT, "caido.config.ts"), "utf8")).toContain('version: "3.1.1"');
    expect(readFileSync(join(ROOT, "packages/frontend/src/motor-config.ts"), "utf8")).toContain('VERSION = "3.1.1"');
  });

  it("documents the java4shell-exposure check", () => {
    expect(readFileSync(join(ROOT, "COVERAGE.md"), "utf8")).toContain("`java4shell-exposure`");
    const doc = readFileSync(join(ROOT, "docs/JAVA4SHELL.md"), "utf8");
    expect(doc).toContain("java4shell-exposure");
    expect(doc).toContain("CVE-2026-114938");
  });

  it("does not import Node modules unavailable in the Caido QuickJS backend", () => {
    const productionFiles = filesUnder(join(ROOT, "packages/backend/src"))
      .filter((file) => !file.endsWith(".test.ts") && file.endsWith(".ts"));
    for (const file of productionFiles) {
      const content = readFileSync(file, "utf8");
      expect(content, file).not.toMatch(/from ["'](?:ws|tls|node:zlib)["']/);
    }
  });

  it("uses the fflate browser build without the Node module/worker shim", () => {
    const productionFiles = filesUnder(join(ROOT, "packages/backend/src"))
      .filter((file) => !file.endsWith(".test.ts") && file.endsWith(".ts"));
    const fflateImports = productionFiles.flatMap((file) => {
      const content = readFileSync(file, "utf8");
      return [...content.matchAll(/from ["'](fflate[^"']*)["']/g)].map((match) => ({ file, specifier: match[1] }));
    });
    expect(fflateImports.length).toBeGreaterThan(0);
    for (const item of fflateImports) expect(item.specifier, item.file).toBe("fflate/browser");
  });

  it("validates imports in the packaged backend and the exact versioned ZIP", () => {
    const bundle = readFileSync(join(ROOT, "dist/plugin_package/backend/index.js"), "utf8");
    expect(bundle).not.toMatch(/createRequire|worker_threads|from ["'](?:module|ws|tls|node:zlib)["']/);
    const specifiers = [...bundle.matchAll(/from ["']([^"']+)["']/g)].map((match) => match[1]);
    // The Caido QuickJS backend has no Node builtins; a correct bundle has zero external imports.
    const allowed = new Set<string>([]);
    for (const specifier of specifiers) expect(specifier, `unsupported bundle import: ${specifier}`).toBeOneOf([...allowed]);

    const versionedPath = join(ROOT, "dist/offensia-scanner-v3.1.1.zip");
    const manifest = JSON.parse(execFileSync("unzip", ["-p", versionedPath, "manifest.json"], { encoding: "utf8" }));
    expect(manifest.version).toBe("3.1.1");
    expect(manifest.author).toMatchObject({
      name: "Renato Borbolla",
      email: "borbolla@simulacaoadversarial.com",
      url: "https://renatoborbolla.com",
    });
    // No JAR/class file, runner source or lab content may enter the plugin package.
    const entries = execFileSync("unzip", ["-Z1", versionedPath], { encoding: "utf8" })
      .split("\n")
      .filter((entry) => entry.length > 0);
    for (const entry of entries) {
      expect(entry).not.toMatch(/\.(?:jar|class|java)$/i);
      expect(entry.startsWith("lab/")).toBe(false);
    }
    expect(readFileSync(versionedPath).toString("base64")).toBe(readFileSync(join(ROOT, "dist/plugin_package.zip")).toString("base64"));
  });

  it("does not include JARs, evidence, tokens or target identifiers", () => {
    const sourceFiles = filesUnder(join(ROOT, "packages").replace(`${ROOT}/`, ""))
      .filter((file) => !file.endsWith(".test.ts"));
    expect(sourceFiles.some((file) => file.endsWith(".jar"))).toBe(false);
    const content = sourceFiles.map((file) => readFileSync(file, "utf8")).join("\n");
    expect(content).not.toMatch(/bradesco|jif\.bar|DED-589169/i);
    expect(content).not.toMatch(/BEGIN (?:RSA|OPENSSH|PRIVATE) KEY/i);
    expect(content).not.toMatch(/47bb8761-e40b-42c2-8c98-a448f492df70\.dnshook\.site/);
  });
});
