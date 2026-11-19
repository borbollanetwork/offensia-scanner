package com.offensia.burp.checks;

import burp.api.montoya.core.ByteArray;
import burp.api.montoya.http.Http;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.http.message.responses.HttpResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.insertionpoint.AuditInsertionPoint;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.ActiveScanCheck;

import java.util.List;

/**
 * Boolean-based blind SQL injection: a TRUE condition reproduces the baseline
 * response while a FALSE condition diverges. Conservative — both quote and
 * numeric contexts must agree, so it stays tentative and low-noise.
 */
public class BooleanSqliCheck implements ActiveScanCheck {

    private record Pair(String truePayload, String falsePayload) {}

    @Override
    public String checkName() {
        return "OffensIA boolean-based blind SQL injection";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        String base = insertionPoint.baseValue();
        List<Pair> pairs = List.of(
                new Pair(base + "' AND '1'='1", base + "' AND '1'='2"),
                new Pair(base + "\" AND \"1\"=\"1", base + "\" AND \"1\"=\"2"),
                new Pair(base + " AND 1=1", base + " AND 1=2"));

        Integer baselineLen = lengthOf(send(http, insertionPoint, base));
        if (baselineLen == null) return AuditResult.auditResult(List.of());

        for (Pair pair : pairs) {
            HttpRequestResponse trueRr = send(http, insertionPoint, pair.truePayload());
            HttpRequestResponse falseRr = send(http, insertionPoint, pair.falsePayload());
            Integer trueLen = lengthOf(trueRr);
            Integer falseLen = lengthOf(falseRr);
            if (trueLen == null || falseLen == null) continue;

            boolean trueMatchesBaseline = similar(trueLen, baselineLen);
            boolean falseDiffers = !similar(trueLen, falseLen) && Math.abs(trueLen - falseLen) > 24;
            if (trueMatchesBaseline && falseDiffers) {
                AuditIssue issue = AuditIssue.auditIssue(
                        "SQL injection (boolean-based blind) in " + insertionPoint.name(),
                        "A TRUE condition (`" + pair.truePayload() + "`, " + trueLen + " bytes) reproduced the baseline ("
                                + baselineLen + " bytes) while the matching FALSE condition (`" + pair.falsePayload()
                                + "`, " + falseLen + " bytes) diverged — consistent with boolean-based blind SQL injection.",
                        "Use parameterised queries / prepared statements; never concatenate user input into SQL.",
                        baseRequestResponse.request().url(),
                        AuditIssueSeverity.HIGH, AuditIssueConfidence.TENTATIVE,
                        "Controllable true/false response differential via an injected SQL condition.", null,
                        AuditIssueSeverity.HIGH, trueRr, falseRr);
                return AuditResult.auditResult(issue);
            }
        }
        return AuditResult.auditResult(List.of());
    }

    private HttpRequestResponse send(Http http, AuditInsertionPoint insertionPoint, String value) {
        return http.sendRequest(insertionPoint.buildHttpRequestWithPayload(ByteArray.byteArray(value)));
    }

    private static Integer lengthOf(HttpRequestResponse rr) {
        HttpResponse response = rr.response();
        if (response == null) return null;
        String body = response.bodyToString();
        return body == null ? 0 : body.length();
    }

    private static boolean similar(int a, int b) {
        int max = Math.max(a, b);
        if (max == 0) return true;
        return (double) Math.abs(a - b) / max <= 0.02;
    }
}
