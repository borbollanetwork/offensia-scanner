import { defineCheck, done, Severity, type Finding } from "engine";

import { createDifferentialCheck, type DifferentialInput } from "../_shared/differential";
import { createHeaderDifferentialCheck } from "../_shared/header-check";
import { RawHttpClient } from "../../services/protocol/raw-http";
import { bytesToUtf8, utf8ToBytes } from "../../utils/bytes";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

function result(input: DifferentialInput | { requestID: string }, name: string, description: string, severity: Severity, validationStatus: Finding["validationStatus"]): Finding {
  return { name, description, severity, validationStatus, correlation: { requestID: input.requestID, locations: [] } };
}

export const cachePoisoning = createHeaderDifferentialCheck({
  id: "cache-poisoning",
  name: "Web Cache Poisoning and Deception",
  description: "Requires a poisoned response in a clean request after a cache hit",
  tags: [Tags.WEB_CACHE],
  severities: [Severity.HIGH],
  headers: { "X-Forwarded-Host": "§MARK" },
  path: "/cache/§MARK.css",
  evaluate: (input) => input.cleanBody.includes("poisoned") && input.cleanBody === input.probeBody && (input.getHeader("X-Cache")?.join(" ").toLowerCase().includes("hit") ?? false)
    ? result(input,"Web cache poisoning confirmed", "The clean request received the poisoned response after a cache hit. Cache buster is required in production.", Severity.HIGH, "validated")
    : undefined,
});

export const crlfInjection = createDifferentialCheck({
  id: "crlf-injection",
  name: "CRLF and Response Header Injection",
  description: "Requires a new raw response header instead of reflected input",
  tags: [Tags.CRLF],
  severities: [Severity.HIGH],
  payloads: ["%0d%0aX-Injected:§MARK"],
  evaluate: (input) => (input.getHeader("X-Injected")?.length ?? 0) > 0
    ? result(input,"CRLF response header injection", `The response contains a new X-Injected header.`, Severity.HIGH, "validated")
    : undefined,
});

export const prototypePollution = createDifferentialCheck({
  id: "prototype-pollution",
  name: "Prototype Pollution",
  description: "Requires a ghost property or safe gadget after the probe",
  tags: [Tags.PROTOTYPE_POLLUTION],
  severities: [Severity.HIGH],
  payloads: ["{\"__proto__\":{\"polluted\":true}}"],
  verify: (input) => input.body.includes("\"polluted\":true") && !input.baselineBody.includes("\"polluted\":true")
    ? result(input,"Prototype pollution confirmed", "A property that was not present in the baseline appeared after the probe.", Severity.HIGH, "validated")
    : undefined,
});

export function desyncOracle(input: { baseline: string; ambiguous: string; lab: boolean }): boolean {
  return input.lab && input.baseline !== input.ambiguous && input.ambiguous.includes("SMUGGLED");
}

export const httpSmuggling = defineCheck<{ response: string }>(({ step }) => {
  step("rawDesync", async (state, context) => {
    if (!context.config.motor?.lab.enabled || !context.config.motor.lab.allowRawDesync) return done({ state });
    const client = new RawHttpClient(context.config.motor.lab, [context.target.request.getHost()]);
    const host = context.target.request.getHost();
    const port = context.target.request.getPort();
    const tls = context.target.request.getTls();
    const baseline = await client.sendRaw({
      host, port, tls, timeoutMs: 2000,
      bytes: utf8ToBytes(`GET / HTTP/1.1\r\nHost: ${host}\r\nContent-Length: 0\r\n\r\n`),
    });
    const ambiguous = await client.sendRaw({
      host, port, tls, timeoutMs: 2000,
      bytes: utf8ToBytes(`POST / HTTP/1.1\r\nHost: ${host}\r\nContent-Length: 4\r\nTransfer-Encoding: chunked\r\n\r\n1\r\nZ\r\nQ`),
    });
    const finding = desyncOracle({ baseline: bytesToUtf8(baseline), ambiguous: bytesToUtf8(ambiguous), lab: true })
      ? result({ requestID: context.target.request.getId() },"HTTP request smuggling parser differential", "Front-end and back-end responses differ for the ambiguous request in lab.", Severity.CRITICAL, "validated")
      : undefined;
    return done({ findings: finding ? [finding] : undefined, state: { response: bytesToUtf8(ambiguous) } });
  });

  return {
    metadata: {
      id: "http-smuggling",
      name: "HTTP Request Smuggling / Desync",
      description: "Detects parser differentials using exact raw HTTP only in lab",
      type: "active",
      tags: [Tags.HTTP_SMUGGLING],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 2, maxRequests: 2 },
      requiredCapabilities: ["raw-socket", "lab"],
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    initState: () => ({ response: "" }),
  };
});
