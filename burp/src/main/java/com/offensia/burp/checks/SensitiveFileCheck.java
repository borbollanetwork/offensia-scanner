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

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Exposed sensitive files / management endpoints. Registered PER_HOST; it probes
 * a curated list of well-known paths and only reports a hit when the status is
 * 200 AND a content signature matches, to avoid soft-404 false positives.
 */
public class SensitiveFileCheck implements ActiveScanCheck {

    private record Probe(String path, Pattern signature, String name, AuditIssueSeverity severity) {}

    private static final List<Probe> PROBES = List.of(
            new Probe("/.git/config", Pattern.compile("\\[core\\]|repositoryformatversion"),
                    "Exposed .git repository", AuditIssueSeverity.HIGH),
            new Probe("/.env", Pattern.compile("(?m)^[A-Z0-9_]+\\s*=|APP_KEY|DB_PASSWORD|SECRET"),
                    "Exposed .env file", AuditIssueSeverity.HIGH),
            new Probe("/.svn/entries", Pattern.compile("(?s)^\\s*(10|12|dir|\\d+)\\s"),
                    "Exposed .svn metadata", AuditIssueSeverity.MEDIUM),
            new Probe("/.DS_Store", Pattern.compile("Bud1"),
                    "Exposed .DS_Store (directory listing)", AuditIssueSeverity.LOW),
            new Probe("/server-status", Pattern.compile("Apache Server Status"),
                    "Apache server-status exposed", AuditIssueSeverity.MEDIUM),
            new Probe("/actuator/env", Pattern.compile("propertySources|activeProfiles"),
                    "Spring Boot Actuator /env exposed", AuditIssueSeverity.HIGH),
            new Probe("/actuator/health", Pattern.compile("\"status\"\\s*:\\s*\"(UP|DOWN)\""),
                    "Spring Boot Actuator exposed", AuditIssueSeverity.MEDIUM),
            new Probe("/phpinfo.php", Pattern.compile("phpinfo\\(\\)|PHP Version"),
                    "phpinfo() exposed", AuditIssueSeverity.MEDIUM),
            new Probe("/wp-config.php.bak", Pattern.compile("DB_PASSWORD|DB_NAME"),
                    "WordPress config backup exposed", AuditIssueSeverity.HIGH));

    @Override
    public String checkName() {
        return "OffensIA sensitive file / endpoint exposure";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        HttpRequest base = baseRequestResponse.request().withMethod("GET").withBody("");
        List<AuditIssue> issues = new ArrayList<>();
        for (Probe probe : PROBES) {
            HttpRequestResponse rr = http.sendRequest(base.withPath(probe.path()));
            if (rr.response() == null || rr.response().statusCode() != 200) continue;
            String body = rr.response().bodyToString();
            if (body == null || !probe.signature().matcher(body).find()) continue;
            issues.add(AuditIssue.auditIssue(
                    probe.name(),
                    "`" + probe.path() + "` is reachable and returned matching content, exposing sensitive source, "
                            + "configuration or internal state.",
                    "Remove the file/endpoint from the web root or restrict access (authentication / network ACL).",
                    base.withPath(probe.path()).url(),
                    probe.severity(), AuditIssueConfidence.FIRM,
                    "Reported by OffensIA Scanner for Burp (active). Matched a content signature at a 200 response.", null,
                    probe.severity(), rr));
        }
        return AuditResult.auditResult(issues);
    }
}
