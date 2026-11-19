package com.offensia.burp.checks;

import burp.api.montoya.http.Http;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.http.message.requests.HttpRequest;
import burp.api.montoya.http.message.responses.HttpResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.insertionpoint.AuditInsertionPoint;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.ActiveScanCheck;

import java.util.List;

/**
 * Web cache poisoning candidate: an unkeyed forwarding header is reflected into a
 * response that also looks cacheable. Conservative heuristic (needs both), so it
 * is reported tentatively — manual confirmation of the cache key is required.
 */
public class CachePoisoningCheck implements ActiveScanCheck {
    private static final String MARKER = "offensia-cache.example";
    private static final String[] UNKEYED = {"X-Forwarded-Host", "X-Forwarded-Scheme", "X-Host", "X-Original-URL"};

    @Override
    public String checkName() {
        return "OffensIA web cache poisoning (candidate)";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        HttpRequest base = baseRequestResponse.request();
        for (String header : UNKEYED) {
            HttpRequestResponse rr = http.sendRequest(base.withAddedHeader(header, MARKER));
            HttpResponse response = rr.response();
            if (response == null) continue;
            String body = response.bodyToString();
            boolean reflected = body != null && body.contains(MARKER);
            if (reflected && cacheable(response)) {
                AuditIssue issue = AuditIssue.auditIssue(
                        "Web cache poisoning candidate (" + header + ")",
                        "An unkeyed request header `" + header + ": " + MARKER + "` was reflected into a response that "
                                + "also looks cacheable. If this header is excluded from the cache key, an attacker can "
                                + "poison the cached response for other users. Confirm the cache key manually.",
                        "Include all request inputs that affect the response in the cache key, or stop reflecting "
                                + "forwarding headers into cached responses.",
                        base.url(),
                        AuditIssueSeverity.MEDIUM, AuditIssueConfidence.TENTATIVE,
                        "Heuristic: unkeyed header reflected into a cacheable response.", null,
                        AuditIssueSeverity.MEDIUM, rr);
                return AuditResult.auditResult(issue);
            }
        }
        return AuditResult.auditResult(List.of());
    }

    private static boolean cacheable(HttpResponse response) {
        String cc = response.headerValue("Cache-Control");
        if (cc != null) {
            String l = cc.toLowerCase();
            if (l.contains("no-store") || l.contains("private") || l.contains("no-cache")) return false;
            if (l.contains("public") || l.matches(".*max-age=\\s*[1-9].*")) return true;
        }
        return response.headerValue("Age") != null || response.headerValue("X-Cache") != null;
    }
}
