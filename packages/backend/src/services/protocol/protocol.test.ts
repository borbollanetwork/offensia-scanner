import { describe, expect, it } from "vitest";

import type { LabConfig } from "shared";

import { RawHttpClient } from "./raw-http";
import { WebSocketClient } from "./websocket";
import { utf8ToBytes } from "../../utils/bytes";

const labConfig: LabConfig = {
  enabled: true,
  allowRawDesync: true,
  allowCommandProof: false,
  allowUploadExecution: false,
  maxParallel: 1,
};

// Raw TCP sockets and raw WebSocket handshakes require the Node `net`/`crypto`
// modules, which do not exist in the Caido QuickJS backend runtime. Both are
// neutralized: they throw only when invoked (never at module load), so the
// plugin still loads and the dependent checks degrade to a skip.

describe("RawHttpClient (neutralized in Caido sandbox)", () => {
  it("throws a sandbox error instead of opening a raw socket", async () => {
    const client = new RawHttpClient(labConfig, ["127.0.0.1"]);
    await expect(
      client.sendRaw({ host: "127.0.0.1", port: 80, tls: false, bytes: utf8ToBytes("GET / HTTP/1.1\r\n\r\n"), timeoutMs: 1000 }),
    ).rejects.toThrow(/sandbox/i);
  });
});

describe("WebSocketClient (neutralized in Caido sandbox)", () => {
  it("rejects an origin outside scope before attempting to connect", async () => {
    await expect(
      WebSocketClient.connect("ws://example.com/", { allowedOrigins: ["ws://127.0.0.1:1"] }),
    ).rejects.toThrow(/scope/i);
  });

  it("throws a sandbox error for an in-scope origin", async () => {
    const origin = "ws://127.0.0.1:1";
    await expect(
      WebSocketClient.connect(origin, { allowedOrigins: [origin] }),
    ).rejects.toThrow(/sandbox/i);
  });
});
