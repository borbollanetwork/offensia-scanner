package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;

/** Server-side template injection: a distinctive arithmetic payload evaluated server-side. */
public class SstiCheck extends AbstractInBandCheck {
    // 31337 * 2 = 62674 — distinctive enough to avoid most coincidences.
    private static final String PRODUCT = "62674";

    @Override
    public String checkName() {
        return "OffensIA server-side template injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of("${31337*2}", "{{31337*2}}", "#{31337*2}", "<%= 31337*2 %>", "{31337*2}", "*{31337*2}");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        String body = body(rr);
        if (body.contains(PRODUCT) && !payload.contains(PRODUCT)) {
            return "A template expression was evaluated server-side: the payload `" + payload
                    + "` produced `" + PRODUCT + "` in the response, indicating server-side template injection.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "Server-side template injection";
    }

    @Override
    protected String remediation() {
        return "Never render user input as a template; use a sandboxed/logic-less template engine and context-aware escaping.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }

    @Override
    protected AuditIssueConfidence confidence() {
        return AuditIssueConfidence.FIRM;
    }
}
