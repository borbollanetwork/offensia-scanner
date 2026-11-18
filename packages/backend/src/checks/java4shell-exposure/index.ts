import { defineCheck, done, type Finding, type ScanTarget, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";
import { analyzeJava4Shell, type Java4ShellInput } from "./surface";

/**
 * Java4Shell (CVE-2026-114938) exposure — passive, zero-request check.
 *
 * The only active trigger for this heap overflow is a malformed Base64 tail
 * that corrupts JVM memory / crashes the process (a destructive DoS), and the
 * decisive preconditions (JDK build, AVX-512 VBMI CPU, Base64 intrinsics/JIT
 * state, a reachable decode sink) are not remotely provable. This check
 * therefore sends no requests and never marks evidence validated or
 * exploitable: it maps redacted Base64 input surfaces plus Java evidence and
 * reports at most a "suspected" finding for operator confirmation.
 */

const MISSING_PRECONDITIONS =
  "Missing preconditions: the exact JDK build is only inferred, the CPU feature (AVX-512 VBMI) cannot be " +
  "observed remotely, the JIT/intrinsics state (`-XX:-UseBASE64Intrinsics`) is unknown, and no Base64-decoding " +
  "sink on attacker-controlled input has been confirmed.";

function buildInput(target: ScanTarget): Java4ShellInput {
  const { request, response } = target;
  return {
    url: request.getUrl(),
    query: request.getQuery(),
    contentType: request.getHeader("content-type")?.[0] ?? "",
    authorization: request.getHeader("authorization") ?? [],
    cookie: request.getHeader("cookie") ?? [],
    server: response?.getHeader("server") ?? [],
    xPoweredBy: response?.getHeader("x-powered-by") ?? [],
    requestBody: request.getBody()?.toText() ?? "",
    responseBody: response?.getBody()?.toText() ?? "",
  };
}

const baseKey = keyStrategy().withHost().withPort().withPath().build();

export default defineCheck(({ step }) => {
  step("assess", (state, context) => {
    const { request } = context.target;
    const assessment = analyzeJava4Shell(buildInput(context.target));
    if (assessment.status === "not-applicable") return done({ state });

    const suspected = assessment.status === "suspected";
    const surfaceKinds = [...new Set(assessment.surfaces.map((surface) => surface.kind))].sort();
    const runtime =
      assessment.runtimeVersion !== undefined
        ? ` Disclosed exact Java runtime: **${assessment.runtimeVersion}**.`
        : " No exact Java runtime version was disclosed.";

    const finding: Finding = {
      name: suspected
        ? "Java4Shell (CVE-2026-114938) exposure suspected"
        : "Java4Shell (CVE-2026-114938) exposure inconclusive",
      description:
        `Passive, zero-request assessment of Java4Shell (CVE-2026-114938) exposure.\n\n` +
        `${assessment.summary}\n\n` +
        `**Java evidence:** ${assessment.javaEvidence.join("; ")}.\n` +
        `**Base64 input surfaces (values redacted):** ${surfaceKinds.join(", ")}.${runtime}\n\n` +
        (suspected ? "Applicable, exploitation unconfirmed. " : "") +
        `${MISSING_PRECONDITIONS} This check sent no requests and cannot mark this evidence validated or exploitable. ` +
        `Confirm locally with \`java -version\` against the fixed builds (17.0.21.1, 21.0.13.1, 25.0.5.1, 27.0.1.1); ` +
        `mitigate by patching or starting the JVM with \`-XX:-UseBASE64Intrinsics\`.`,
      severity: suspected ? Severity.HIGH : Severity.MEDIUM,
      validationStatus: suspected ? "suspected" : "inconclusive",
      correlation: { requestID: request.getId(), locations: [] },
    };
    return done({ findings: [finding], state });
  });

  return {
    metadata: {
      id: "java4shell-exposure",
      name: "Java4Shell (CVE-2026-114938) exposure surface",
      description:
        "Passive Java4Shell exposure assessment: redacted Base64 input surfaces plus Java evidence; sends zero requests and never triggers the overflow",
      type: "passive",
      tags: [Tags.RCE, Tags.FRAMEWORK, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM, Severity.HIGH],
      aggressivity: { minRequests: 0, maxRequests: 0 },
      completionCoverage: "not-applicable",
    },
    // Dedupe on the endpoint plus the sorted set of observed surface kinds.
    dedupeKey: (target) =>
      `${baseKey(target)}::${analyzeJava4Shell(buildInput(target)).surfaces
        .map((surface) => surface.kind)
        .sort()
        .join(",")}`,
    initState: () => ({}),
    when: () => true,
  };
});
