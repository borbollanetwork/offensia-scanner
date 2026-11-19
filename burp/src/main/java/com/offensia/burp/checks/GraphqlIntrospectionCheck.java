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

/** GraphQL introspection: probe a GraphQL endpoint and flag introspection being enabled. */
public class GraphqlIntrospectionCheck implements ActiveScanCheck {
    private static final String INTROSPECTION =
            "{\"query\":\"query{__schema{queryType{name} types{name kind}}}\"}";

    @Override
    public String checkName() {
        return "OffensIA GraphQL introspection";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        HttpRequest request = baseRequestResponse.request();
        String url = request.url().toLowerCase();
        String body = request.bodyToString();
        boolean graphql = url.contains("graphql") || url.contains("/graphiql") || url.contains("/gql")
                || (body != null && (body.contains("\"query\"") || body.contains("\"mutation\"")
                        || body.matches("(?s).*\\b(query|mutation|subscription)\\s*[{(].*")));
        if (!graphql) {
            return AuditResult.auditResult(List.of());
        }

        HttpRequest probe = request.withMethod("POST").withBody(INTROSPECTION)
                .withHeader("Content-Type", "application/json");
        HttpRequestResponse result = http.sendRequest(probe);
        if (result.response() == null) {
            return AuditResult.auditResult(List.of());
        }
        String resp = result.response().bodyToString();
        if (resp != null && resp.contains("__schema") && resp.contains("\"types\"") && resp.contains("\"name\"")) {
            AuditIssue issue = AuditIssue.auditIssue(
                    "GraphQL introspection enabled",
                    "The GraphQL endpoint answered a full introspection query (`__schema`), exposing the entire schema "
                            + "(types, queries, mutations) to any client — valuable reconnaissance for an attacker.",
                    "Disable introspection in production, require authentication, and apply query depth/cost limits.",
                    request.url(),
                    AuditIssueSeverity.MEDIUM, AuditIssueConfidence.FIRM,
                    "Reported by OffensIA Scanner for Burp (active).", null,
                    AuditIssueSeverity.MEDIUM, result);
            return AuditResult.auditResult(issue);
        }
        return AuditResult.auditResult(List.of());
    }
}
