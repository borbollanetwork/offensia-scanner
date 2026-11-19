# OffensIA Scanner for Burp Suite

A Montoya-API reimplementation of the OffensIA engine for **Burp Suite** (the
main project is a Caido plugin; Burp does not run its TypeScript, so the checks
are re-authored in Java). This is **v0.2.0**.

**Passive** (`OffensIA passive signatures`): secrets in responses, server/version
banners including the **nginx2root** range and **Java4Shell** (Java app-server)
triage, **JSF / Java deserialization** markers, **Spring4Shell** data-binding
parameter paths, **CORS** misconfiguration, **verbose error / stack-trace**
disclosure, missing `Secure`/`HttpOnly`/`SameSite` cookie flags, missing security
headers, and sensitive data in the URL. No values are copied into findings.

**Active, in-band:** benign command-injection recon (read-only), server-side
template injection, error-based SQL injection, path traversal, CRLF / response
header injection, and open redirect.

**Active, out-of-band** (via **Burp Collaborator**, no command executed):
**Log4Shell** (CVE-2021-44228), **Text4Shell** (CVE-2022-42889) and **SSRF**.

> Run active checks only against targets you are authorised to test.

## Build

Requires a **JDK 21+** and **Gradle** (or the Gradle wrapper). The Montoya API is
`compileOnly` — Burp provides it at runtime, so the output jar has no bundled
dependencies.

```sh
cd burp
gradle jar           # or: ./gradlew jar  (if you add a wrapper)
# -> build/libs/offensia-burp-0.2.0.jar
```

If you have Gradle but no wrapper yet, generate one once with `gradle wrapper`.
The `build.gradle.kts` here needs **Gradle 7+** (for Java toolchains / Kotlin DSL).

### Without Gradle (plain javac)

If you only have a JDK 21+, compile against the Montoya API jar directly:

```sh
curl -L -o montoya-api.jar \
  https://repo1.maven.org/maven2/net/portswigger/burp/extensions/montoya-api/2026.7/montoya-api-2026.7.jar
javac -cp montoya-api.jar -d out $(find src -name '*.java')
jar --create --file offensia-burp-0.2.0.jar -C out .
```

A prebuilt `offensia-burp-0.2.0.jar` is also attached to the `burp-v0.2.0` release.

## Install in Burp

1. **Extensions → Installed → Add**.
2. Extension type: **Java**.
3. Select `build/libs/offensia-burp-0.2.0.jar`.
4. The Output tab shows `OffensIA Scanner for Burp v0.2.0 loaded …`.

The checks then run automatically during Burp's passive and active audits. Out-of-band
confirmation needs Burp Collaborator reachable (default public server is fine).

## Scope and roadmap

v0.2.0 adds the SSTI, error-based SQLi, path-traversal, CRLF and open-redirect
in-band checks, SSRF over Collaborator, and CORS / verbose-error passive
signatures, on top of the v0.1.0 base. Not yet ported from the Caido line:
Spring4Shell JSP proof and the JSF deserialization DNS/RCE proofs (both
destructive/opt-in), NoSQL/LDAP/XPath/SSI injections, the deeper SQLi engines
(boolean/time-based), and the finding-investigation workflow. Contributions
welcome — each check is an independent `PassiveScanCheck` / `ActiveScanCheck`,
and the in-band ones extend `AbstractInBandCheck`.

Author: **Renato Borbolla**. Part of the OffensIA project.
