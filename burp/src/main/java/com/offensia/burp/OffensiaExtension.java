package com.offensia.burp;

import burp.api.montoya.BurpExtension;
import burp.api.montoya.MontoyaApi;
import burp.api.montoya.collaborator.CollaboratorClient;
import burp.api.montoya.scanner.scancheck.ScanCheckType;

import com.offensia.burp.checks.CommandInjectionRecon;
import com.offensia.burp.checks.CrlfCheck;
import com.offensia.burp.checks.OobRceCheck;
import com.offensia.burp.checks.OpenRedirectCheck;
import com.offensia.burp.checks.PassiveSignatures;
import com.offensia.burp.checks.PathTraversalCheck;
import com.offensia.burp.checks.SqliErrorCheck;
import com.offensia.burp.checks.SsrfOobCheck;
import com.offensia.burp.checks.SstiCheck;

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
        api.extension().setName("OffensIA Scanner (Burp) v0.2.0");

        // One shared Collaborator client so out-of-band interactions survive the
        // whole scan session.
        CollaboratorClient collaborator = api.collaborator().createClient();

        api.scanner().registerPassiveScanCheck(new PassiveSignatures(), ScanCheckType.PER_REQUEST);

        api.scanner().registerActiveScanCheck(new CommandInjectionRecon(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SstiCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SqliErrorCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new PathTraversalCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new CrlfCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new OpenRedirectCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new OobRceCheck(collaborator), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SsrfOobCheck(collaborator), ScanCheckType.PER_INSERTION_POINT);

        api.logging().logToOutput(
                "OffensIA Scanner for Burp v0.2.0 loaded: passive signatures (secrets, banners, deser, Spring4Shell, "
                        + "CORS, verbose errors, cookies/headers) + active checks (command-injection recon, SSTI, "
                        + "error-based SQLi, path traversal, CRLF, open redirect) + out-of-band RCE (Log4Shell/"
                        + "Text4Shell) and SSRF via Collaborator.");
    }
}
