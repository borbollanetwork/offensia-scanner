package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpHeader;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.PassiveScanCheck;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Passive JWT inspection: flag alg:none, missing expiry and symmetric-HMAC tokens. No token value is stored. */
public class JwtPassiveCheck implements PassiveScanCheck {
    private static final Pattern JWT = Pattern.compile(
            "eyJ[A-Za-z0-9_-]{6,}\\.eyJ[A-Za-z0-9_-]{6,}\\.[A-Za-z0-9_-]{0,}");
    private static final Pattern ALG = Pattern.compile("\"alg\"\\s*:\\s*\"([^\"]+)\"", Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA JWT inspection";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse) {
        StringBuilder haystack = new StringBuilder();
        for (HttpHeader h : baseRequestResponse.request().headers()) {
            String n = h.name().toLowerCase();
            if (n.equals("authorization") || n.equals("cookie") || n.startsWith("x-")) haystack.append(h.value()).append('\n');
        }
        String reqBody = baseRequestResponse.request().bodyToString();
        if (reqBody != null) haystack.append(reqBody);

        List<AuditIssue> issues = new ArrayList<>();
        Matcher m = JWT.matcher(haystack);
        boolean reported = false;
        while (m.find() && !reported) {
            String token = m.group();
            String[] parts = token.split("\\.");
            if (parts.length < 2) continue;
            String header = decode(parts[0]);
            String payload = decode(parts[1]);
            if (header == null) continue;
            Matcher algMatch = ALG.matcher(header);
            if (!algMatch.find()) continue;
            String alg = algMatch.group(1);
            String base = baseRequestResponse.request().url();

            if (alg.equalsIgnoreCase("none")) {
                issues.add(issue(baseRequestResponse, base, "JWT with `alg: none`",
                        "A JWT presented to the application declares `alg: none` (unsigned). If the server honours it, "
                                + "tokens can be forged with arbitrary claims.",
                        AuditIssueSeverity.HIGH, AuditIssueConfidence.FIRM));
                reported = true;
            } else {
                if (payload != null && !payload.matches("(?s).*\"exp\"\\s*:.*")) {
                    issues.add(issue(baseRequestResponse, base, "JWT without expiry (`exp`)",
                            "A JWT presented to the application has no `exp` claim, so a stolen token never expires.",
                            AuditIssueSeverity.LOW, AuditIssueConfidence.FIRM));
                }
                if (alg.toUpperCase().startsWith("HS")) {
                    issues.add(issue(baseRequestResponse, base, "JWT uses symmetric HMAC (" + alg + ")",
                            "The JWT uses a symmetric HMAC algorithm (" + alg + "). Verify the signing secret is strong and "
                                    + "that endpoints expecting RS* cannot be tricked into HS* (key-confusion).",
                            AuditIssueSeverity.INFORMATION, AuditIssueConfidence.FIRM));
                }
                reported = true;
            }
        }
        return AuditResult.auditResult(issues);
    }

    private static AuditIssue issue(HttpRequestResponse base, String url, String name, String detail,
            AuditIssueSeverity sev, AuditIssueConfidence conf) {
        return AuditIssue.auditIssue(name, detail, "Validate the JWT algorithm against an allow-list, set short expiries, "
                + "and verify signatures with the expected key type.", url, sev, conf,
                "Reported by OffensIA Scanner for Burp (passive). No token value is stored.", null, sev, base);
    }

    private static String decode(String segment) {
        try {
            String padded = segment;
            int mod = padded.length() % 4;
            if (mod != 0) padded += "====".substring(mod);
            return new String(Base64.getUrlDecoder().decode(padded), StandardCharsets.UTF_8);
        } catch (RuntimeException e) {
            return null;
        }
    }
}
