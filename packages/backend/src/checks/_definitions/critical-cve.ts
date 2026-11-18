import { defineCheck, done, Severity, type Finding, type RuntimeContext } from "engine";

import { compareVersions } from "../../services/advisories";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

/**
 * Detection-only checks for critical memory-corruption CVEs.
 *
 * These flaws (Java4Shell CVE-2026-114938, the nginx2root cluster) are heap
 * overflows / use-after-free bugs. The ONLY active trigger is to corrupt memory
 * and crash the service, which is a destructive denial-of-service. This plugin
 * never does that. We fingerprint the exposed version/stack and report a
 * candidate so an operator can confirm the build out-of-band. Detection is the
 * finding; exploitation is deliberately not attempted.
 */

function bodyAndHeaders(context: RuntimeContext): { body: string; server: string; poweredBy: string; via: string } {
  const response = context.target.response;
  const body = response?.getBody()?.toText() ?? "";
  const server = response?.getHeader("server")?.[0] ?? "";
  const poweredBy = response?.getHeader("x-powered-by")?.[0] ?? "";
  const via = response?.getHeader("via")?.[0] ?? "";
  return { body, server, poweredBy, via };
}

// ---------------------------------------------------------------------------
// Java4Shell — CVE-2026-114938 (OpenJDK Base64 AVX-512 heap overflow)
// ---------------------------------------------------------------------------

const JAVA4SHELL_FIXED_BUILDS = "17.0.21.1, 21.0.13.1, 25.0.5.1, 27.0.1.1";

const JVM_SIGNALS: Array<{ re: RegExp; what: string }> = [
  { re: /x-jenkins/i, what: "Jenkins (X-Jenkins header)" },
  { re: /atlassian|x-auserid|x-arequestid|jira|confluence/i, what: "Atlassian Jira/Confluence" },
  { re: /keycloak|kc-/i, what: "Keycloak" },
  { re: /jfrog|artifactory/i, what: "JFrog Artifactory" },
  { re: /pingfederate|pf-/i, what: "PingFederate" },
  { re: /apache-coyote|tomcat/i, what: "Apache Tomcat (servlet container)" },
  { re: /jetty/i, what: "Eclipse Jetty (servlet container)" },
  { re: /wildfly|jboss|undertow/i, what: "WildFly/JBoss" },
  { re: /\bservlet\b|jsessionid|\.jsp\b|\.jsf\b|\.do\b|\.faces\b/i, what: "Java servlet stack" },
];

export const java4shellDetection = defineCheck(({ step }) => {
  step("fingerprint", (state, context) => {
    const { body, server, poweredBy, via } = bodyAndHeaders(context);
    const haystack = `${server}\n${poweredBy}\n${via}\n${body.slice(0, 20000)}`;

    const matched = JVM_SIGNALS.find((signal) => signal.re.test(haystack));
    if (matched === undefined) return done({ state });

    const finding: Finding = {
      name: "Java4Shell (CVE-2026-114938) exposure candidate",
      description:
        `A Java/JVM-backed stack was fingerprinted: **${matched.what}**.\n\n` +
        `CVE-2026-114938 ("Java4Shell") is a heap memory-corruption flaw in the OpenJDK Base64 decoder's ` +
        `AVX-512 assembly path. A malformed padded tail writes past the output buffer. On x86-64 CPUs with ` +
        `AVX-512 VBMI it may allow remote, unauthenticated RCE; elsewhere it typically only crashes the JVM. ` +
        `Java 8/11 and ARM64 are not affected.\n\n` +
        `**Why this is a candidate, not a confirmation:** the vulnerable artefact is the JDK *build number*, ` +
        `which is not disclosed over HTTP, and the CPU feature (AVX-512 VBMI) cannot be observed remotely. ` +
        `This plugin does **not** send the overflow payload because the only active trigger is to corrupt ` +
        `memory / crash the JVM (a destructive DoS).\n\n` +
        `**Confirm locally:** \`java -version\` and check the build against the fixed builds ` +
        `(${JAVA4SHELL_FIXED_BUILDS}).\n` +
        `**Mitigation:** patch to a fixed build, or start the JVM with \`-XX:-UseBASE64Intrinsics\`.`,
      severity: Severity.LOW,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] },
    };
    return done({ findings: [finding], state });
  });

  return {
    metadata: {
      id: "java4shell-detection",
      name: "Java4Shell (CVE-2026-114938)",
      description:
        "Fingerprints JVM-backed stacks potentially exposed to the OpenJDK Base64 heap overflow (detection only; no DoS trigger).",
      type: "passive",
      tags: [Tags.RCE, Tags.MEMORY_CORRUPTION, Tags.SUPPLY_CHAIN, Tags.FRAMEWORK],
      severities: [Severity.LOW],
      aggressivity: { minRequests: 0, maxRequests: 0 },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
  };
});

// ---------------------------------------------------------------------------
// nginx2root — CVE-2026-123007 et al. (nginx memory-corruption cluster)
// ---------------------------------------------------------------------------

const NGINX2ROOT = {
  introduced: "1.9.5",
  lastAffected: "1.31.8",
  fixed: "1.31.9",
  cves: "CVE-2026-123007 (HTTP/2 integer overflow / OOB write), CVE-2026-123633 (HTTP/2 UAF), CVE-2026-121810 (HTTP/3 UAF), CVE-2026-123634 (resolver+mirror UAF), CVE-2026-113425 (mail proxy UAF)",
};

export const nginx2rootDetection = defineCheck(({ step }) => {
  step("fingerprint", (state, context) => {
    const server = context.target.response?.getHeader("server")?.[0] ?? "";
    const match = /nginx\/(\d+\.\d+\.\d+)/i.exec(server);
    if (match === null) return done({ state });
    const version = match[1]!;

    // Fixed upstream in 1.31.9, and backported to the 1.30.x stable branch at
    // 1.30.7 (per the published local triage). Everything from 1.9.5 up that is
    // not one of those patched builds is a candidate.
    const introduced = compareVersions(version, NGINX2ROOT.introduced) >= 0;
    const mainlineFixed = compareVersions(version, NGINX2ROOT.fixed) >= 0;
    const stableBackportFixed = /^1\.30\./.test(version) && compareVersions(version, "1.30.7") >= 0;
    if (!introduced || mainlineFixed || stableBackportFixed) return done({ state });

    const h2 = (context.target.response?.getHeader("x-firefox-spdy")?.[0] ?? "").length > 0;
    const altSvc = context.target.response?.getHeader("alt-svc")?.[0] ?? "";
    const h3Hint = /h3/i.test(altSvc);

    const finding: Finding = {
      name: `nginx2root memory-corruption candidate (nginx ${version})`,
      description:
        `The \`Server\` header advertises **nginx/${version}**, which falls inside the nginx2root affected ` +
        `range **${NGINX2ROOT.introduced}–${NGINX2ROOT.lastAffected}** (fixed in **${NGINX2ROOT.fixed}**).\n\n` +
        `These are unauthenticated memory-corruption flaws (one integer-overflow out-of-bounds write plus ` +
        `several use-after-free bugs) chained in the published research with a Linux kernel SCTP UAF for root:\n` +
        `${NGINX2ROOT.cves}\n\n` +
        `**Preconditions observed remotely:** ` +
        `${h3Hint ? "HTTP/3 advertised via Alt-Svc (relevant to CVE-2026-121810). " : ""}` +
        `${h2 ? "HTTP/2 indicated. " : "HTTP/2 negotiation (ALPN h2) should be checked separately. "}` +
        `The resolver/mirror and mail-proxy flaws depend on server-side config not visible remotely.\n\n` +
        `**Why this is a candidate, not a confirmation:** distributions backport fixes without changing the ` +
        `version string, and this plugin does **not** send the corruption payloads (the only active trigger ` +
        `crashes nginx — a destructive DoS).\n\n` +
        `**Confirm locally:** \`nginx -v\` / \`nginx -V\`; verify against the distro security advisory. ` +
        `**Mitigation:** upgrade to ${NGINX2ROOT.fixed} (or the 1.30.x stable backport ≥ 1.30.7) and restart ` +
        `(reload does not replace the binary); disabling HTTP/2 blocks CVE-2026-123007 and CVE-2026-123633 only.`,
      severity: Severity.MEDIUM,
      validationStatus: "suspected",
      correlation: { requestID: context.target.request.getId(), locations: [] },
    };
    return done({ findings: [finding], state });
  });

  return {
    metadata: {
      id: "nginx2root-detection",
      name: "nginx2root (CVE-2026-123007 cluster)",
      description:
        "Flags nginx versions within the nginx2root affected range via the Server banner (detection only; no DoS trigger).",
      type: "passive",
      tags: [Tags.RCE, Tags.MEMORY_CORRUPTION, Tags.INFRASTRUCTURE, Tags.OUTDATED_COMPONENT],
      severities: [Severity.MEDIUM],
      aggressivity: { minRequests: 0, maxRequests: 0 },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
  };
});
