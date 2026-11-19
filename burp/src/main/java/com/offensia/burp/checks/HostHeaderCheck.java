package com.offensia.burp.checks;

import burp.api.montoya.http.Http;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.http.message.requests.HttpRequest;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.insertionpoint.AuditInsertionPoint;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.ActiveScanCheck;

import java.util.List;

/**
 * Host-header injection: send a spoofed Host / forwarding header and detect the
 * attacker host reflected into an absolute URL or redirect — the basis for
 * password-reset poisoning, cache poisoning and routing-based SSRF. Registered
 * PER_HOST; it rebuilds the base request rather than using the insertion point.
 */
public class HostHeaderCheck implements ActiveScanCheck {
    private static final String MARKER = "offensia-hh.example";

    @Override
    public String checkName() {
        return "OffensIA host header injection";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        HttpRequest base = baseRequestResponse.request();
        List<HttpRequest> probes = List.of(
                base.withHeader("Host", MARKER),
                base.withAddedHeader("X-Forwarded-Host", MARKER),
                base.withAddedHeader("X-Host", MARKER),
                base.withAddedHeader("X-Forwarded-Server", MARKER));

        for (HttpRequest probe : probes) {
            HttpRequestResponse result = http.sendRequest(probe);
            if (result.response() == null) continue;
            String location = result.response().headerValue("Location");
            String body = result.response().bodyToString();
            boolean inRedirect = location != null && location.toLowerCase().contains(MARKER);
            boolean inBody = body != null && (body.contains("://" + MARKER) || body.contains("//" + MARKER + "/"));
            if (inRedirect || inBody) {
                String changed = probe.hasHeader("X-Forwarded-Host") ? "X-Forwarded-Host"
                        : probe.hasHeader("X-Host") ? "X-Host"
                        : probe.hasHeader("X-Forwarded-Server") ? "X-Forwarded-Server" : "Host";
                AuditIssue issue = AuditIssue.auditIssue(
                        "Host header injection (" + changed + ")",
                        "A spoofed `" + changed + ": " + MARKER + "` was reflected into "
                                + (inRedirect ? "the `Location` redirect" : "an absolute URL in the response body")
                                + ". An attacker-controlled host here enables password-reset poisoning, cache poisoning "
                                + "or routing-based SSRF.",
                        "Validate the Host against an allow-list; build absolute URLs from a fixed, configured base.",
                        base.url(),
                        inRedirect ? AuditIssueSeverity.MEDIUM : AuditIssueSeverity.LOW,
                        AuditIssueConfidence.FIRM,
                        "Reported by OffensIA Scanner for Burp (active).", null,
                        AuditIssueSeverity.MEDIUM, result);
                return AuditResult.auditResult(issue);
            }
        }
        return AuditResult.auditResult(List.of());
    }
}
