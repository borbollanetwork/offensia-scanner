package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;

/** Server-side includes injection: a malformed SSI directive is processed. */
public class SsiInjectionCheck extends AbstractInBandCheck {
    // Apache mod_include emits this on a malformed/processed directive.
    private static final String SSI_ERROR = "an error occurred while processing this directive";
    private static final String MARKER = "OFFENSIA_SSI_7331";

    @Override
    public String checkName() {
        return "OffensIA server-side includes (SSI) injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(
                baseValue + "<!--#invalid-" + MARKER + " -->",
                baseValue + "<!--#echo var=\"DATE_LOCAL\" -->",
                baseValue + "<!--#printenv -->");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        String body = body(rr);
        // The payload text itself must not be what we match on.
        if (body.contains(SSI_ERROR) && !payload.contains(SSI_ERROR)) {
            return "A server-side include directive (`" + payload + "`) was processed — the response contains the SSI "
                    + "processing error, confirming SSI injection.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "Server-side includes (SSI) injection";
    }

    @Override
    protected String remediation() {
        return "Disable SSI where not required; HTML-encode user input and never place it in SSI-parsed output.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }
}
