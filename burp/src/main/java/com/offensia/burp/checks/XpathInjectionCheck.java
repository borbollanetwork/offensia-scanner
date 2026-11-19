package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;
import java.util.regex.Pattern;

/** XPath injection: a quote-breaking payload surfaces an XPath error. */
public class XpathInjectionCheck extends AbstractInBandCheck {
    private static final Pattern XPATH_ERROR = Pattern.compile(
            "XPathException|org\\.apache\\.xpath|javax\\.xml\\.xpath"
                    + "|A closing quote|unexpected token|XPath error|SimpleXPathEngine"
                    + "|xmlXPathEval|Expression must evaluate to a node-set"
                    + "|Error during XPath|MS\\.Internal\\.Xml|System\\.Xml\\.XPath",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA XPath injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(baseValue + "'", baseValue + "\"", baseValue + " or '1'='1", baseValue + "]", baseValue + "')]");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        if (XPATH_ERROR.matcher(body(rr)).find()) {
            return "A quote-breaking payload (`" + payload + "`) surfaced an XPath error, indicating the parameter is "
                    + "concatenated into an XPath query.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "XPath injection";
    }

    @Override
    protected String remediation() {
        return "Use pre-compiled, parameterised XPath (variable binding) and escape user input.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }
}
