import { defineCheck, done, type Finding, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

/**
 * Passive Java deserialization watcher (merged from the Deser Watch plugin).
 * Flags likely serialized-object entry points: RichFaces resources, JSF view
 * state fields, and Base64/magic-byte Java serialized streams. Passive only —
 * no OOB/DNS confirmation probes are sent.
 */

const RICHFACES = /\/faces\/a4j_[0-9.]+\//i;
const JSF_FIELD = /\b(jsf_tree_64|jsf_state_64|javax\.faces\.ViewState)\b/i;
const JAVA_B64 = /\brO0AB[A-Za-z0-9+/=]{8,}/; // base64 of AC ED 00 05
const JAVA_HEX = /\baced0005[0-9a-f]{8,}/i;
const VIEWSTATE_STATEFUL = /name="javax\.faces\.ViewState"[^>]*value="(?!stateless)[^"]+"/i;

export default defineCheck(({ step }) => {
  step("inspect", (state, context) => {
    const { request, response } = context.target;
    const url = request.getUrl();
    const reqBody = request.getBody()?.toText() ?? "";
    const respBody = response?.getBody()?.toText() ?? "";
    const haystack = `${url}\n${reqBody}\n${respBody}`;

    const findings: Finding[] = [];
    const add = (name: string, description: string, severity: Severity) => {
      findings.push({
        name,
        description,
        severity,
        correlation: { requestID: request.getId(), locations: [] },
      });
    };

    if (RICHFACES.test(url)) {
      add(
        "RichFaces resource — possible Java deserialization entry point",
        "The URL matches a RichFaces `/faces/a4j_<version>/` resource. These endpoints historically deserialize attacker-controlled state (CVE-2013-2165 / CVE-2018-14667). **Candidate, not confirmed** — verify the resource deserializes the `do`/`DATA` parameter.",
        Severity.MEDIUM,
      );
    }

    if (JSF_FIELD.test(haystack) || VIEWSTATE_STATEFUL.test(respBody)) {
      add(
        "JSF serialized ViewState observed",
        "A JSF view-state field (`jsf_tree_64`/`jsf_state_64`/`javax.faces.ViewState`) is present. If the state is GZIP/Base64 and not encrypted/MAC'd, it may deserialize attacker input. **Candidate, not confirmed** — check that state is stateful and lacks integrity protection.",
        Severity.MEDIUM,
      );
    }

    if (JAVA_B64.test(haystack) || JAVA_HEX.test(haystack)) {
      add(
        "Java serialized object stream disclosed",
        "A Java serialized stream magic marker (`AC ED 00 05`, base64 `rO0AB`) appears in the request or response. Serialized objects crossing a trust boundary are a deserialization risk. **Candidate, not confirmed** — confirm the sink deserializes untrusted input.",
        Severity.HIGH,
      );
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "java-deser-watch",
      name: "Java Deserialization Watch (RichFaces / JSF / stream)",
      description:
        "Passively flags Java deserialization entry points: RichFaces resources, JSF view state, and Base64/magic-byte serialized streams",
      type: "passive",
      tags: [Tags.DESERIALIZATION, Tags.RCE, Tags.FRAMEWORK, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: { minRequests: 0, maxRequests: 0 },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({}),
  };
});
