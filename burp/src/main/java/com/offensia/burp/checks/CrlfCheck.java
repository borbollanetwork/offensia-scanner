package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;

/** CRLF / response header injection: a smuggled header appears in the response. */
public class CrlfCheck extends AbstractInBandCheck {
    private static final String MARKER_HEADER = "Offensia-CRLF";
    private static final String MARKER_VALUE = "injected";

    @Override
    public String checkName() {
        return "OffensIA CRLF / header injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        String inject = MARKER_HEADER + ": " + MARKER_VALUE;
        return List.of(
                baseValue + "%0d%0a" + MARKER_HEADER + ":%20" + MARKER_VALUE,
                baseValue + "\r\n" + inject,
                baseValue + "%0d%0a%0d%0a" + inject,
                baseValue + "%E5%98%8A%E5%98%8D" + MARKER_HEADER + ":%20" + MARKER_VALUE);
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        String value = rr.response().headerValue(MARKER_HEADER);
        if (value != null && value.trim().equalsIgnoreCase(MARKER_VALUE)) {
            return "The payload `" + payload + "` injected a `" + MARKER_HEADER
                    + "` response header, confirming CRLF / HTTP response header injection.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "CRLF (HTTP response header) injection";
    }

    @Override
    protected String remediation() {
        return "Strip CR/LF from values placed into response headers; use framework APIs that encode header values.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.MEDIUM;
    }
}
