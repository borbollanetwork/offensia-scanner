package com.offensia.burp.checks;

import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;

import java.util.List;
import java.util.regex.Pattern;

/** Error-based SQL injection: a quote-breaking payload surfaces a database error. */
public class SqliErrorCheck extends AbstractInBandCheck {
    private static final Pattern SQL_ERROR = Pattern.compile(
            "you have an error in your SQL syntax"
                    + "|SQLSTATE\\["
                    + "|Unclosed quotation mark after the character string"
                    + "|Microsoft SQL Server|System\\.Data\\.SqlClient"
                    + "|PostgreSQL.{0,40}ERROR|pg_query\\(|org\\.postgresql\\.util\\.PSQLException"
                    + "|ORA-\\d{5}"
                    + "|SQLite3?::|sqlite3\\.OperationalError|SQLITE_ERROR|org\\.sqlite\\.JDBC"
                    + "|com\\.mysql\\.jdbc|MySqlException|valid MySQL result",
            Pattern.CASE_INSENSITIVE);

    @Override
    public String checkName() {
        return "OffensIA error-based SQL injection";
    }

    @Override
    protected List<String> payloads(String baseValue) {
        return List.of(baseValue + "'", baseValue + "\"", baseValue + "')", baseValue + "';", baseValue + "\"))");
    }

    @Override
    protected String detect(HttpRequestResponse rr, String payload) {
        if (SQL_ERROR.matcher(body(rr)).find()) {
            return "A quote-breaking payload (`" + payload + "`) surfaced a database error in the response, "
                    + "indicating the parameter is concatenated into a SQL query.";
        }
        return null;
    }

    @Override
    protected String issueName() {
        return "SQL injection (error-based)";
    }

    @Override
    protected String remediation() {
        return "Use parameterised queries / prepared statements and never concatenate user input into SQL.";
    }

    @Override
    protected AuditIssueSeverity severity() {
        return AuditIssueSeverity.HIGH;
    }
}
