package com.offensia.burp.checks;

import burp.api.montoya.core.ByteArray;
import burp.api.montoya.http.Http;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.insertionpoint.AuditInsertionPoint;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.ActiveScanCheck;

import java.util.List;

/**
 * Base for in-band active checks: send each payload at the insertion point and
 * raise an issue on the first response that matches {@link #detect}. Keeps every
 * concrete check to its payloads and its oracle.
 */
abstract class AbstractInBandCheck implements ActiveScanCheck {

    protected abstract List<String> payloads(String baseValue);

    /** Return the evidence detail when the response confirms the issue, else null. */
    protected abstract String detect(HttpRequestResponse requestResponse, String payload);

    protected abstract String issueName();

    protected abstract String remediation();

    protected abstract AuditIssueSeverity severity();

    protected AuditIssueConfidence confidence() {
        return AuditIssueConfidence.FIRM;
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        for (String payload : payloads(insertionPoint.baseValue())) {
            HttpRequestResponse result =
                    http.sendRequest(insertionPoint.buildHttpRequestWithPayload(ByteArray.byteArray(payload)));
            if (result.response() == null) continue;
            String evidence = detect(result, payload);
            if (evidence != null) {
                AuditIssue issue = AuditIssue.auditIssue(
                        issueName() + " in " + insertionPoint.name(),
                        evidence,
                        remediation(),
                        baseRequestResponse.request().url(),
                        severity(), confidence(),
                        "Reported by OffensIA Scanner for Burp (active).", null,
                        severity(), result);
                return AuditResult.auditResult(issue);
            }
        }
        return AuditResult.auditResult(List.of());
    }

    protected static String body(HttpRequestResponse requestResponse) {
        String value = requestResponse.response().bodyToString();
        return value == null ? "" : value;
    }
}
