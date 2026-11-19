package com.offensia.burp;

import burp.api.montoya.BurpExtension;
import burp.api.montoya.MontoyaApi;
import burp.api.montoya.collaborator.CollaboratorClient;
import burp.api.montoya.scanner.scancheck.ScanCheckType;

import com.offensia.burp.checks.CommandInjectionRecon;
import com.offensia.burp.checks.OobRceCheck;
import com.offensia.burp.checks.PassiveSignatures;

/**
 * OffensIA Scanner for Burp Suite — a Montoya-API reimplementation of the
 * OffensIA (Caido) scanner's engine. v0.1.0 ships a curated subset:
 *
 *  - a passive signature check (secrets, server/version banners incl.
 *    Java4Shell/nginx2root fingerprints, JSF/Java-deser markers, Spring4Shell
 *    data-binding paths, cookie flags, missing security headers, sensitive data
 *    in the URL);
 *  - a benign OS command-injection recon active check (in-band, read-only);
 *  - an out-of-band RCE active check (Log4Shell / Text4Shell) confirmed through
 *    Burp Collaborator.
 */
public class OffensiaExtension implements BurpExtension {
    @Override
    public void initialize(MontoyaApi api) {
        api.extension().setName("OffensIA Scanner (Burp) v0.1.0");

        // One shared Collaborator client so out-of-band interactions survive the
        // whole scan session.
        CollaboratorClient collaborator = api.collaborator().createClient();

        api.scanner().registerPassiveScanCheck(new PassiveSignatures(), ScanCheckType.PER_REQUEST);
        api.scanner().registerActiveScanCheck(new CommandInjectionRecon(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new OobRceCheck(collaborator), ScanCheckType.PER_INSERTION_POINT);

        api.logging().logToOutput(
                "OffensIA Scanner for Burp v0.1.0 loaded: passive signatures + benign command-injection recon "
                        + "+ out-of-band RCE (Log4Shell/Text4Shell) via Collaborator.");
    }
}
