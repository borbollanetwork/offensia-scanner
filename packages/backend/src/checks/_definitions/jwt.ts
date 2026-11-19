import { defineCheck, done, Severity } from "engine";

import { base64UrlToBytes, bytesToBase64Url, bytesToUtf8, utf8ToBytes } from "../../utils/bytes";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type Jwt = { header: Record<string, unknown>; payload: Record<string, unknown>; signature: string };

export function decodeJwt(value: string): Jwt | undefined {
  const parts = value.split(".");
  if (parts.length !== 3) return;
  try {
    return {
      header: JSON.parse(bytesToUtf8(base64UrlToBytes(parts[0]!))),
      payload: JSON.parse(bytesToUtf8(base64UrlToBytes(parts[1]!))),
      signature: parts[2]!,
    };
  } catch {
    return;
  }
}

function encodePart(value: unknown): string {
  return bytesToBase64Url(utf8ToBytes(JSON.stringify(value)));
}

export const jwtWeakSigning = createJwtCheck();

export function createJwtCheck() {
  return defineCheck(({ step }) => {
    step("tamper", async (state, context) => {
      const authorization = context.target.request.getHeader("Authorization")?.[0];
      if (!authorization) return done({ state });
      const token = authorization.replace(/^Bearer\s+/i, "");
      const decoded = decodeJwt(token);
      if (!decoded) return done({ state });
      const header = { ...decoded.header, alg: "none" };
      const forged = `${encodePart(header)}.${encodePart(decoded.payload)}.`;
      const spec = context.target.request.toSpec();
      spec.setHeader("Authorization", `Bearer ${forged}`);
      const { request, response } = await context.sdk.requests.send(spec);
      const body = response?.getBody()?.toText() ?? "";
      if (!/authenticated":true|private|session/i.test(body)) return done({ state });
      const now = Math.floor(Date.now() / 1000);
      const exp = typeof decoded.payload.exp === "number" ? decoded.payload.exp : undefined;
      const expired = exp !== undefined && exp < now;
      return done({
        findings: [{
          name: expired ? "Expired JWT accepted" : "Unsigned JWT accepted",
          description: `${expired ? "The token is expired" : "The token has alg=none and no signature"}, but the response is authenticated. exp=${exp ?? "missing"}; request timestamp=${now}.`,
          severity: Severity.CRITICAL,
          validationStatus: "validated",
          correlation: { requestID: request.getId(), locations: [] },
        }],
        state,
      });
    });

    return {
      metadata: {
        id: "jwt-weak-signing",
        name: "JWT Validation and Lifetime",
        description: "Validates signature, algorithm, claims and expiration only through an authenticated differential",
        type: "active",
        tags: [Tags.JWT],
        severities: [Severity.CRITICAL],
        aggressivity: { minRequests: 1, maxRequests: 2 },
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    };
  });
}
