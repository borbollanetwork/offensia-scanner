package com.offensia.burp;

import burp.api.montoya.BurpExtension;
import burp.api.montoya.MontoyaApi;
import burp.api.montoya.collaborator.CollaboratorClient;
import burp.api.montoya.scanner.scancheck.ScanCheckType;

import com.offensia.burp.checks.BooleanSqliCheck;
import com.offensia.burp.checks.CachePoisoningCheck;
import com.offensia.burp.checks.CommandInjectionRecon;
import com.offensia.burp.checks.CorsActiveCheck;
import com.offensia.burp.checks.CrlfCheck;
import com.offensia.burp.checks.EmailHeaderInjectionCheck;
import com.offensia.burp.checks.GraphqlIntrospectionCheck;
import com.offensia.burp.checks.HostHeaderCheck;
import com.offensia.burp.checks.JwtPassiveCheck;
import com.offensia.burp.checks.LdapInjectionCheck;
import com.offensia.burp.checks.NoSqlInjectionCheck;
import com.offensia.burp.checks.SensitiveFileCheck;
import com.offensia.burp.checks.OobRceCheck;
import com.offensia.burp.checks.OpenRedirectCheck;
import com.offensia.burp.checks.PassiveSignatures;
import com.offensia.burp.checks.PathTraversalCheck;
import com.offensia.burp.checks.ReflectedXssCheck;
import com.offensia.burp.checks.SqliErrorCheck;
import com.offensia.burp.checks.SsiInjectionCheck;
import com.offensia.burp.checks.SsrfOobCheck;
import com.offensia.burp.checks.SstiCheck;
import com.offensia.burp.checks.TimeBasedSqliCheck;
import com.offensia.burp.checks.XpathInjectionCheck;
import com.offensia.burp.checks.XxeOobCheck;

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
        api.extension().setName("OffensIA Scanner (Burp) v0.5.0");

        // One shared Collaborator client so out-of-band interactions survive the
        // whole scan session.
        CollaboratorClient collaborator = api.collaborator().createClient();

        api.scanner().registerPassiveScanCheck(new PassiveSignatures(), ScanCheckType.PER_REQUEST);
        api.scanner().registerPassiveScanCheck(new JwtPassiveCheck(), ScanCheckType.PER_REQUEST);

        api.scanner().registerActiveScanCheck(new CommandInjectionRecon(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SstiCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SqliErrorCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new PathTraversalCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new CrlfCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new OpenRedirectCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new ReflectedXssCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new LdapInjectionCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new XpathInjectionCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new HostHeaderCheck(), ScanCheckType.PER_HOST);
        api.scanner().registerActiveScanCheck(new NoSqlInjectionCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SsiInjectionCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new EmailHeaderInjectionCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new BooleanSqliCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new TimeBasedSqliCheck(), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new GraphqlIntrospectionCheck(), ScanCheckType.PER_REQUEST);
        api.scanner().registerActiveScanCheck(new CorsActiveCheck(), ScanCheckType.PER_REQUEST);
        api.scanner().registerActiveScanCheck(new CachePoisoningCheck(), ScanCheckType.PER_REQUEST);
        api.scanner().registerActiveScanCheck(new SensitiveFileCheck(), ScanCheckType.PER_HOST);
        api.scanner().registerActiveScanCheck(new OobRceCheck(collaborator), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new SsrfOobCheck(collaborator), ScanCheckType.PER_INSERTION_POINT);
        api.scanner().registerActiveScanCheck(new XxeOobCheck(collaborator), ScanCheckType.PER_REQUEST);

        api.logging().logToOutput(
                "OffensIA Scanner for Burp v0.5.0 loaded: passive (secrets, banners, deser, Spring4Shell, CORS, CSP, "
                        + "clickjacking, HSTS, mixed content, internal IPs, source maps, verbose errors, JWT, cookies/"
                        + "headers) + active in-band (command-injection recon, SSTI, SQLi error/boolean/time, NoSQL, LDAP, "
                        + "XPath, SSI, path traversal, CRLF, email header, open redirect, reflected XSS, host header, "
                        + "GraphQL introspection, active CORS, cache-poisoning candidate, sensitive-file exposure) + "
                        + "out-of-band (Log4Shell/Text4Shell RCE, SSRF, XXE) via Collaborator.");
    }
}
