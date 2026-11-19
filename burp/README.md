# OffensIA Scanner for Burp Suite

A Montoya-API reimplementation of the OffensIA engine for **Burp Suite** (the
main project is a Caido plugin; Burp does not run its TypeScript, so the checks
are re-authored in Java). This is **v0.1.0**, a curated subset:

- **Passive signatures** (`OffensIA passive signatures`): secrets in responses,
  server/version banners including the **nginx2root** range and **Java4Shell**
  (Java app-server) triage, **JSF / Java deserialization** markers, **Spring4Shell**
  data-binding parameter paths, missing `Secure`/`HttpOnly`/`SameSite` cookie
  flags, missing security headers, and sensitive data in the URL. No values are
  copied into findings.
- **Benign command-injection recon** (active): on an in-band injection point it
  runs **read-only** recon (identity, hostname, working directory) between unique
  markers — no writes, no shell — and reports confirmed RCE on a marker round-trip.
- **Out-of-band RCE** (active): **Log4Shell** (CVE-2021-44228) and **Text4Shell**
  (CVE-2022-42889) confirmed through **Burp Collaborator** (no command executed).

> Run active checks only against targets you are authorised to test.

## Build

Requires a **JDK 21+** and **Gradle** (or the Gradle wrapper). The Montoya API is
`compileOnly` — Burp provides it at runtime, so the output jar has no bundled
dependencies.

```sh
cd burp
gradle jar           # or: ./gradlew jar  (if you add a wrapper)
# -> build/libs/offensia-burp-0.1.0.jar
```

If you have Gradle but no wrapper yet, generate one once with `gradle wrapper`.
The `build.gradle.kts` here needs **Gradle 7+** (for Java toolchains / Kotlin DSL).

### Without Gradle (plain javac)

If you only have a JDK 21+, compile against the Montoya API jar directly:

```sh
curl -L -o montoya-api.jar \
  https://repo1.maven.org/maven2/net/portswigger/burp/extensions/montoya-api/2026.7/montoya-api-2026.7.jar
javac -cp montoya-api.jar -d out $(find src -name '*.java')
jar --create --file offensia-burp-0.1.0.jar -C out .
```

A prebuilt `offensia-burp-0.1.0.jar` is also attached to the `burp-v0.1.0` release.

## Install in Burp

1. **Extensions → Installed → Add**.
2. Extension type: **Java**.
3. Select `build/libs/offensia-burp-0.1.0.jar`.
4. The Output tab shows `OffensIA Scanner for Burp v0.1.0 loaded …`.

The checks then run automatically during Burp's passive and active audits. Out-of-band
confirmation needs Burp Collaborator reachable (default public server is fine).

## Scope and roadmap

v0.1.0 covers the headline passive signatures plus the benign command-injection
and OOB RCE active checks. Not yet ported from the Caido line: Spring4Shell JSP
proof, the JSF deserialization DNS/RCE proofs, SSRF/SSTI/SQLi engines, and the
finding-investigation workflow. Contributions welcome — each check is an
independent `PassiveScanCheck` / `ActiveScanCheck`.

Author: **Renato Borbolla**. Part of the OffensIA project.
