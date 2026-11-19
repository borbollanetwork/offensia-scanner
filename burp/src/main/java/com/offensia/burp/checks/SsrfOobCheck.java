package com.offensia.burp.checks;

import burp.api.montoya.collaborator.CollaboratorClient;
import burp.api.montoya.collaborator.CollaboratorPayload;
import burp.api.montoya.collaborator.Interaction;
import burp.api.montoya.collaborator.InteractionFilter;
import burp.api.montoya.core.ByteArray;
import burp.api.montoya.http.Http;
import burp.api.montoya.http.message.HttpRequestResponse;
import burp.api.montoya.scanner.AuditResult;
import burp.api.montoya.scanner.audit.insertionpoint.AuditInsertionPoint;
import burp.api.montoya.scanner.audit.issues.AuditIssue;
import burp.api.montoya.scanner.audit.issues.AuditIssueConfidence;
import burp.api.montoya.scanner.audit.issues.AuditIssueSeverity;
import burp.api.montoya.scanner.scancheck.ActiveScanCheck;

import java.util.List;

/** Server-side request forgery: a Collaborator URL is fetched by the server. */
public class SsrfOobCheck implements ActiveScanCheck {

    private final CollaboratorClient collaborator;

    public SsrfOobCheck(CollaboratorClient collaborator) {
        this.collaborator = collaborator;
    }

    @Override
    public String checkName() {
        return "OffensIA server-side request forgery (out-of-band)";
    }

    @Override
    public AuditResult doCheck(HttpRequestResponse baseRequestResponse, AuditInsertionPoint insertionPoint, Http http) {
        CollaboratorPayload payload = collaborator.generatePayload();
        String host = payload.toString();
        HttpRequestResponse withScheme = http.sendRequest(
                insertionPoint.buildHttpRequestWithPayload(ByteArray.byteArray("https://" + host + "/")));
        http.sendRequest(insertionPoint.buildHttpRequestWithPayload(ByteArray.byteArray("//" + host + "/")));

        for (int attempt = 0; attempt < 8; attempt++) {
            try {
                Thread.sleep(1000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            }
            List<Interaction> interactions =
                    collaborator.getInteractions(InteractionFilter.interactionPayloadFilter(host));
            if (!interactions.isEmpty()) {
                AuditIssue issue = AuditIssue.auditIssue(
                        "Server-side request forgery (out-of-band) in " + insertionPoint.name(),
                        "The server fetched a unique Collaborator URL (`" + host + "`) supplied through the `"
                                + insertionPoint.name() + "` insertion point, confirming server-side request forgery.",
                        "Resolve and allow-list outbound request targets; block internal address ranges and unexpected schemes.",
                        baseRequestResponse.request().url(),
                        AuditIssueSeverity.HIGH, AuditIssueConfidence.CERTAIN,
                        "Confirmed server-side out-of-band interaction from an injected URL.", null,
                        AuditIssueSeverity.HIGH, withScheme);
                return AuditResult.auditResult(issue);
            }
        }
        return AuditResult.auditResult(List.of());
    }
}
