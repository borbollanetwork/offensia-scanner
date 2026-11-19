package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.http.message.HttpHeader;
import burp.api.montoya.http.message.params.ParsedHttpParameter;
import burp.api.montoya.http.message.requests.HttpRequest;
import burp.api.montoya.http.message.responses.HttpResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.PassiveScanCheck;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Evidence-focused passive signatures, ported from the OffensIA (Caido) passive
 * checks. Every finding is a candidate for manual review, never proof.
 */
public class PassiveSignatures implements PassiveScanCheck {

    private static final Pattern SENSITIVE_IN_URL = Pattern.compile(
            "[?&](password|passwd|pwd|token|api[_-]?key|apikey|secret|access_token|session)=",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern JAVA_SERVER = Pattern.compile(
            "apache-coyote|tomcat|jetty|wildfly|jboss|undertow|glassfish|weblogic|websphere|grizzly|payara",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern JSF_MARKER = Pattern.compile(
            "\\b(jsf_tree_64|jsf_state_64|javax\\.faces\\.ViewState)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern JAVA_SERIAL = Pattern.compile("\\brO0AB[A-Za-z0-9+/=]{8,}|\\baced0005[0-9a-f]{8,}",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern NGINX_VERSION = Pattern.compile("\\bnginx/(\\d+\\.\\d+\\.\\d+)\\b",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern SPRING_BINDING = Pattern.compile("^class\\.module\\.classloader(?:\\.|$)");
    private static final Pattern STACK_TRACE = Pattern.compile(
            "\\bat [\\w.$]+\\([\\w ]+\\.java:\\d+\\)"
                    + "|Exception in thread \""
                    + "|Traceback \\(most recent call last\\)"
                    + "|<b>(?:Warning|Fatal error|Notice)</b>:"
                    + "|System\\.\\w+(?:Exception|Error):"
                    + "|org\\.springframework\\.\\w+|java\\.lang\\.\\w+Exception");
    private static final Pattern PRIVATE_IP = Pattern.compile(
            "\\b(?:10\\.(?:\\d{1,3})\\.(?:\\d{1,3})\\.(?:\\d{1,3})"
                    + "|172\\.(?:1[6-9]|2\\d|3[01])\\.(?:\\d{1,3})\\.(?:\\d{1,3})"
                    + "|192\\.168\\.(?:\\d{1,3})\\.(?:\\d{1,3}))\\b");
    private static final Pattern MIXED_CONTENT = Pattern.compile(
            "(?:src|href)\\s*=\\s*[\"']http://", Pattern.CASE_INSENSITIVE);

    // Secret shapes. Values are never copied into the finding text.
    private static final Map<String, Pattern> SECRETS = Map.of(
            "AWS access key id", Pattern.compile("\\bAKIA[0-9A-Z]{16}\\b"),
            "Google API key", Pattern.compile("\\bAIza[0-9A-Za-z_\\-]{35}\\b"),
            "GitHub token", Pattern.compile("\\bgh[pousr]_[0-9A-Za-z]{36}\\b"),
            "Slack token", Pattern.compile("\\bxox[baprs]-[0-9A-Za-z-]{10,}\\b"),
            "JSON Web Token", Pattern.compile("\\beyJ[A-Za-z0-9_-]{8,}\\.eyJ[A-Za-z0-9_-]{8,}\\.[A-Za-z0-9_-]{8,}\\b"),
            "Private key block", Pattern.compile("-----BEGIN (?:RSA |EC |OPENSSH |DSA |)?PRIVATE KEY-----"));

    @Override
    public String checkName() {
        return "OffensIA passive signatures";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse) {
        List<AuditIssue> issues = new ArrayList<>();
        HttpRequest request = baseRequestResponse.request();
        HttpResponse response = baseRequestResponse.response();
        String url = request.url();

        if (SENSITIVE_IN_URL.matcher(url).find()) {
            issues.add(issue(baseRequestResponse, "Sensitive data in URL",
                    "The request URL carries a credential-like parameter in the query string, where it is logged by "
                            + "proxies, servers and browser history. Parameter name only; no value is copied here.",
                    "Move secrets out of the URL into the request body or a header, and rotate anything exposed.",
                    AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
        }

        String reqBody = safe(request.bodyToString());
        for (ParsedHttpParameter parameter : request.parameters()) {
            String name = parameter.name().toLowerCase();
            if (SPRING_BINDING.matcher(name).find()) {
                boolean valve = name.matches(
                        "^class\\.module\\.classloader\\.resources\\.context\\.parent\\.pipeline\\.first\\.(?:pattern|suffix|directory|prefix|filedateformat)$");
                issues.add(issue(baseRequestResponse,
                        valve ? "Spring4Shell AccessLogValve binding path observed"
                                : "Spring4Shell classloader binding path observed",
                        "A request parameter name reaches `class.module.classLoader`"
                                + (valve ? " and the Tomcat AccessLogValve property chain" : "")
                                + " (CVE-2022-22965 data binding). This is an observed request pattern, not proof the "
                                + "endpoint binds the field. No parameter value is copied here.",
                        "Upgrade Spring Framework to 5.3.18 / 5.2.20 or later and restrict data binding.",
                        AuditIssueSeverity.MEDIUM, AuditIssueConfidence.TENTATIVE));
                break;
            }
        }

        if (JSF_MARKER.matcher(url + "\n" + reqBody).find()
                || (response != null && (JSF_MARKER.matcher(safe(response.bodyToString())).find()
                        || JAVA_SERIAL.matcher(safe(response.bodyToString())).find()))
                || JAVA_SERIAL.matcher(reqBody).find()) {
            issues.add(issue(baseRequestResponse, "Java deserialization entry point observed",
                    "A JSF view-state field or a Java serialized stream marker (`rO0AB` / `AC ED 00 05`) is present. "
                            + "If the state is not integrity-protected it may deserialize attacker input.",
                    "Confirm the state is stateful and MAC'd/encrypted; prefer stateless JSF and patched gadget libraries.",
                    AuditIssueSeverity.MEDIUM, AuditIssueConfidence.TENTATIVE));
        }

        if (response != null) {
            auditResponse(baseRequestResponse, response, issues);
        }

        return AuditResult.auditResult(issues);
    }

    private void auditResponse(HttpRequestResponse base, HttpResponse response, List<AuditIssue> issues) {
        String server = header(response, "Server") + " " + header(response, "X-Powered-By");

        Matcher nginx = NGINX_VERSION.matcher(server);
        if (nginx.find() && nginxAffected(nginx.group(1))) {
            issues.add(issue(base, "nginx2root (CVE-2026-123007 cluster) banner candidate",
                    "The Server header advertises nginx/" + nginx.group(1) + ", within the upstream range affected by "
                            + "the nginx2root memory-corruption cluster. Banner-only; distribution backports and the "
                            + "actual build are unknown. No memory-corruption payload is sent.",
                    "Confirm the exact build against the vendor advisory; upgrade to 1.31.9+ or the 1.30.x backport (>= 1.30.7).",
                    AuditIssueSeverity.MEDIUM, AuditIssueConfidence.TENTATIVE));
        }

        if (JAVA_SERVER.matcher(server).find()) {
            issues.add(issue(base, "Java application server exposed (Java4Shell triage)",
                    "The response advertises a Java application server (" + server.trim() + "). This is only a triage "
                            + "signal for Java deserialization / Java4Shell (CVE-2026-114938) exposure; HTTP cannot "
                            + "establish the JDK build, CPU features or decode sinks, and no payload is sent.",
                    "Verify the exact JDK build and advisories on the host; keep the JVM and app server patched.",
                    AuditIssueSeverity.INFORMATION, AuditIssueConfidence.TENTATIVE));
        }

        String contentType = header(response, "Content-Type").toLowerCase();
        if (contentType.contains("text/html")) {
            List<String> missing = new ArrayList<>();
            if (header(response, "Content-Security-Policy").isEmpty()) missing.add("Content-Security-Policy");
            if (header(response, "X-Frame-Options").isEmpty()) missing.add("X-Frame-Options");
            if (!missing.isEmpty()) {
                issues.add(issue(base, "Missing security headers",
                        "The HTML response is missing: " + String.join(", ", missing) + ".",
                        "Add the missing response headers to harden the application against framing and injection.",
                        AuditIssueSeverity.LOW, AuditIssueConfidence.CERTAIN));
            }
        }

        for (HttpHeader h : response.headers()) {
            if (!h.name().equalsIgnoreCase("Set-Cookie")) continue;
            String cookie = h.value();
            String lower = cookie.toLowerCase();
            List<String> flags = new ArrayList<>();
            if (!lower.contains("secure")) flags.add("Secure");
            if (!lower.contains("httponly")) flags.add("HttpOnly");
            if (!lower.contains("samesite")) flags.add("SameSite");
            if (!flags.isEmpty()) {
                String name = cookie.contains("=") ? cookie.substring(0, cookie.indexOf('=')) : cookie;
                issues.add(issue(base, "Cookie without " + String.join("/", flags),
                        "The cookie `" + name.trim() + "` is set without the " + String.join(", ", flags) + " attribute(s).",
                        "Set Secure, HttpOnly and an explicit SameSite on session cookies.",
                        AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
            }
        }

        // CORS misconfiguration.
        String acao = header(response, "Access-Control-Allow-Origin");
        String acac = header(response, "Access-Control-Allow-Credentials").toLowerCase();
        String origin = base.request().headerValue("Origin");
        if (!acao.isEmpty()) {
            boolean reflectsOrigin = origin != null && !origin.isEmpty() && acao.equalsIgnoreCase(origin);
            if (acao.equals("*") && acac.contains("true")) {
                issues.add(issue(base, "CORS: wildcard origin with credentials",
                        "The response allows any origin (`Access-Control-Allow-Origin: *`) together with credentials.",
                        "Reflect only allow-listed origins and never combine a wildcard with credentials.",
                        AuditIssueSeverity.MEDIUM, AuditIssueConfidence.FIRM));
            } else if (reflectsOrigin && acac.contains("true")) {
                issues.add(issue(base, "CORS: reflected origin with credentials",
                        "The response reflects the request Origin (`" + acao + "`) and allows credentials, letting any "
                                + "site read authenticated responses.",
                        "Validate the Origin against an allow-list before reflecting it; avoid credentialed CORS where possible.",
                        AuditIssueSeverity.HIGH, AuditIssueConfidence.FIRM));
            } else if (acao.equals("*")) {
                issues.add(issue(base, "CORS: wildcard origin",
                        "The response allows any origin (`Access-Control-Allow-Origin: *`).",
                        "Restrict the allowed origins to those that must read the resource.",
                        AuditIssueSeverity.LOW, AuditIssueConfidence.CERTAIN));
            }
        }

        String body = safe(response.bodyToString());

        if (STACK_TRACE.matcher(body).find()) {
            issues.add(issue(base, "Verbose error / stack trace disclosure",
                    "The response body exposes a stack trace or framework error, leaking implementation details that "
                            + "aid further attacks.",
                    "Return generic error pages; log stack traces server-side only and disable debug output in production.",
                    AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
        }

        for (Map.Entry<String, Pattern> secret : SECRETS.entrySet()) {
            if (secret.getValue().matcher(body).find()) {
                issues.add(issue(base, "Secret disclosed in response: " + secret.getKey(),
                        "The response body contains a value matching a " + secret.getKey()
                                + " pattern. The matched value is not copied into this finding.",
                        "Remove the secret from the response, rotate it, and move it to a server-side secret store.",
                        AuditIssueSeverity.HIGH, AuditIssueConfidence.FIRM));
            }
        }

        boolean https = base.request().httpService().secure();

        String csp = header(response, "Content-Security-Policy");
        if (!csp.isEmpty()) {
            String cspLower = csp.toLowerCase();
            if (cspLower.contains("unsafe-inline") || cspLower.contains("unsafe-eval")
                    || cspLower.matches(".*(?:default|script)-src[^;]*\\*.*")) {
                issues.add(issue(base, "Weak Content-Security-Policy",
                        "The CSP allows `unsafe-inline`/`unsafe-eval` or a wildcard source, undermining its XSS protection.",
                        "Remove unsafe-inline/unsafe-eval and wildcards; use nonces/hashes and tight source lists.",
                        AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
            }
        }

        if (contentType.contains("text/html") && header(response, "X-Frame-Options").isEmpty()
                && !csp.toLowerCase().contains("frame-ancestors")) {
            issues.add(issue(base, "Clickjacking: no frame protection",
                    "The HTML response sets neither `X-Frame-Options` nor a CSP `frame-ancestors`, so it can be framed "
                            + "by any site (UI-redress / clickjacking).",
                    "Set `X-Frame-Options: DENY` (or SAMEORIGIN) and a CSP `frame-ancestors` directive.",
                    AuditIssueSeverity.LOW, AuditIssueConfidence.CERTAIN));
        }

        if (https && header(response, "Strict-Transport-Security").isEmpty()) {
            issues.add(issue(base, "HSTS not enforced",
                    "The HTTPS response lacks a `Strict-Transport-Security` header, leaving the site open to SSL-strip "
                            + "downgrade on first/subsequent visits.",
                    "Send `Strict-Transport-Security: max-age=31536000; includeSubDomains` over HTTPS.",
                    AuditIssueSeverity.LOW, AuditIssueConfidence.CERTAIN));
        }

        if (https && contentType.contains("text/html") && MIXED_CONTENT.matcher(body).find()) {
            issues.add(issue(base, "Mixed content",
                    "The HTTPS page references resources over plain `http://`, which browsers may block or which can be "
                            + "tampered with in transit.",
                    "Load all sub-resources over HTTPS (or protocol-relative) and add `upgrade-insecure-requests` to the CSP.",
                    AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
        }

        if (PRIVATE_IP.matcher(body).find()) {
            issues.add(issue(base, "Internal IP address disclosed",
                    "The response body exposes an RFC 1918 private IP address, leaking internal network layout.",
                    "Strip internal addresses from responses and error messages.",
                    AuditIssueSeverity.INFORMATION, AuditIssueConfidence.FIRM));
        }

        if (body.contains("sourceMappingURL=")) {
            issues.add(issue(base, "Source map reference disclosed",
                    "The response references a JavaScript source map (`sourceMappingURL=`), which can expose original "
                            + "pre-minified source and comments.",
                    "Do not ship source maps to production, or restrict access to `.map` files.",
                    AuditIssueSeverity.INFORMATION, AuditIssueConfidence.FIRM));
        }
    }

    private static boolean nginxAffected(String version) {
        if (compare(version, "1.9.5") < 0 || compare(version, "1.31.9") >= 0) return false;
        return !(version.startsWith("1.30.") && compare(version, "1.30.7") >= 0);
    }

    private static int compare(String left, String right) {
        String[] a = left.split("\\.");
        String[] b = right.split("\\.");
        for (int i = 0; i < 3; i++) {
            int diff = Integer.parseInt(a[i]) - Integer.parseInt(b[i]);
            if (diff != 0) return diff;
        }
        return 0;
    }

    private static AuditIssue issue(HttpRequestResponse base, String name, String detail, String remediation,
            AuditIssueSeverity severity, AuditIssueConfidence confidence) {
        return AuditIssue.auditIssue(name, detail, remediation, base.request().url(), severity, confidence,
                "Reported by OffensIA Scanner for Burp (passive).", null, severity, base);
    }

    private static String header(HttpResponse response, String name) {
        String value = response.headerValue(name);
        return value == null ? "" : value;
    }

    private static String safe(String value) {
        if (value == null) return "";
        return value.length() > 200_000 ? value.substring(0, 200_000) : value;
    }
}
