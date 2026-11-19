package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;
import java.util.regex.Pattern;

/** Email header injection: CRLF-smuggled mail headers in a mail-ish parameter surface a mailer error. */
public class EmailHeaderInjectionCheck extends AbstractInBandCheck {
    private static final Pattern MAILER_ERROR = Pattern.compile(
            "swiftmailer|phpmailer|Swift_\\w+Exception|mail\\(\\): |sendmail|SMTP error|RFC 2822"
                    + "|Address in mailbox given|Invalid address",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA email header injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        String inject = "%0d%0aBcc:offensia-mail@example.invalid";
        return List.of(
                baseValue + inject,
                baseValue + "\r\nBcc:offensia-mail@example.invalid",
                baseValue + "%0aCc:offensia-mail@example.invalid");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        if (MAILER_ERROR.matcher(body(rr)).find()) {
            return "A CRLF-smuggled mail header (`" + payload + "`) reached the mailer (a mailer error surfaced), "
                    + "indicating email header injection — an attacker can add Bcc/Cc headers or alter the message.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "Email header injection";
    }

    @Override
    protected String remediation() {
        return "Strip CR/LF from values used in mail headers; use a mail library that validates header fields.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.MEDIUM;
    }

    @Override
    protected AuditIssueConfidence confidence() {
        return AuditIssueConfidence.TENTATIVE;
    }
}
