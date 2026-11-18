import { createHmac } from "crypto";
import { describe, expect, it } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import { apiInventory, businessLogic, createWebSocketCheck, evaluatePostMessageOrigin, evaluateRace, evaluateReplay, evaluateWebSocketMessages, verifyWebhookSignature, websocketSecurity } from "./_definitions/protocol-logic";

describe("WebSocket and postMessage", () => {
  it("requires authorization on each message and after logout", () => {
    expect(evaluateWebSocketMessages({ handshakeAuthenticated: true, messageAuthorized: false, sessionActive: true })).toBe("validated");
    expect(evaluateWebSocketMessages({ handshakeAuthenticated: true, messageAuthorized: true, sessionActive: false })).toBe("validated");
    expect(evaluateWebSocketMessages({ handshakeAuthenticated: true, messageAuthorized: true, sessionActive: true })).toBe("not-applicable");
  });

  it("requires exact origin and a sink for postMessage", () => {
    expect(evaluatePostMessageOrigin({ origin: "https://app.example", expectedOrigin: "https://app.example", hasSink: true })).toBe(true);
    expect(evaluatePostMessageOrigin({ origin: "https://evil.example", expectedOrigin: "https://app.example", hasSink: true })).toBe(false);
    expect(evaluatePostMessageOrigin({ origin: "https://evil.example", expectedOrigin: "https://app.example", hasSink: false })).toBe(false);
  });

  it("registers the WebSocket check", () => {
    expect(websocketSecurity.metadata.id).toBe("websocket-security");
  });

  it("does not validate an authorized WebSocket message", async () => {
    const context = {
      target: { request: { getId: () => "request-1" } },
      config: { motor: { browser: { allowedOrigins: ["ws://127.0.0.1"] } }, aggressivity: ScanAggressivity.LOW },
      sdk: { requests: { send: async () => ({
        request: { getId: () => "probe-1" },
        response: { getCode: () => 200, getBody: () => ({ toText: () => "authorized:true sessionActive:true" }) },
      }) } },
    } as unknown as RuntimeContext;
    const task = createWebSocketCheck({ connect: async () => ({
      send: () => undefined,
      on: (_event: string, callback: (data: string) => void) => callback("authorized:true sessionActive:true"),
      close: () => undefined,
    }) as never }).create(context);
    await task.tick();
    expect(task.getFindings()).toHaveLength(0);
  });
});

describe("business logic and race", () => {
  it("detects a violated single-use invariant with N=2", () => {
    expect(evaluateRace({ allowedEffects: 1, effects: 2 })).toBe(true);
    expect(evaluateRace({ allowedEffects: 1, effects: 1 })).toBe(false);
  });

  it("registers business logic", () => {
    expect(businessLogic.metadata.id).toBe("business-logic");
  });
});

describe("API inventory", () => {
  it("registers API inventory", () => {
    expect(apiInventory.metadata.id).toBe("api-inventory");
  });

  it("requires an independent read of the unexpected property", async () => {
    let index = 0;
    const task = apiInventory.create({
      target: { request: {
        getId: () => "request-1",
        getQuery: () => "input=1",
        getBody: () => undefined,
        getMethod: () => "GET",
        toSpec: () => ({ setQuery: () => undefined }),
      } },
      config: { aggressivity: ScanAggressivity.LOW },
      sdk: { requests: { send: async () => ({
        request: { getId: () => "probe-1" },
        response: { getCode: () => 200, getBody: () => ({ toText: () => index++ === 0 ? "ok" : "{\"unexpected\":true}" }) },
      }) } },
    } as unknown as RuntimeContext);
    await task.tick();
    await task.tick();
    await task.tick();
    await task.tick();
    expect(task.getFindings()[0]?.validationStatus).toBe("validated");
  });
});

describe("webhooks", () => {
  it("verifies the raw body signature", () => {
    const body = "{\"event\":\"test\"}";
    const signature = createHmac("sha256", "test-secret").update(body).digest("hex");
    expect(verifyWebhookSignature(body, signature, "test-secret")).toBe(true);
    expect(verifyWebhookSignature(`${body} `, signature, "test-secret")).toBe(false);
  });

  it("detects duplicate effects on replay", () => {
    expect(evaluateReplay({ effects: 2 })).toBe(true);
    expect(evaluateReplay({ effects: 1 })).toBe(false);
  });
});
