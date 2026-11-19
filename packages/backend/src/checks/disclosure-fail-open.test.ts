import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import { backupFiles, debugPanelDiscovery, sourceMapDisclosure, verboseErrorDisclosure } from "./_definitions/disclosure";
import { failOpenCheck } from "./_definitions/core";

function context(body: string) {
  const spec = { setBody: () => undefined, setHeader: () => undefined, setQuery: () => undefined, setPath: () => undefined };
  return {
    target: {
      request: {
        toSpec: () => spec,
        getBody: () => undefined,
        getQuery: () => "input=1",
        getMethod: () => "GET",
        getId: () => "request-1",
      },
      response: { getBody: () => ({ toText: () => body }) },
    },
    config: { aggressivity: ScanAggressivity.LOW },
    sdk: { requests: { send: async () => ({
      request: { getId: () => "probe-1" },
      response: { getCode: () => 200, getBody: () => ({ toText: () => body }) },
    }) } },
  } as unknown as RuntimeContext;
}

describe("disclosure", () => {
  it("validates sensitive backup content without using the secret", async () => {
    const task = backupFiles.create(context("DB_PASSWORD=secret"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("does not treat a debug endpoint alone as sensitive", async () => {
    const task = debugPanelDiscovery.create(context("actuator/env"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("informational");
  });

  it("validates verbose internals in errors", async () => {
    const task = verboseErrorDisclosure.create(context("java.sql.SQLException at com.example.Repository"));
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });

  it("treats source map routes as informational and secrets as validated", async () => {
    const informational = sourceMapDisclosure.create(context("//# sourceMappingURL=app.js.map"));
    await informational.tick();
    expect(informational.getFindings()[0]?.validationStatus).toBe("informational");
    const secrets = sourceMapDisclosure.create(context("sourceMappingURL secret_key=abc123"));
    await secrets.tick();
    expect(secrets.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("disclosure false positives", () => {
  it("does not validate password inputs or jQuery as secrets", async () => {
    const login = backupFiles.create(context("<input type=password name=password> jQuery"));
    await login.tick();
    expect(login.getFindings()).toHaveLength(0);
    const jquery = verboseErrorDisclosure.create(context("jQuery ready"));
    await jquery.tick();
    expect(jquery.getFindings()).toHaveLength(0);
  });
});

describe("fail-open", () => {
  it("does not call a generic 5xx an RCE", async () => {
    const task = failOpenCheck.create(context("failure"));
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});
