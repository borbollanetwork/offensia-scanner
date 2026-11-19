package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;

/** Open redirect: a crafted value is reflected into the Location redirect header. */
public class OpenRedirectCheck extends AbstractInBandCheck {
    private static final String MARKER_HOST = "offensia-oob.example";

    @Override
    public String checkName() {
        return "OffensIA open redirect";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(
                "https://" + MARKER_HOST + "/",
                "//" + MARKER_HOST + "/",
                "https:/" + MARKER_HOST + "/",
                "/\\" + MARKER_HOST + "/",
                baseValue + ".@" + MARKER_HOST + "/",
                "https://" + MARKER_HOST + "%2f%2f");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        String location = rr.response().headerValue("Location");
        if (location == null) return null;
        String normalized = location.toLowerCase();
        // Reflected as the redirect target host (not merely as a path segment).
        if (normalized.startsWith("https://" + MARKER_HOST) || normalized.startsWith("http://" + MARKER_HOST)
                || normalized.startsWith("//" + MARKER_HOST) || normalized.contains("@" + MARKER_HOST)) {
            return "The payload `" + payload + "` was reflected into the `Location` header (`" + location
                    + "`), redirecting to an attacker-controlled host — an open redirect.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "Open redirect";
    }

    @Override
    protected String remediation() {
        return "Redirect only to an allow-listed set of paths/hosts; never use raw user input as the redirect target.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.MEDIUM;
    }
}
