import { continueWith, defineCheck, done, Severity } from "engine";

import {
  extractParameters,
  hasParameters,
  type Parameter,
} from "../../utils";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = {
  testParams: Parameter[];
  currentParamIndex: number;
};

const EMAIL_PARAM_NAMES = [
  "email",
  "to",
  "from",
  "cc",
  "bcc",
  "replyto",
  "reply_to",
  "sender",
  "recipient",
  "mail",
];

const INJECTED_ADDR = "injected@evil.com";

const PAYLOADS = [
  `test@test.com%0d%0aBcc:${INJECTED_ADDR}`,
  `test@test.com\r\nBcc:${INJECTED_ADDR}`,
  `test@test.com%0aCc:${INJECTED_ADDR}`,
];

const MAIL_ERROR_SIGNATURES = [
  "mail()",
  "sendmail",
  "SMTP",
  "Invalid header",
  "header injection",
];

const EMAIL_VALUE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function looksLikeEmailParam(param: Parameter): boolean {
  const name = param.name.toLowerCase();
  if (EMAIL_PARAM_NAMES.some((n) => name.includes(n))) return true;
  return EMAIL_VALUE.test(param.value);
}

export default defineCheck<State>(({ step }) => {
  step("findParameters", (state, context) => {
    const testParams = extractParameters(context).filter(looksLikeEmailParam);

    if (testParams.length === 0) {
      return done({ state });
    }

    return continueWith({
      nextStep: "testParam",
      state: {
        ...state,
        testParams,
        currentParamIndex: 0,
      },
    });
  });

  step("testParam", async (state, context) => {
    if (
      state.testParams.length === 0 ||
      state.currentParamIndex >= state.testParams.length
    ) {
      return done({ state });
    }

    const currentParam = state.testParams[state.currentParamIndex];
    if (currentParam === undefined) {
      return done({ state });
    }

    const advance = () =>
      continueWith({
        nextStep: "testParam",
        state: {
          ...state,
          currentParamIndex: state.currentParamIndex + 1,
        },
      });

    const originalBody = context.target.response?.getBody()?.toText() ?? "";

    for (const payload of PAYLOADS) {
      const { request, response } = await context.sdk.requests.send(
        currentParam.inject(payload),
      );
      const body = response?.getBody()?.toText();
      if (body === undefined) continue;

      // Low-FP: only flag when the injected address / header keyword is
      // reflected, or a mail error signature appears that wasn't in baseline.
      const reflectedInjection =
        body.includes(INJECTED_ADDR) || /\b(Bcc|Cc):/.test(body);

      const newMailError = MAIL_ERROR_SIGNATURES.find(
        (sig) => body.includes(sig) && !originalBody.includes(sig),
      );

      if (reflectedInjection || newMailError !== undefined) {
        const evidence = reflectedInjection
          ? `The injected recipient header (\`${INJECTED_ADDR}\`) was reflected in the response, indicating the CRLF sequence was not stripped.`
          : `A mail-handling error signature (\`${newMailError}\`) appeared that was not present in the baseline response.`;

        return done({
          findings: [
            {
              name:
                "Email Header Injection in parameter '" +
                currentParam.name +
                "'",
              description: `Parameter \`${currentParam.name}\` in ${currentParam.source} is vulnerable to email/SMTP header injection. ${evidence}\n\n**Payload used:**\n\`\`\`\n${payload}\n\`\`\``,
              severity: Severity.MEDIUM,
              correlation: {
                requestID: request.getId(),
                locations: [],
              },
            },
          ],
          state,
        });
      }
    }

    return advance();
  });

  return {
    metadata: {
      id: "email-header-injection",
      name: "Email Header Injection",
      description:
        "Detects email/SMTP header injection in mail-related parameters via reflected injected headers or mail error signatures",
      type: "active",
      tags: [Tags.EMAIL, Tags.CRLF, Tags.INJECTION],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: "Infinity",
      },
    },
    dedupeKey: keyStrategy()
      .withMethod()
      .withHost()
      .withPort()
      .withPath()
      .build(),
    initState: () => ({
      testParams: [],
      currentParamIndex: 0,
    }),
    when: (target) => hasParameters(target),
  };
});
