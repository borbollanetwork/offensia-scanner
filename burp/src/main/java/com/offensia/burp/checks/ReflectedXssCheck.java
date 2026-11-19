package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;

/** Reflected XSS: a unique HTML-breaking marker is reflected unencoded. */
public class ReflectedXssCheck extends AbstractInBandCheck {

    @Override
    public String checkName() {
        return "OffensIA reflected XSS";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        String marker = "oxss" + Integer.toHexString(new java.util.Random().nextInt());
        // The marker encodes the breaking sequence so detect() can recover it.
        return List.of("\"'><" + marker + ">", "\"'><" + marker + " x=1>", "javascript:" + marker);
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        // Recover the unique marker from the payload and look for it reflected
        // with its angle brackets intact (i.e. not HTML-encoded).
        int start = payload.indexOf("oxss");
        if (start < 0) return null;
        int end = payload.indexOf('>', start);
        if (end < 0) end = payload.length();
        String marker = payload.substring(start, end).split("[ >]")[0];
        String body = body(rr);
        if (body.contains("<" + marker + ">") || body.contains("<" + marker + " ")) {
            return "A unique marker was reflected unencoded with its `<`/`>` intact (`" + marker
                    + "`), so injected HTML/JavaScript executes in the response context — reflected XSS.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "Reflected cross-site scripting";
    }

    @Override
    protected String remediation() {
        return "Context-aware output encoding for all reflected input; a strict Content-Security-Policy as defence in depth.";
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
