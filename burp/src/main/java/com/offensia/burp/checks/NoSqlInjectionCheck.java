package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;
import java.util.regex.Pattern;

/** NoSQL injection: operator/quote-breaking payloads surface a NoSQL driver error. */
public class NoSqlInjectionCheck extends AbstractInBandCheck {
    private static final Pattern NOSQL_ERROR = Pattern.compile(
            "MongoError|MongoServerError|BSONError|com\\.mongodb|E11000 duplicate key"
                    + "|CastError|Mongoose|MongoParseError|pymongo|bson\\."
                    + "|couchbase|N1QL|CouchbaseException"
                    + "|org\\.neo4j|Neo4jError"
                    + "|unexpected end of JSON input while parsing",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA NoSQL injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(
                baseValue + "'",
                baseValue + "\"",
                baseValue + "'\\\"`{};",
                baseValue + "'||'1'=='1",
                baseValue + "{\"$gt\":\"\"}");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        if (NOSQL_ERROR.matcher(body(rr)).find()) {
            return "A NoSQL operator/quote-breaking payload (`" + payload + "`) surfaced a NoSQL driver error, "
                    + "indicating the parameter reaches a NoSQL query (e.g. MongoDB) unsafely.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "NoSQL injection";
    }

    @Override
    protected String remediation() {
        return "Validate/cast input types, reject query operators in user input, and use parameterised NoSQL APIs.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }

    @Override
    protected AuditIssueConfidence confidence() {
        return AuditIssueConfidence.TENTATIVE;
    }
}
