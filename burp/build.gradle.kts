plugins {
    java
}

group = "com.offensia"
version = "0.1.0"

java {
    toolchain {
        // Burp (and the Montoya API) runs on Java 21+.
        languageVersion.set(JavaLanguageVersion.of(21))
    }
}

repositories {
    mavenCentral()
}

dependencies {
    // Provided by Burp at runtime — never bundled into the extension jar.
    compileOnly("net.portswigger.burp.extensions:montoya-api:2026.7")
}

tasks.jar {
    archiveBaseName.set("offensia-burp")
    // The extension has no runtime dependencies of its own (montoya-api is
    // compileOnly), so a plain jar is the loadable Burp extension.
    manifest {
        attributes("Implementation-Title" to "OffensIA Scanner for Burp", "Implementation-Version" to version)
    }
}
