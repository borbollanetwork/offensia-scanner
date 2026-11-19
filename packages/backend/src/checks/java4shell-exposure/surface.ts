/**
 * Bounded, pure analyzer for Java4Shell (CVE-2026-114938) exposure.
 *
 * CVE-2026-114938 is a heap memory-corruption flaw in the OpenJDK Base64
 * decoder's AVX-512 assembly path. Exploitation requires a vulnerable JDK
 * build, an AVX-512 VBMI-capable CPU, enabled Base64 intrinsics/JIT, and a
 * Base64-decoding sink on attacker-controlled input. None of that can be
 * confirmed over HTTP without triggering the overflow (a destructive DoS), so
 * this analyzer only maps redacted input surfaces and Java evidence. It never
 * decodes, retains, or returns Base64/credential values: surfaces are kinds
 * and field names only. Parsing is capped at 1 MiB per body and 100
 * parameters per location; any parser error yields a bounded assessment.
 */

export const JAVA4SHELL_MAX_BODY_LENGTH = 1024 * 1024;
export const JAVA4SHELL_MAX_PARAMETERS = 100;

// Fixed builds published for CVE-2026-114938. Java 8/11 are not affected
// (the vulnerable AVX-512 path does not exist there); ARM64 is unaffected.
const FIXED_BUILDS: Record<number, number[]> = {
  17: [17, 0, 21, 1],
  21: [21, 0, 13, 1],
  25: [25, 0, 5, 1],
  27: [27, 0, 1, 1],
};
const UNAFFECTED_MAJORS = new Set([8, 11]);

export type Java4ShellSurfaceKind =
  | "authorization-basic"
  | "cookie"
  | "query-parameter"
  | "form-parameter"
  | "json-field"
  | "saml";

export type Java4ShellSurface = {
  kind: Java4ShellSurfaceKind;
  /** Field/cookie/parameter name — never the value. */
  name?: string;
};

export type Java4ShellInput = {
  url: string;
  query?: string;
  contentType?: string;
  authorization?: string[];
  cookie?: string[];
  server?: string[];
  xPoweredBy?: string[];
  requestBody?: string;
  responseBody?: string;
};

export type Java4ShellStatus = "not-applicable" | "inconclusive" | "suspected";

export type Java4ShellAssessment = {
  status: Java4ShellStatus;
  surfaces: Java4ShellSurface[];
  javaEvidence: string[];
  runtimeVersion?: string;
  summary: string;
};

const BASE64ISH = /^[A-Za-z0-9+/]{12,}={0,2}$/;
const BASIC_AUTH = /^\s*Basic\s+([A-Za-z0-9+/]{4,}={0,2})\s*$/i;
const SAML_FIELD = /^saml(?:request|response)$/i;
const RUNTIME_VERSION = /java(?:\.runtime)?\.version\s*[=:]\s*"?([0-9][0-9A-Za-z._+-]*)/i;

const JAVA_BANNER_SIGNALS: Array<{ re: RegExp; what: string }> = [
  { re: /apache-coyote|tomcat/i, what: "Apache Tomcat/Coyote servlet container banner" },
  { re: /jetty/i, what: "Eclipse Jetty servlet container banner" },
  { re: /wildfly|jboss|undertow/i, what: "WildFly/JBoss/Undertow banner" },
  { re: /weblogic|websphere|glassfish|payara/i, what: "Java EE application server banner" },
  { re: /grizzly/i, what: "Grizzly (Java NIO) banner" },
  { re: /\bservlet\b|\bjsp\b/i, what: "Java Servlet/JSP banner" },
];

const JAVA_BODY_SIGNALS: Array<{ re: RegExp; what: string }> = [
  { re: /jakarta\.servlet|javax\.servlet/i, what: "Java Servlet API in body" },
  { re: /org\.apache\.(?:catalina|tomcat|jasper)/i, what: "Tomcat internals in body" },
  { re: /java\.lang\.[A-Za-z]+(?:Exception|Error)/, what: "Java exception in body" },
  { re: /\bat\s+[A-Za-z_$][\w.$]*\([\w$]+\.java:\d+\)/, what: "Java stack frame in body" },
];

function capBody(body: string | undefined): string {
  return (body ?? "").slice(0, JAVA4SHELL_MAX_BODY_LENGTH);
}

function addSurface(surfaces: Java4ShellSurface[], keys: Set<string>, surface: Java4ShellSurface): void {
  const key = `${surface.kind}:${surface.name ?? ""}`;
  if (keys.has(key)) return;
  keys.add(key);
  surfaces.push(surface);
}

function collectPairs(encoded: string): Array<[string, string]> {
  const pairs: Array<[string, string]> = [];
  const params = new URLSearchParams(encoded);
  for (const [name, value] of params) {
    if (pairs.length >= JAVA4SHELL_MAX_PARAMETERS) break;
    pairs.push([name, value]);
  }
  return pairs;
}

function collectFromPairs(
  surfaces: Java4ShellSurface[],
  keys: Set<string>,
  pairs: Array<[string, string]>,
  kind: Java4ShellSurfaceKind,
): void {
  for (const [name, value] of pairs) {
    if (SAML_FIELD.test(name)) {
      addSurface(surfaces, keys, { kind: "saml", name });
    } else if (BASE64ISH.test(value)) {
      addSurface(surfaces, keys, { kind, name });
    }
  }
}

function collectJsonSurfaces(
  surfaces: Java4ShellSurface[],
  keys: Set<string>,
  body: string,
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return;
  const entries: Array<[string, unknown]> = [];
  for (const [name, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (entries.length >= JAVA4SHELL_MAX_PARAMETERS) break;
    entries.push([name, value]);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      for (const [nestedName, nestedValue] of Object.entries(value as Record<string, unknown>)) {
        if (entries.length >= JAVA4SHELL_MAX_PARAMETERS) break;
        entries.push([`${name}.${nestedName}`, nestedValue]);
      }
    }
  }
  for (const [name, value] of entries) {
    if (SAML_FIELD.test(name.split(".").pop() ?? name)) {
      addSurface(surfaces, keys, { kind: "saml", name });
    } else if (typeof value === "string" && BASE64ISH.test(value)) {
      addSurface(surfaces, keys, { kind: "json-field", name });
    }
  }
}

function collectSurfaces(input: Java4ShellInput): Java4ShellSurface[] {
  const surfaces: Java4ShellSurface[] = [];
  const keys = new Set<string>();

  for (const header of input.authorization ?? []) {
    if (BASIC_AUTH.test(header)) addSurface(surfaces, keys, { kind: "authorization-basic" });
  }

  let cookieCount = 0;
  for (const header of input.cookie ?? []) {
    for (const part of header.split(";")) {
      if (cookieCount >= JAVA4SHELL_MAX_PARAMETERS) break;
      const separator = part.indexOf("=");
      if (separator < 0) continue;
      const name = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (name.length === 0) continue;
      cookieCount++;
      if (BASE64ISH.test(value)) addSurface(surfaces, keys, { kind: "cookie", name });
    }
  }

  const query = (input.query ?? "").slice(0, JAVA4SHELL_MAX_BODY_LENGTH);
  if (query.length > 0) collectFromPairs(surfaces, keys, collectPairs(query), "query-parameter");

  const contentType = (input.contentType ?? "").toLowerCase();
  const requestBody = capBody(input.requestBody);
  if (requestBody.length > 0) {
    if (contentType.includes("application/x-www-form-urlencoded")) {
      collectFromPairs(surfaces, keys, collectPairs(requestBody), "form-parameter");
    } else if (contentType.includes("json")) {
      collectJsonSurfaces(surfaces, keys, requestBody);
    }
  }

  return surfaces;
}

function collectJavaEvidence(input: Java4ShellInput): string[] {
  const evidence: string[] = [];
  const banners = [...(input.server ?? []), ...(input.xPoweredBy ?? [])].join("\n");
  for (const signal of JAVA_BANNER_SIGNALS) {
    if (signal.re.test(banners)) evidence.push(signal.what);
  }
  const responseBody = capBody(input.responseBody);
  for (const signal of JAVA_BODY_SIGNALS) {
    if (signal.re.test(responseBody)) evidence.push(signal.what);
  }
  return evidence;
}

type RuntimeVerdict = "affected" | "fixed" | "unaffected" | "unknown";

function parseRuntime(body: string): { version: string; verdict: RuntimeVerdict } | undefined {
  const match = RUNTIME_VERSION.exec(body);
  if (match === null) return undefined;
  const version = match[1]!;
  const segments = version.split(/[._+-]/).map((segment) => {
    const digits = /^(\d+)/.exec(segment);
    return digits === null ? 0 : Number(digits[1]);
  });
  const major = segments[0] === 1 && segments[1] !== undefined ? segments[1] : segments[0];
  if (major === undefined) return { version, verdict: "unknown" };
  if (UNAFFECTED_MAJORS.has(major)) return { version, verdict: "unaffected" };
  const fixed = FIXED_BUILDS[major];
  if (fixed === undefined) return { version, verdict: "unknown" };
  for (let index = 0; index < fixed.length; index++) {
    const current = segments[index] ?? 0;
    const target = fixed[index]!;
    if (current < target) return { version, verdict: "affected" };
    if (current > target) return { version, verdict: "fixed" };
  }
  return { version, verdict: "fixed" };
}

function boundedAssessment(summary: string): Java4ShellAssessment {
  return { status: "not-applicable", surfaces: [], javaEvidence: [], summary };
}

export function analyzeJava4Shell(input: Java4ShellInput): Java4ShellAssessment {
  try {
    const surfaces = collectSurfaces(input);
    const javaEvidence = collectJavaEvidence(input);
    const runtime = parseRuntime(capBody(input.responseBody));

    if (runtime !== undefined && (runtime.verdict === "fixed" || runtime.verdict === "unaffected")) {
      return {
        status: "not-applicable",
        surfaces,
        javaEvidence,
        runtimeVersion: runtime.version,
        summary: `Exact Java runtime ${runtime.version} is ${runtime.verdict === "fixed" ? "a fixed build" : "an unaffected release line"} for CVE-2026-114938.`,
      };
    }

    if (runtime !== undefined && runtime.verdict === "affected" && surfaces.length > 0) {
      return {
        status: "suspected",
        surfaces,
        javaEvidence,
        runtimeVersion: runtime.version,
        summary:
          `Exact Java runtime ${runtime.version} is inside the CVE-2026-114938 affected range and Base64-decoding ` +
          `input surfaces are present; CPU feature, JIT/intrinsics state and sink reachability remain unverified.`,
      };
    }

    // A disclosed exact runtime on an untracked release line (e.g. an EOL
    // non-LTS major) is itself Java evidence; without it, a silent JVM would
    // produce a false negative here.
    if (runtime !== undefined && runtime.verdict === "unknown") {
      javaEvidence.push("Exact Java runtime disclosed on an untracked release line (affected status undetermined)");
    }

    if (javaEvidence.length > 0 && surfaces.length > 0) {
      return {
        status: "inconclusive",
        surfaces,
        javaEvidence,
        runtimeVersion: runtime?.version,
        summary:
          runtime !== undefined
            ? `Exact Java runtime ${runtime.version} is disclosed, but its release line is outside the tracked ` +
              `CVE-2026-114938 affected/fixed build map; applicability is undetermined and Base64-decoding input ` +
              `surfaces are present.`
            : "Java evidence and Base64-decoding input surfaces coexist, but no exact Java runtime version was " +
              "disclosed; the CVE-2026-114938 applicability of the build cannot be determined remotely.",
      };
    }

    const summary =
      surfaces.length === 0
        ? "No Base64-decoding input surface observed."
        : "Base64-decoding input surfaces exist but no independent Java evidence was observed.";
    return { status: "not-applicable", surfaces, javaEvidence, runtimeVersion: runtime?.version, summary };
  } catch {
    return boundedAssessment("Parser error while assessing input; assessment bounded to not-applicable.");
  }
}
