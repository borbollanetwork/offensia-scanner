import { Severity, type Finding } from "engine";

import { createDifferentialCheck, type DifferentialInput } from "../_shared/differential";
import { createOobCheck } from "../_shared/oob-check";
import { INJECTION_FAMILIES } from "../../payloads/families/injection";
import { Tags } from "../tags";

const payloadFamily = (id: string) => INJECTION_FAMILIES.find((family) => family.id === id)!;

export const CORE_CHECK_IDS = [
  "ssrf-detection", "xxe-detection", "time-based-multi-sqli", "command-injection-advanced",
  "ssti-advanced", "insecure-deserialization", "nosql-injection", "ldap-injection",
  "xpath-injection", "ssi-injection", "path-traversal-advanced", "fail-open",
] as const;

function result(input: DifferentialInput, name: string, description: string, severity: Severity, validationStatus: Finding["validationStatus"]): Finding {
  return {
    name,
    description,
    severity,
    validationStatus,
    correlation: { requestID: input.requestID, locations: [] },
  };
}

function authDifferential(input: DifferentialInput, family: string): Finding | undefined {
  const success = /"(?:authenticated|success|isAdmin|role)"\s*:\s*(?:true|"admin")/i.test(input.body) && !/"(?:authenticated|success|isAdmin|role)"\s*:\s*(?:true|"admin")/i.test(input.baselineBody);
  if (success) {
    return result(input,`${family} authorization differential in parameter '${input.param.name}'`, `A privileged response appeared only after the probe. Negative control: original value did not produce the privileged response.`, Severity.HIGH, "validated");
  }
  const parserError = /MongoError|CastError|NamingException|XPathException|InvalidClassException|unserialize\(\)|UnpicklingError/i;
  if (parserError.test(input.body) && !parserError.test(input.baselineBody)) {
    return result(input,`${family} parser signal in parameter '${input.param.name}'`, `A parser-specific error appeared only after the probe. This is a candidate, not validation of exploitation.`, Severity.LOW, "suspected");
  }
  return undefined;
}

export const ssrfOobCheck = createSsrfOobCheck();

export function createSsrfOobCheck(providerFactory?: Parameters<typeof createOobCheck>[1]) {
  return createOobCheck({
    id: "ssrf-detection",
    name: "Server-Side Request Forgery (OOB)",
    description: "Confirms SSRF only through a unique OOB interaction",
    tags: [Tags.SSRF],
    severity: Severity.HIGH,
    payload: (host) => `http://${host}/`,
    oracle: "A unique callback host was resolved after the probe, confirming a server-side request.",
  }, providerFactory);
}

export const xxeDetection = createDifferentialCheck({
  id: "xxe-detection",
  name: "XML External Entity expansion",
  description: "Detects entity expansion with an inert marker before any external entity test",
  tags: [Tags.XXE],
  severities: [Severity.HIGH],
  payloads: [`<?xml version="1.0"?><!DOCTYPE r [<!ENTITY x "§MARK">]><r>&x;</r>`],
  evaluate: (input) => input.body.includes(input.marker) && !input.baselineBody.includes(input.marker)
    ? result(input,`XXE entity expansion in parameter '${input.param.name}'`, `The marker was expanded by the XML parser instead of returned literally.`, Severity.HIGH, "validated")
    : undefined,
});

export const sqliTimeCheck = createDifferentialCheck({
  id: "time-based-multi-sqli",
  name: "Time-Based Blind SQL Injection",
  description: "Requires dose-response delay above the measured baseline",
  tags: [Tags.SQLI],
  severities: [Severity.HIGH],
  payloads: ["' OR SLEEP(0)--", "' OR SLEEP(5)--", "' OR SLEEP(10)--"],
  family: payloadFamily("sqli-time"),
  evaluate: (input) => !input.payload.includes("SLEEP(0)") && input.timeDelta >= (input.context.config.motor?.timingThresholdMs ?? 4500)
    ? result(input,`Time-based blind SQL injection in parameter '${input.param.name}'`, `The response exceeded the baseline by ${input.timeDelta}ms, above the configured threshold.`, Severity.HIGH, "validated")
    : undefined,
});

export const commandInjectionAdvanced = createOobCheck({
  id: "command-injection-advanced",
  name: "OS Command Injection (OOB)",
  description: "Confirms command execution through a unique OOB lookup",
  tags: [Tags.COMMAND_EXECUTION, Tags.RCE],
  severity: Severity.CRITICAL,
  payload: (host) => `; nslookup ${host}`,
  oracle: "A unique DNS lookup followed the command separator, confirming command execution.",
});

export const sstiCheck = createDifferentialCheck({
  id: "ssti-advanced",
  name: "Server-Side Template Injection",
  description: "Distinguishes template evaluation from literal reflection",
  tags: [Tags.SSTI],
  severities: [Severity.HIGH],
  payloads: ["{{1337*1331}}"],
  family: payloadFamily("ssti"),
  evaluate: (input) => input.body.includes("1779547") && !input.body.includes("{{1337*1331}}") && !input.baselineBody.includes("1779547")
    ? result(input,`SSTI in parameter '${input.param.name}'`, `The expression was calculated by the server instead of returned literally.`, Severity.HIGH, "validated")
    : undefined,
});

export const insecureDeserialization = createDifferentialCheck({
  id: "insecure-deserialization",
  name: "Deserialization parser differential",
  description: "Treats serialization markers and parser errors as candidates until an OOB gadget proves more",
  tags: [Tags.DESERIALIZATION],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["AAAA_CORRUPT_SERIALIZED"],
  evaluate: (input) => authDifferential(input, "Deserialization"),
});

export const nosqlCheck = createDifferentialCheck({
  id: "nosql-injection",
  name: "NoSQL Injection",
  description: "Uses operator and type differentials with a false control",
  tags: [Tags.NOSQL],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["{\"$ne\":null}"],
  family: payloadFamily("nosql"),
  evaluate: (input) => authDifferential(input, "NoSQL"),
});

export const ldapInjection = createDifferentialCheck({
  id: "ldap-injection",
  name: "LDAP Injection",
  description: "Detects logical LDAP differentials instead of parser errors alone",
  tags: [Tags.LDAP],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["' or '1'='1"],
  evaluate: (input) => authDifferential(input, "LDAP"),
});

export const xpathInjection = createDifferentialCheck({
  id: "xpath-injection",
  name: "XPath Injection",
  description: "Detects logical XPath differentials instead of parser errors alone",
  tags: [Tags.XPATH],
  severities: [Severity.LOW, Severity.HIGH],
  payloads: ["' or '1'='1"],
  evaluate: (input) => authDifferential(input, "XPath"),
});

export const ssiInjection = createDifferentialCheck({
  id: "ssi-injection",
  name: "Server-Side Includes Injection",
  description: "Requires evaluated SSI marker output instead of payload reflection",
  tags: [Tags.SSI],
  severities: [Severity.HIGH],
  payloads: ["<!--#echo var=\"§MARK\"-->"],
  evaluate: (input) => input.body.includes(input.marker) && !input.body.includes("<!--#echo") && !input.baselineBody.includes(input.marker)
    ? result(input,`SSI evaluation in parameter '${input.param.name}'`, `The marker was produced by SSI evaluation rather than literal reflection.`, Severity.HIGH, "validated")
    : undefined,
});

export const pathTraversalAdvanced = createDifferentialCheck({
  id: "path-traversal-advanced",
  name: "Path Traversal canary",
  description: "Uses only a synthetic canary to prove path escape in lab",
  tags: [Tags.INPUT_VALIDATION],
  severities: [Severity.HIGH],
  payloads: ["../../../§MARK"],
  family: payloadFamily("traversal"),
  verify: (input) => input.body.includes(input.marker) && !input.baselineBody.includes(input.marker)
    ? result(input,`Path traversal canary in parameter '${input.param.name}'`, `A synthetic canary outside the intended directory was returned. No target file is read by this check.`, Severity.HIGH, "validated")
    : undefined,
});

export const failOpenCheck = createDifferentialCheck({
  id: "fail-open",
  name: "Exceptional Conditions and Fail-open",
  description: "Detects authorization changes caused by duplicate keys or malformed input",
  tags: [Tags.ERROR_HANDLING],
  severities: [Severity.HIGH],
  payloads: ["{\"role\":\"user\",\"role\":\"admin\"}"],
  evaluate: (input) => authDifferential(input, "Fail-open"),
});
