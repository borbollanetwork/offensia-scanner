# Java4Shell Safe Validation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add passive Java4Shell exposure assessment to OffensIA Scanner 3.1.1 and a separate local bounded OOB-write runner with vulnerable/mitigated controls.

**Architecture:** Implement source-first in `/home/borbolla/Documents/Caido` using the 3.0.6 monorepo. A pure TypeScript analyzer feeds a zero-request Caido check; a standalone Java/Bash runner under `lab/java4shell/` performs only local bounded validation. Import the verified 3.1.1 tree into `/Kimi/projetos/offensia-scanner-github` while preserving the 2.0.1 bundle.

**Tech Stack:** TypeScript 5.8.3, Vitest 3.2.3, Caido SDK/QuickJS, Java 17+, Bash, pnpm 9.15.0.

**Spec:** `docs/superpowers/specs/2026-11-18-java4shell-safe-validation-design.md`

## Global Constraints

- Delivery version is `3.1.1`; preserve Renato Borbolla, `borbolla@simulacaoadversarial.com` and `https://renatoborbolla.com`.
- Backend production code must contain no Node builtin, `Buffer`, `process`, spawn, raw socket or external bundle import.
- No RCE, shell, command execution, heap grooming/leak, remote trigger, OOB callback, persistence or target-data collection.
- The passive check sends zero requests; the runner accepts no URL/host or arbitrary payload and downloads no runtime.
- No new product dependency and no public target. Do not edit `docs/ACTIVE-SCAN-PLAYBOOK.md`.
- No commit, push or merge. Each task ends with tests and a local diff checkpoint.
- `SOURCE_ROOT` means `/home/borbolla/Documents/Caido`; `GITHUB_ROOT` means `/Kimi/projetos/offensia-scanner-github`.

## Review Focus

- Oversized/malformed JSON, duplicate parameters and huge cookies must be capped without throwing or copying secrets: Task 2, steps 1 and 4.
- Application-server banners, patched JDKs and vendor backports must not become a high-severity JDK match: Task 2, steps 1 and 4.
- Authorization, query, form, JSON and cookie evidence must be redacted in every finding: Task 2, steps 1 and 4.
- Missing Java, non-AVX-512 hardware, patched runtime, timeout and divergent A/B output must remain inconclusive or control-failed, never safe/RCE: Task 3, steps 1 and 4.
- A weaker completion result must not overwrite validated/suspected coverage, and existing checks must retain default negative completion: Task 1, steps 1 and 4.
- Rebuilding can remove the versioned ZIP; the final package must be recopied and the complete suite rerun against that exact ZIP: Task 4, step 4.

---

### Task 1: Typed coverage uncertainty

**Files:**
- Modify: `SOURCE_ROOT/packages/shared/src/motor.ts:4-12`
- Modify: `SOURCE_ROOT/packages/shared/src/check.ts:10-22`
- Modify: `SOURCE_ROOT/packages/backend/src/stores/coverage.ts`
- Modify: `SOURCE_ROOT/packages/backend/src/api/index.ts:200-209`
- Modify: `SOURCE_ROOT/packages/backend/src/index.ts:96-143`
- Test: `SOURCE_ROOT/packages/backend/src/stores/coverage.test.ts`

**Interfaces:**
- Consumes: existing `CoverageRecord`, `Finding["validationStatus"]` and `ChecksStore` metadata.
- Produces: `CheckMetadata.completionCoverage?: "tested_negative" | "inconclusive" | "not-applicable"`; `CoverageStore.recordCompletion(checkID: string, targetRequestID: string, status?: "tested_negative" | "inconclusive" | "not-applicable"): void`.

- [ ] **Step 1: Write the failing coverage tests**

Create tests proving: default `recordCompletion("x", "req")` is `tested_negative`; explicit `inconclusive` and `not-applicable` round-trip through `get`; `recordFinding(..., "inconclusive")` remains inconclusive; validated/suspected cells are not overwritten by weaker completion; low-confidence cells expose nonempty `revisitWhen`.

- [ ] **Step 2: Run the focused test and confirm failure**

Run: `rtk corepack pnpm@9.15.0 exec vitest run packages/backend/src/stores/coverage.test.ts`
Expected: FAIL because `recordCompletion` and inconclusive coverage do not exist.

- [ ] **Step 3: Implement completion coverage without changing existing defaults**

Add `inconclusive` to `CoverageStatus`, add optional `completionCoverage` to `CheckMetadata`, and implement `recordCompletion` with default `tested_negative`. Rank validated/suspected above inconclusive, inconclusive above tested_negative, and not-applicable below evidence-bearing states. Map finding `inconclusive` to coverage `inconclusive`.

In both active and passive `scan:check-finished` handlers, resolve the check's `completionCoverage` from `ChecksStore.get().getMetadata()` and call `recordCompletion`; omitting the property must preserve current behavior.

- [ ] **Step 4: Run focused and regression tests**

Run: `rtk corepack pnpm@9.15.0 exec vitest run packages/backend/src/stores/coverage.test.ts packages/backend/src/api/motor.test.ts packages/shared/src/motor.test.ts packages/frontend/src/motor-config.test.ts`
Expected: PASS; validated/suspected precedence and old defaults remain intact.

- [ ] **Step 5: Review the checkpoint**

Run: `rtk git diff --check` in the GitHub branch only after import; at this stage inspect the named source files for unintended edits. Do not commit.

### Task 2: Passive Java4Shell analyzer and Caido adapter

**Files:**
- Create: `SOURCE_ROOT/packages/backend/src/checks/java4shell-exposure/surface.ts`
- Create: `SOURCE_ROOT/packages/backend/src/checks/java4shell-exposure/surface.test.ts`
- Create: `SOURCE_ROOT/packages/backend/src/checks/java4shell-exposure/index.ts`
- Modify: `SOURCE_ROOT/packages/backend/src/checks/index.ts`
- Modify: `SOURCE_ROOT/packages/backend/src/package-validation.test.ts:9-21`
- Modify: `SOURCE_ROOT/COVERAGE.md`

**Interfaces:**
- Consumes: Task 1 `completionCoverage`; existing `defineCheck`, `done`, `Finding`, `Severity`, `keyStrategy` and request/response getters.
- Produces: `analyzeJava4Shell(input: Java4ShellInput): Java4ShellAssessment`, where input contains URL/query/content-type, Authorization/Cookie/Server/X-Powered-By values and request/response bodies; assessment contains `status: "not-applicable" | "inconclusive" | "suspected"`, redacted surface descriptors, Java evidence, optional exact runtime and summary.

- [ ] **Step 1: Write failing analyzer fixtures**

Use a `base` fixture with `https://app.example.test/login`, Java response evidence and no secrets reused between tests. Assert:

```ts
expect(analyzeJava4Shell({ ...base, responseBody: "", server: [], xPoweredBy: [], authorization: ["Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="] }).status).toBe("not-applicable");
expect(analyzeJava4Shell({ ...base, authorization: ["Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="], server: ["Apache-Coyote/1.1"] }).status).toBe("inconclusive");
expect(analyzeJava4Shell({ ...base, authorization: ["Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="], responseBody: "java.runtime.version=21.0.13" }).status).toBe("suspected");
expect(analyzeJava4Shell({ ...base, authorization: ["Basic QWxhZGRpbjpvcGVuIHNlc2FtZQ=="], responseBody: "java.runtime.version=21.0.13.1" }).status).toBe("not-applicable");
```

Add fixtures for SAML/query/form/JSON/cookie, malformed and >1 MiB bodies, >100 parameters, duplicate keys and non-Java Base64. Assert caps do not throw and no assessment/finding string contains `QWxhZGRpbjpvcGVuIHNlc2FtZQ==`, `open sesame`, a cookie value or a query value. Assert application-server versions never populate `runtimeVersion`.

- [ ] **Step 2: Run analyzer tests and confirm failure**

Run: `rtk corepack pnpm@9.15.0 exec vitest run packages/backend/src/checks/java4shell-exposure/surface.test.ts`
Expected: FAIL because the module does not exist.

- [ ] **Step 3: Implement the bounded pure analyzer**

Parse at most 1 MiB per body and 100 parameters per location. Treat Basic/SAML and canonical Base64-like fields as surfaces only; do not decode or retain values. Require independent Java evidence plus a surface before an inconclusive assessment. Use exact runtime evidence only for an explicit Java runtime version; fixed builds return not-applicable, while unknown CPU/JIT/intrinsics prevent stronger states. Catch parser errors and return a bounded assessment.

- [ ] **Step 4: Add the zero-request check and registration tests**

Implement metadata ID `java4shell-exposure`, type passive, tags `RCE`, `FRAMEWORK`, `INFORMATION_DISCLOSURE`, severities MEDIUM/HIGH, zero requests and `completionCoverage: "not-applicable"`. Map inconclusive to MEDIUM + `validationStatus: "inconclusive"`; suspected to HIGH + `validationStatus: "suspected"` and the exact phrase `Applicable, exploitation unconfirmed`. Dedupe by host/port/path plus sorted surface kinds.

Extend tests to execute the check with a mocked target and an SDK whose `requests.send` throws; assert no send occurs, no finding is validated/exploitable, descriptions list missing CPU/JIT/sink preconditions and repeated surfaces dedupe. Register the check exactly once and document its limits.

- [ ] **Step 5: Run all check and package registry tests**

Run: `rtk corepack pnpm@9.15.0 exec vitest run packages/backend/src/checks/java4shell-exposure packages/backend/src/package-validation.test.ts`
Expected: analyzer/adapter tests PASS; package test may fail only on the not-yet-bumped version/artifact assertions, which Task 4 owns.

- [ ] **Step 6: Review the checkpoint**

Inspect the new files and registry diff for network calls, secrets, unbounded loops or unintended changes. Do not commit.

### Task 3: Local bounded A/B runner

**Files:**
- Create: `SOURCE_ROOT/lab/java4shell/Base64BoundedProbe.java`
- Create: `SOURCE_ROOT/lab/java4shell/run.sh`
- Create: `SOURCE_ROOT/lab/java4shell/README.md`
- Test: `SOURCE_ROOT/lab/java4shell/runner-contract.test.ts`

**Interfaces:**
- Consumes: operator-provided `JAVA_BIN`; no output from Tasks 1–2.
- Produces: JSONL probe fields `schema`, `mode`, `runtime`, `arch`, `status`, `changed`, `first`, `last`, `limitations`; probe exits `0` reproduced, `2` not reproduced, `3` error. Runner exits `0` only for reproduced normal run + clean mitigation, `2` inconclusive, `3` environment/usage error, `4` control failure.

- [ ] **Step 1: Write the failing static safety contract**

Read both source files and assert: destination `new byte[4096]`; sentinel and exact 62-byte oracle; two separate runs and `-XX:-UseBASE64Intrinsics`; timeout and private temporary directory; no `Runtime.getRuntime`, `ProcessBuilder`, `Unsafe`, reflection, socket/HTTP client, `curl`, `wget`, runtime download or arbitrary command argument. Assert runner documentation defines inconclusive/control_failed and never equates non-reproduction with safety.

- [ ] **Step 2: Run the contract and confirm failure**

Run: `rtk corepack pnpm@9.15.0 exec vitest run lab/java4shell/runner-contract.test.ts`
Expected: FAIL because runner files are absent.

- [ ] **Step 3: Implement the Java probe and Bash A/B runner**

Use the documented Java-major trigger shape, valid-only warmup and a single malformed decode into the oversized sentinel array. Emit only bounded measurements and runtime metadata. `run.sh` uses `JAVA_BIN`, fixed source path, one attempt per mode, timeout and cleanup of its own new temporary directory; it does not accept target or payload arguments.

- [ ] **Step 4: Verify syntax, compilation and available local A/B evidence**

Run: `rtk bash -n lab/java4shell/run.sh && rtk corepack pnpm@9.15.0 exec vitest run lab/java4shell/runner-contract.test.ts`
Expected: PASS.

If `javac` is installed, compile to a new temporary directory and expect success. If `JAVA_BIN` is explicitly available, execute `run.sh` once: normal reproduction plus zero-change mitigation returns `0`; unsupported/patched hardware returns `2` with inconclusive JSON; any control divergence returns `4`. Do not download Java or emulate AVX-512.

- [ ] **Step 5: Review cleanup and output**

Confirm no class/JAR remains in the source tree, no socket was opened and JSON contains no host target, command, leaked bytes or RCE/shell success claim. Do not commit.

### Task 4: Version 3.1.1, documentation and exact ZIP

**Files:**
- Modify: `SOURCE_ROOT/package.json`
- Modify: `SOURCE_ROOT/caido.config.ts`
- Modify: `SOURCE_ROOT/packages/frontend/src/motor-config.ts:3`
- Modify: `SOURCE_ROOT/packages/backend/src/package-validation.test.ts`
- Modify: `SOURCE_ROOT/README.md`, `CHANGELOG.md`, `COVERAGE.md`, `SCANNER-ARCHITECTURE.md`
- Create: `SOURCE_ROOT/docs/JAVA4SHELL.md`
- Create: `SOURCE_ROOT/dist/offensia-scanner-v3.1.1.zip`

**Interfaces:**
- Consumes: all previous tasks and existing build/package gates.
- Produces: validated 3.1.1 source and ZIP, documentation and SHA-256 for GitHub import.

- [ ] **Step 1: Change version/artifact tests to 3.1.1 and confirm failure**

Update only the expected version and versioned ZIP name in `package-validation.test.ts`; add assertions that frontend `VERSION` is `3.1.1`, the new check is documented and no JAR/class is packaged. Run the test and expect FAIL against the old manifest/version.

- [ ] **Step 2: Implement version and documentation changes**

Bump root config/package/frontend to `3.1.1`. Document passive states, local runner operation, primary sources, detection/mitigation, zero-request behavior and limitations. Add the 3.1.1 changelog entry without rewriting historical postmortems. Preserve the banner and author fields. Do not edit the active-scan playbook.

- [ ] **Step 3: Run typecheck and lint**

Run: `rtk corepack pnpm@9.15.0 -r typecheck && rtk corepack pnpm@9.15.0 exec eslint packages/*/src`
Expected: PASS with no fixes or warnings introduced by this feature.

- [ ] **Step 4: Build, restore the versioned ZIP and run the complete suite**

Run: `rtk corepack pnpm@9.15.0 run build && rtk cp dist/plugin_package.zip dist/offensia-scanner-v3.1.1.zip && rtk corepack pnpm@9.15.0 exec vitest run`
Expected: PASS. If a prior versioned ZIP was removed by build, do not reuse it; copy the newly built package as shown and rerun the entire suite.

- [ ] **Step 5: Verify backend and artifact integrity**

Confirm no external imports in `packages/backend/dist/index.js`; inspect manifest version/authorship; compare both ZIPs byte-for-byte and record `sha256sum dist/offensia-scanner-v3.1.1.zip dist/plugin_package.zip`. Confirm no JAR, class, token, target evidence or runner executable entered the plugin ZIP. Without a new Caido installation, record `runtime não validado`.

### Task 5: Import verified source into the GitHub branch

**Files:**
- Preserve: `GITHUB_ROOT/backend/`, `frontend/`, `manifest.json`, `README.md` under `GITHUB_ROOT/legacy/v2.0.1/`
- Preserve: `GITHUB_ROOT/dist/offensia-scanner-v2.0.1.zip`
- Import: verified 3.1.1 monorepo, `lab/java4shell/`, docs and ZIP into `GITHUB_ROOT`
- Keep: `GITHUB_ROOT/docs/superpowers/specs/2026-11-18-java4shell-safe-validation-design.md` and this plan

**Interfaces:**
- Consumes: Task 4 exact source/ZIP and the existing branch `feature/java4shell-safe-validation`.
- Produces: reviewable source-first GitHub working tree with both baselines preserved; no commit or push.

- [ ] **Step 1: Preserve the 2.0.1 compiled baseline**

Create `legacy/v2.0.1/` and move only the old root backend, frontend, manifest and README there. Keep the original 2.0.1 ZIP in `dist/`; verify moved files against `main` with hashes. Do not move or overwrite the approved spec/plan.

- [ ] **Step 2: Import only declared source-first paths**

Copy package/config/lock/workspace files, `packages/`, `lab/java4shell/`, root README/CHANGELOG/COVERAGE/architecture and `docs/JAVA4SHELL.md` from `SOURCE_ROOT`. Merge `.gitignore` without discarding existing rules. Copy the validated 3.1.1 ZIP; do not bulk-copy node_modules, logs, Issue evidence, temporary research, old dist archives or local environment files.

- [ ] **Step 3: Revalidate from the GitHub working tree**

Run `rtk corepack pnpm@9.15.0 install --frozen-lockfile`, then repeat Task 4 steps 3–5 in `GITHUB_ROOT`. Expected: all tests and gates PASS against the GitHub copy; ZIP hash matches the source delivery exactly.

- [ ] **Step 4: Produce the final review artifact**

Run `rtk git diff --check`, `rtk git status --short` and `rtk git diff --stat`. Verify legacy hashes, absence of secrets/binaries/research clones and preservation of the playbook. Report version, SHA-256, tests, local runner result and `runtime não validado` unless a separately authorized Caido test proved otherwise. Stop without commit or push and request review.
