import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

// Static safety contract for the bounded local Java4Shell A/B runner.
// Node builtins are used here only to read the lab sources; this file never
// executes the probe, the runner, or any network/process behavior.

const LAB_DIR = fileURLToPath(new URL(".", import.meta.url));
const PROBE_PATH = join(LAB_DIR, "Base64BoundedProbe.java");
const RUNNER_PATH = join(LAB_DIR, "run.sh");
const README_PATH = join(LAB_DIR, "README.md");

function read(path: string): string {
  expect(existsSync(path), `expected ${path} to exist`).toBe(true);
  return readFileSync(path, "utf8");
}

const FORBIDDEN_TOKENS = [
  "Runtime.getRuntime",
  "ProcessBuilder",
  "Unsafe",
  "Class.forName",
  "java.lang.reflect",
  "getDeclaredField",
  "getDeclaredMethod",
  "setAccessible",
  "MethodHandles",
  "java.net",
  "Socket",
  "HttpClient",
  "URLConnection",
  "java.nio.file",
  "FileOutputStream",
  "FileWriter",
  "curl",
  "wget",
] as const;

describe("lab/java4shell file presence", () => {
  it("contains the probe, runner and README", () => {
    expect(existsSync(PROBE_PATH)).toBe(true);
    expect(existsSync(RUNNER_PATH)).toBe(true);
    expect(existsSync(README_PATH)).toBe(true);
  });
});

describe("Base64BoundedProbe.java static safety contract", () => {
  it("allocates the exact 4096-byte destination and fills it with a sentinel", () => {
    const source = read(PROBE_PATH);
    expect(source).toContain("new byte[4096]");
    expect(source).toMatch(/SENTINEL\s*=\s*\(byte\)\s*0x5a/);
    expect(source).toMatch(/Arrays\.fill\(destination,\s*SENTINEL\)/);
  });

  it("implements the exact 62-byte oracle after the expected logical output", () => {
    const source = read(PROBE_PATH);
    expect(source).toMatch(/EXPECTED_CHANGED\s*=\s*62/);
    expect(source).toMatch(/oracleStart\s*=\s*expectedOutput\s*\+\s*2/);
    expect(source).toMatch(/oracleStart\s*\+\s*EXPECTED_CHANGED\s*-\s*1/);
    expect(source).toContain("changed == EXPECTED_CHANGED");
    expect(source).toContain("first == oracleStart");
  });

  it("validates prefix integrity and classifies unexpected write shapes explicitly", () => {
    const source = read(PROBE_PATH);
    expect(source).toContain("firstPrefixMismatch");
    expect(source).toContain("prefix-contamination");
    expect(source).toContain('"unexpected"');
    expect(source).toContain("overrun-beyond-64-byte-window");
    expect(source).toContain("partial-oracle-window");
    expect(source).toMatch(/last\s*>\s*oracleLastExpected/);
  });

  it("uses the documented Java-major trigger shape (128 for 17, 64 otherwise)", () => {
    const source = read(PROBE_PATH);
    expect(source).toMatch(/major\s*==\s*17\s*\?\s*128\s*:\s*64/);
    expect(source).toContain("java.specification.version");
  });

  it("warms up with valid Base64 only and fires a single malformed decode", () => {
    const source = read(PROBE_PATH);
    expect(source).toMatch(/WARMUP_ITERATIONS\s*=\s*200_000/);
    expect(source).toContain("decoder.decode(valid, destination)");
    expect(source.match(/decoder\.decode\(malformed/g)?.length).toBe(1);
    expect(source).toContain("catch (IllegalArgumentException");
  });

  it("emits exactly the bounded JSONL probe fields", () => {
    const source = read(PROBE_PATH);
    for (const field of [
      '\\"schema\\":',
      '\\"mode\\":',
      '\\"runtime\\":',
      '\\"arch\\":',
      '\\"status\\":',
      '\\"changed\\":',
      '\\"first\\":',
      '\\"last\\":',
      '\\"limitations\\":',
    ]) {
      expect(source).toContain(field);
    }
    expect(source).toContain("java4shell-probe/1");
  });

  it("exits 0 reproduced, 2 not reproduced, 3 error", () => {
    const source = read(PROBE_PATH);
    expect(source).toMatch(/EXIT_REPRODUCED\s*=\s*0/);
    expect(source).toMatch(/EXIT_NOT_REPRODUCED\s*=\s*2/);
    expect(source).toMatch(/EXIT_ERROR\s*=\s*3/);
    expect(source).toContain("System.exit(EXIT_REPRODUCED)");
    expect(source).toContain("System.exit(EXIT_NOT_REPRODUCED)");
    expect(source).toContain("System.exit(EXIT_ERROR)");
  });

  it("accepts only the fixed mode labels and never an arbitrary payload", () => {
    const source = read(PROBE_PATH);
    expect(source).toContain("args.length == 1");
    expect(source).toContain('"normal"');
    expect(source).toContain('"mitigated"');
    expect(source).not.toContain("args[1]");
    expect(source).not.toMatch(/decode\(args/);
  });

  it("contains no process, reflection, Unsafe, network or file-write API", () => {
    const source = read(PROBE_PATH);
    for (const token of FORBIDDEN_TOKENS) {
      expect(source, `probe must not contain ${token}`).not.toContain(token);
    }
  });
});

describe("run.sh static safety contract", () => {
  it("rejects every argument and requires an executable JAVA_BIN", () => {
    const source = read(RUNNER_PATH);
    expect(source).toContain('[ "$#" -eq 0 ]');
    expect(source).toContain("JAVA_BIN");
    expect(source).toContain('[ -x "$JAVA_BIN" ]');
  });

  it("uses a fixed source path derived from the script directory", () => {
    const source = read(RUNNER_PATH);
    expect(source).toContain('SOURCE_FILE="$SCRIPT_DIR/Base64BoundedProbe.java"');
    expect(source).not.toContain('"$@"');
  });

  it("runs exactly two separate attempts, normal and mitigated, with the mitigation flag", () => {
    const source = read(RUNNER_PATH);
    expect(source.match(/run_probe normal/g)?.length).toBe(1);
    expect(source.match(/run_probe mitigated/g)?.length).toBe(1);
    expect(source).toContain("-XX:-UseBASE64Intrinsics");
    expect(source).not.toMatch(/\bwhile\b/);
    expect(source).not.toMatch(/\buntil\b/);
    expect(source).not.toContain("retry");
  });

  it("applies a timeout and a private temporary directory with cleanup", () => {
    const source = read(RUNNER_PATH);
    expect(source).toMatch(/PROBE_TIMEOUT_SECONDS=\d+/);
    expect(source).toContain('timeout "$PROBE_TIMEOUT_SECONDS"');
    expect(source).toContain("mktemp -d");
    expect(source).toContain("trap cleanup EXIT");
    expect(source).toContain('rm -rf -- "$WORK_DIR"');
    expect(source).toContain("umask 077");
  });

  it("implements the 0/2/3/4 runner exit-code contract with the documented states", () => {
    const source = read(RUNNER_PATH);
    expect(source).toContain("exit 0");
    expect(source).toContain("exit 2");
    expect(source).toContain("exit 3");
    expect(source).toContain("exit 4");
    expect(source).toContain("vulnerable_behavior_reproduced");
    expect(source).toContain("mitigation_control_passed");
    expect(source).toContain("inconclusive");
    expect(source).toContain("control_failed");
    expect(source).toContain("unexpected-write-shape");
  });

  it("contains no network, download, eval or shell-passthrough behavior", () => {
    const source = read(RUNNER_PATH);
    for (const token of FORBIDDEN_TOKENS) {
      expect(source, `runner must not contain ${token}`).not.toContain(token);
    }
    expect(source).not.toMatch(/https?:\/\//);
    expect(source).not.toMatch(/\bgit\b/);
    expect(source).not.toMatch(/\bssh\b/);
    expect(source).not.toMatch(/\bscp\b/);
    expect(source).not.toMatch(/\bftp\b/);
    expect(source).not.toMatch(/\bnc\b/);
    expect(source).not.toMatch(/\beval\b/);
    expect(source).not.toContain("/dev/tcp");
    expect(source).not.toContain('"$@"');
  });
});

describe("README.md documentation contract", () => {
  it("defines inconclusive and control_failed", () => {
    const doc = read(README_PATH);
    expect(doc).toContain("inconclusive");
    expect(doc).toContain("control_failed");
  });

  it("never equates non-reproduction with safety", () => {
    const doc = read(README_PATH);
    expect(doc).toMatch(/n[aã]o prova que o runtime est[aá] seguro/i);
    expect(doc).toMatch(/not proof of safety/i);
  });

  it("documents JAVA_BIN usage, mitigation flag, prerequisites and cleanup", () => {
    const doc = read(README_PATH);
    expect(doc).toContain("JAVA_BIN");
    expect(doc).toContain("-XX:-UseBASE64Intrinsics");
    expect(doc).toContain("AVX-512");
    expect(doc).toMatch(/cleanup/i);
    expect(doc).not.toMatch(/RCE (demonstrado|comprovado|validado)/);
    expect(doc).not.toMatch(/proves? (the )?(runtime|system|target|host|build) (is )?(safe|not vulnerable)/i);
  });

  it("cites primary sources and the exact 62-byte oracle windows per major", () => {
    const doc = read(README_PATH);
    expect(doc).toContain("CVE-2026-114938");
    expect(doc).toContain("https://calif.io/java4shell");
    expect(doc).toContain("JDK-8268276");
    expect(doc).toContain("JDK-8393212");
    expect(doc).toContain("'A' * 64 + '='");
    expect(doc).toContain("'A' * 128 + '='");
    expect(doc).toContain("[50, 111]");
    expect(doc).toContain("[98, 159]");
  });
});

// Deterministic behavior tests of the runner's classification/exit logic.
// A fixed mock launcher replaces JAVA_BIN and emits synthetic probe JSONL;
// no real probe executes, no memory corruption is triggered, and nothing here
// is a live A/B claim. Real A/B evidence comes only from JAVA_BIN=<real java>.

const MOCK_DIRS: string[] = [];

afterEach(() => {
  while (MOCK_DIRS.length > 0) {
    rmSync(MOCK_DIRS.pop() as string, { recursive: true, force: true });
  }
});

function probeLine(status: string, changed: number, first: number, last: number): string {
  return JSON.stringify({
    schema: "java4shell-probe/1",
    mode: "normal",
    runtime: "0.0.0-mock",
    arch: "amd64",
    status,
    changed,
    first,
    last,
    limitations: ["synthetic-mock-measurement"],
  });
}

interface MockRun {
  line: string;
  rc: number;
}

function writeMockLauncher(normal: MockRun, mitigated: MockRun): string {
  const dir = mkdtempSync(join(tmpdir(), "java4shell-mock-"));
  MOCK_DIRS.push(dir);
  const bin = join(dir, "mock-java");
  const script = [
    "#!/usr/bin/env bash",
    // run.sh passes the fixed mode label as the last argument; nothing else
    // is read, so this launcher cannot execute a payload.
    'mode="${!#}"',
    'if [ "$mode" = "normal" ]; then',
    `  printf '%s\\n' '${normal.line}'`,
    `  exit ${normal.rc}`,
    "fi",
    `printf '%s\\n' '${mitigated.line}'`,
    `exit ${mitigated.rc}`,
    "",
  ].join("\n");
  writeFileSync(bin, script, { mode: 0o755 });
  return bin;
}

function runRunner(javaBin: string): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync("bash", [RUNNER_PATH], {
    env: { ...process.env, JAVA_BIN: javaBin },
    encoding: "utf8",
    timeout: 60_000,
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

const REPRODUCED: MockRun = { line: probeLine("reproduced", 62, 50, 111), rc: 0 };
const CLEAN: MockRun = { line: probeLine("not_reproduced", 0, -1, -1), rc: 2 };

describe("run.sh classification behavior with a fixed mock launcher", () => {
  it("exits 0 when the normal run reproduces and the mitigation stays clean", () => {
    const mock = writeMockLauncher(REPRODUCED, CLEAN);
    const run = runRunner(mock);
    expect(run.status).toBe(0);
    expect(run.stdout).toContain("vulnerable_behavior_reproduced");
    expect(run.stdout).toContain("mitigation_control_passed");
  }, 60_000);

  it("exits 4 when the mitigation diverges after a reproduced normal run", () => {
    const dirty: MockRun = { line: probeLine("not_reproduced", 7, 50, 56), rc: 2 };
    const run = runRunner(writeMockLauncher(REPRODUCED, dirty));
    expect(run.status).toBe(4);
    expect(run.stdout).toContain("control_failed");
    expect(run.stdout).toContain("mitigation-control-dirty");
  }, 60_000);

  it("exits 4 when only the mitigated run reproduces (inverted control)", () => {
    const run = runRunner(writeMockLauncher(CLEAN, REPRODUCED));
    expect(run.status).toBe(4);
    expect(run.stdout).toContain("inverted-control");
  }, 60_000);

  it("exits 4 when the probe emits malformed JSONL", () => {
    const garbage: MockRun = { line: "this is not probe jsonl", rc: 0 };
    const run = runRunner(writeMockLauncher(garbage, CLEAN));
    expect(run.status).toBe(4);
    expect(run.stdout).toContain("invalid-probe-jsonl");
  }, 60_000);

  it("exits 4 when a reproduced claim lacks the exact 62-byte oracle", () => {
    const wrongOracle: MockRun = { line: probeLine("reproduced", 63, 50, 112), rc: 0 };
    const run = runRunner(writeMockLauncher(wrongOracle, CLEAN));
    expect(run.status).toBe(4);
    expect(run.stdout).toContain("oracle-divergence");
  }, 60_000);

  it("exits 4 when the probe reports an unexpected write shape", () => {
    const unexpected: MockRun = { line: probeLine("unexpected", 70, 50, 119), rc: 2 };
    const run = runRunner(writeMockLauncher(unexpected, CLEAN));
    expect(run.status).toBe(4);
    expect(run.stdout).toContain("unexpected-write-shape");
  }, 60_000);

  it("exits 2 inconclusive when neither run reproduces", () => {
    const run = runRunner(writeMockLauncher(CLEAN, CLEAN));
    expect(run.status).toBe(2);
    expect(run.stdout).toContain("inconclusive");
    expect(run.stdout).toContain("behavior-not-reproduced");
  }, 60_000);
});
