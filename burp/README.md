# OffensIA Scanner for Burp Suite

A Montoya-API reimplementation of the OffensIA engine for **Burp Suite** (the
main project is a Caido plugin; Burp does not run its TypeScript, so the checks
are re-authored in Java). This is **v0.3.0**.

**Passive** (`OffensIA passive signatures`): secrets in responses, server/version
banners including the **nginx2root** range and **Java4Shell** (Java app-server)
triage, **JSF / Java deserialization** markers, **Spring4Shell** data-binding
parameter paths, **CORS** misconfiguration, **weak CSP**, **clickjacking** (no
frame protection), **HSTS** not enforced, **mixed content**, **internal IP**
disclosure, **verbose error / stack-trace** disclosure, missing
`Secure`/`HttpOnly`/`SameSite` cookie flags, missing security headers, and
sensitive data in the URL. No values are copied into findings.

**Active, in-band:** benign command-injection recon (read-only), server-side
template injection, error-based SQL injection, **LDAP injection**, **XPath
injection**, path traversal, CRLF / response header injection, open redirect,
**reflected XSS**, and **host-header injection**.

**Active, out-of-band** (via **Burp Collaborator**, no command executed):
**Log4Shell** (CVE-2021-44228), **Text4Shell** (CVE-2022-42889), **SSRF** and
**XXE**.

> Run active checks only against targets you are authorised to test.

## Build

Requires a **JDK 21+** and **Gradle** (or the Gradle wrapper). The Montoya API is
`compileOnly` — Burp provides it at runtime, so the output jar has no bundled
dependencies.

```sh
cd burp
gradle jar           # or: ./gradlew jar  (if you add a wrapper)
# -> build/libs/offensia-burp-0.3.0.jar
```

If you have Gradle but no wrapper yet, generate one once with `gradle wrapper`.
The `build.gradle.kts` here needs **Gradle 7+** (for Java toolchains / Kotlin DSL).

### Without Gradle (plain javac)

If you only have a JDK 21+, compile against the Montoya API jar directly:

```sh
curl -L -o montoya-api.jar \
  https://repo1.maven.org/maven2/net/portswigger/burp/extensions/montoya-api/2026.7/montoya-api-2026.7.jar
javac -cp montoya-api.jar -d out $(find src -name '*.java')
jar --create --file offensia-burp-0.3.0.jar -C out .
```

A prebuilt `offensia-burp-0.3.0.jar` is also attached to the `burp-v0.3.0` release.

## Install in Burp

1. **Extensions → Installed → Add**.
2. Extension type: **Java**.
3. Select `build/libs/offensia-burp-0.3.0.jar`.
4. The Output tab shows `OffensIA Scanner for Burp v0.3.0 loaded …`.

The checks then run automatically during Burp's passive and active audits. Out-of-band
confirmation needs Burp Collaborator reachable (default public server is fine).

## Scope and roadmap

The project tracks a 33-family coverage target; the Burp extension grows toward
it in waves. **Wave 1 (v0.3.0)** added reflected XSS, LDAP and XPath injection,
host-header injection and XXE (OOB), plus the weak-CSP / clickjacking / HSTS /
mixed-content / internal-IP passive signals — on top of the v0.1–v0.2 base.

Not yet ported from the Caido line: HTTP request smuggling, web cache poisoning,
NoSQL injection, prototype pollution, GraphQL/JWT checks, the deeper SQLi engines
(boolean/time-based/OOB), stored/DOM/blind XSS (needs a browser), the OWASP API
authz families, OAuth/OIDC/SAML, business-logic/race, and the destructive/opt-in
proofs (Spring4Shell JSP, JSF deserialization DNS/RCE). Contributions welcome —
each check is an independent `PassiveScanCheck` / `ActiveScanCheck`, and the
in-band ones extend `AbstractInBandCheck`.

Author: **Renato Borbolla**. Part of the OffensIA project.
