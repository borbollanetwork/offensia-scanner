import { defineCheck, done, Severity } from "engine";

import { Tags } from "../tags";

type Marker = { format: string; section: string; evidence: string };

function decodedJavaStream(candidate: string): boolean {
  try {
    const normalized = candidate.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return decoded.length >= 5 && decoded.charCodeAt(0) === 0xac && decoded.charCodeAt(1) === 0xed
      && decoded.charCodeAt(2) === 0x00 && decoded.charCodeAt(3) === 0x05
      && [0x70, 0x73, 0x74, 0x75, 0x76, 0x7c, 0x7e].includes(decoded.charCodeAt(4));
  } catch {
    return false;
  }
}

export function detectSerializedData(bytes: Uint8Array | undefined, text: string, section: string): Marker[] {
  const found: Marker[] = [];
  const raw = bytes?.subarray(0, 1_000_000);
  if (raw && raw.length >= 5 && raw[0] === 0xac && raw[1] === 0xed && raw[2] === 0x00 && raw[3] === 0x05
    && [0x70, 0x73, 0x74, 0x75, 0x76, 0x7c, 0x7e].includes(raw[4] ?? -1)) {
    found.push({ format: "Java Object Serialization", section, evidence: "AC ED 00 05" });
  }
  if (raw && raw.length >= 2 && raw[0] === 0x80 && [2, 3, 4, 5].includes(raw[1] ?? -1)) {
    found.push({ format: "Python pickle", section, evidence: `80 ${raw[1]?.toString(16).padStart(2, "0")}` });
  }
  if (raw && raw.length >= 2 && raw[0] === 0x04 && raw[1] === 0x08) {
    found.push({ format: "Ruby Marshal", section, evidence: "04 08" });
  }
  const sample = text.slice(0, 1_000_000);
  let decodedSample = sample;
  if (sample.includes("%")) {
    try { decodedSample = decodeURIComponent(sample); } catch { /* Malformed URL encoding. */ }
  }
  const javaBase64 = /\brO0AB[A-Za-z0-9+/_-]{8,}={0,2}/g;
  let javaStreamFound = false;
  let candidate: RegExpExecArray | null;
  let examined = 0;
  while ((candidate = javaBase64.exec(decodedSample)) !== null && examined++ < 32) {
    if (decodedJavaStream(candidate[0])) { javaStreamFound = true; break; }
  }
  if (javaStreamFound) {
    found.push({ format: "Java Object Serialization (Base64)", section, evidence: "rO0AB…" });
  }
  if (/\baced0005(?:70|73|74|75|76|7c|7e)[0-9a-f]*\b/i.test(decodedSample)) {
    found.push({ format: "Java Object Serialization (hex)", section, evidence: "aced0005…" });
  }
  if (/\bO:\d+:"[^"\r\n]{1,100}":\d+:\{/.test(sample)) {
    found.push({ format: "PHP serialized object", section, evidence: "O:<length>:<class>:<properties>" });
  }
  if (/\bAAEAAAD[A-Za-z0-9+/]{12,}={0,2}\b/.test(sample)) {
    found.push({ format: ".NET BinaryFormatter candidate (Base64)", section, evidence: "AAEAAAD…" });
  }
  return found;
}

export default defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { request, response } = context.target;
    const requestBody = request.getBody();
    const responseBody = response?.getBody();
    const candidates = [
      ...detectSerializedData(requestBody?.toRaw(), requestBody?.toText() ?? "", "request body"),
      ...detectSerializedData(responseBody?.toRaw(), responseBody?.toText() ?? "", "response body"),
      ...detectSerializedData(undefined, request.getQuery(), "request query"),
      ...detectSerializedData(undefined, (request.getHeader("Cookie") ?? []).join("; "), "Cookie header"),
      ...detectSerializedData(undefined, (response?.getHeader("Set-Cookie") ?? []).join("; "), "Set-Cookie header"),
    ];
    const seen = new Set<string>();
    const findings = candidates.filter((marker) => {
      const key = `${marker.format}:${marker.section}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 6).map((marker) => ({
      name: `Serialized data marker: ${marker.format}`,
      description: `A ${marker.format} signature was observed in the ${marker.section}. Signature: \`${marker.evidence}\`. This indicates serialized data, not insecure deserialization. Confirm that attacker-controlled input reaches a deserializer before assessing exploitability.`,
      severity: Severity.INFO,
      correlation: { requestID: request.getId(), locations: [] },
    }));
    return done({ state, findings });
  });
  return {
    metadata: {
      id: "serialized-data-marker",
      name: "Serialized Data Marker",
      description: "Passive signatures for Java, PHP, Python, Ruby and .NET serialized data in HTTP messages; no payload mutation",
      type: "passive",
      tags: [Tags.DESERIALIZATION, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 },
    },
    initState: () => ({}),
  };
});
