package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;
import java.util.regex.Pattern;

/** LDAP injection: a filter-breaking payload surfaces an LDAP error. */
public class LdapInjectionCheck extends AbstractInBandCheck {
    private static final Pattern LDAP_ERROR = Pattern.compile(
            "javax\\.naming\\.NameNotFoundException|javax\\.naming\\.directory"
                    + "|LDAPException|com\\.sun\\.jndi\\.ldap"
                    + "|Invalid DN syntax|Bad search filter|Protocol error occurred"
                    + "|supplied argument is not a valid ldap|ldap_search|IPWorksASPNED",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA LDAP injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(baseValue + "*", baseValue + ")(cn=*", baseValue + "*)(uid=*))(|(uid=*", baseValue + "(");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        if (LDAP_ERROR.matcher(body(rr)).find()) {
            return "A filter-breaking payload (`" + payload + "`) surfaced an LDAP error, indicating the parameter is "
                    + "concatenated into an LDAP search filter.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "LDAP injection";
    }

    @Override
    protected String remediation() {
        return "Escape LDAP special characters per RFC 4515 and use parameterised directory APIs.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }
}
