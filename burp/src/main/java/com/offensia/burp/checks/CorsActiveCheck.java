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

/** Active CORS probe: a crafted Origin reflected into ACAO (worse with credentials) confirms a trust flaw. */
public class CorsActiveCheck implements ActiveScanCheck {
    private static final String EVIL = "https://offensia-evil.example";

    @Override
    public String checkName() {
        return "OffensIA CORS misconfiguration (active)";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        HttpRequest base = baseRequestResponse.request();

        AuditResult reflected = probe(http, base, EVIL, baseRequestResponse,
                EVIL, "reflects an arbitrary Origin");
        if (!reflected.auditIssues().isEmpty()) return reflected;

        return probe(http, base, "null", baseRequestResponse, "null", "trusts the `null` Origin");
    }

    private AuditResult probe(Http http, HttpRequest base, String origin, HttpRequestResponse baseRr,
            String expectedAcao, String what) {
        HttpRequestResponse rr = http.sendRequest(base.withHeader("Origin", origin));
        HttpResponse response = rr.response();
        if (response == null) return AuditResult.auditResult(List.of());
        String acao = response.headerValue("Access-Control-Allow-Origin");
        if (acao == null || !acao.equalsIgnoreCase(expectedAcao)) return AuditResult.auditResult(List.of());

        String acac = response.headerValue("Access-Control-Allow-Credentials");
        boolean withCreds = acac != null && acac.equalsIgnoreCase("true");
        AuditIssueSeverity severity = withCreds ? AuditIssueSeverity.HIGH : AuditIssueSeverity.MEDIUM;
        AuditIssue issue = AuditIssue.auditIssue(
                "CORS misconfiguration (" + (origin.equals("null") ? "null origin" : "reflected origin") + ")",
                "The endpoint " + what + " (`Access-Control-Allow-Origin: " + acao + "`"
                        + (withCreds ? "` with `Access-Control-Allow-Credentials: true`" : "")
                        + "). " + (withCreds
                                ? "A malicious site can read authenticated responses cross-origin."
                                : "A malicious site can read non-credentialed responses cross-origin."),
                "Validate Origin against a strict allow-list; never reflect arbitrary origins or trust `null`, and only "
                        + "send credentials to vetted origins.",
                base.url(),
                severity, AuditIssueConfidence.FIRM,
                "Reported by OffensIA Scanner for Burp (active).", null,
                severity, rr);
        return AuditResult.auditResult(issue);
    }
}
