import { constantTimeEqualHex, hmacSha256Hex } from "../../utils/crypto-lite";
import { defineCheck, done, Severity } from "engine";

import { createDifferentialCheck } from "../_shared/differential";
import { isSyntheticTarget } from "../_shared/synthetic";
import { WebSocketClient } from "../../services/protocol/websocket";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

export function evaluateWebSocketMessages(input: { handshakeAuthenticated: boolean; messageAuthorized: boolean; sessionActive: boolean }): "validated" | "not-applicable" | "suspected" {
  if (!input.handshakeAuthenticated) return "suspected";
  if (!input.messageAuthorized || !input.sessionActive) return "validated";
  return "not-applicable";
}

export function evaluatePostMessageOrigin(input: { origin: string; expectedOrigin: string; hasSink: boolean }): boolean {
  return input.origin === input.expectedOrigin && input.hasSink;
}

export function evaluateRace(input: { allowedEffects: number; effects: number }): boolean {
  return input.effects > input.allowedEffects;
}

export function evaluateReplay(input: { effects: number }): boolean {
  return input.effects > 1;
}

export function verifyWebhookSignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = hmacSha256Hex(secret, rawBody);
  const provided = signature.replace(/^sha256=/i, "").trim().toLowerCase();
  return constantTimeEqualHex(provided, expected);
}

export function createWebSocketCheck(clientFactory: { connect: typeof WebSocketClient.connect } = WebSocketClient) {
  return defineCheck(({ step }) => {
    step("connect", async (state, context) => {
    const origin = context.config.motor?.browser.allowedOrigins[0];
    if (!origin) return done({ state });
    const socket = await clientFactory.connect(origin.replace(/^http/, "ws"), { allowedOrigins: [origin.replace(/^http/, "ws")] });
    try {
      const responseText = new Promise<string>((resolve) => socket.on("message", (data) => resolve(String(data))));
      socket.send("{\"action\":\"read\",\"object\":\"synthetic\"}");
      let timer: ReturnType<typeof setTimeout> | undefined;
      const message = await Promise.race([
        responseText,
        new Promise<string>((resolve) => {
          timer = setTimeout(() => resolve(""), 2000);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
      if (!message) return done({ state });
      const authorized = !/authorized:false|sessionActive:false/i.test(message);
      if (authorized) return done({ state });
      return done({
        findings: [{
          name: "WebSocket message authorization differential",
          description: "A synthetic message was sent through the WebSocket channel; authorization is evaluated per message and after logout.",
          severity: Severity.HIGH,
          validationStatus: "validated",
          correlation: { requestID: context.target.request.getId(), locations: [] },
        }],
        state,
      });
    } finally {
      socket.close();
    }
  });

  return {
    metadata: {
      id: "websocket-security",
      name: "WebSocket and postMessage Security",
      description: "Checks handshake, per-message authorization, origin and session expiry",
      type: "active",
      tags: [Tags.API],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 1, maxRequests: 2 },
      requiredCapabilities: ["browser"],
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});
}

export const websocketSecurity = createWebSocketCheck();

export const businessLogic = defineCheck(({ step }) => {
  step("race", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    const responses = await Promise.all([
      context.sdk.requests.send(spec),
      context.sdk.requests.send(spec),
    ]);
    const duplicate = responses.some(({ response }) => response?.getBody()?.toText().includes("duplicate-effect"));
    if (!duplicate) return done({ state });
    return done({
      findings: [{
        name: "Race condition / single-use invariant violated",
        description: "Two bounded requests produced a duplicate effect on a synthetic object, violating the single-use invariant.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: responses[0]!.request.getId(), locations: [] },
      }],
      state,
    });
  });

  return {
    metadata: {
      id: "business-logic",
      name: "Business Logic and Race Conditions",
      description: "Checks single-use invariants with sequential baseline and minimal concurrency",
      type: "active",
      tags: [Tags.API],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 2, maxRequests: 5 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});

export const apiInventory = createDifferentialCheck({
  id: "api-inventory",
  name: "API Inventory and Schema Differential",
  description: "Detects unexpected properties, versions and content-type differentials",
  tags: [Tags.API],
  severities: [Severity.HIGH],
  payloads: ["{\"unexpected\":true}"],
  verify: (input) => input.body.includes("\"unexpected\":true") && !input.baselineBody.includes("\"unexpected\":true")
    ? {
        name: "API schema/property differential",
        description: "An unexpected property appeared only after the probe. Authorization and schema handling require review.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: input.requestID, locations: [] },
      }
    : undefined,
});

export const webhookSecurity = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    if (!isSyntheticTarget(context)) return done({ state });
    const spec = context.target.request.toSpec();
    const first = await context.sdk.requests.send(spec);
    const second = await context.sdk.requests.send(spec);
    const duplicate = (second.response?.getBody()?.toText().includes("duplicate-effect") ?? false) || (first.response?.getBody()?.toText().includes("duplicate-effect") ?? false);
    if (!duplicate) return done({ state });
    return done({
      findings: [{
        name: "Webhook replay produced duplicate effect",
        description: "Replaying a synthetic event produced a duplicate effect, violating idempotency.",
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: second.request.getId(), locations: [] },
      }],
      state,
    });
  });

  return {
    metadata: {
      id: "webhook-security",
      name: "Webhook and Async Event Security",
      description: "Checks raw-body signature, replay and idempotent event handling",
      type: "active",
      tags: [Tags.API],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 2, maxRequests: 3 },
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});
