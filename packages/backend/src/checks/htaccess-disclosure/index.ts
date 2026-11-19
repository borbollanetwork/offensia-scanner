import { continueWith, defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type ProbeEntry = {
  path: string;
  patterns: RegExp[];
  label: string;
};

const PROBES: ProbeEntry[] = [
  {
    path: "/.htaccess",
    patterns: [/RewriteRule/i, /RewriteCond/i, /AuthType/i, /Deny from/i, /Order\s+(allow|deny)/i],
    label: ".htaccess configuration",
  },
  {
    path: "/.htpasswd",
    patterns: [/^[a-zA-Z0-9._-]+:\$[a-zA-Z0-9]+\$/m, /^[a-zA-Z0-9._-]+:\{[A-Z]+\}/m],
    label: ".htpasswd credentials",
  },
  {
    path: "/web.config",
    patterns: [/<configuration>/i, /<system\.web>/i, /<system\.webServer>/i],
    label: "IIS web.config",
  },
  {
    path: "/crossdomain.xml",
    patterns: [/<cross-domain-policy>/i],
    label: "Flash crossdomain.xml",
  },
  {
    path: "/clientaccesspolicy.xml",
    patterns: [/<access-policy>/i, /<cross-domain-access>/i],
    label: "Silverlight clientaccesspolicy.xml",
  },
  {
    path: "/WEB-INF/web.xml",
    patterns: [/<web-app/i, /<servlet/i],
    label: "Java WEB-INF/web.xml",
  },
  {
    path: "/META-INF/MANIFEST.MF",
    patterns: [/Manifest-Version/i, /Main-Class/i],
    label: "Java META-INF/MANIFEST.MF",
  },
];

type State = {
  probes: ProbeEntry[];
};

export default defineCheck<State>(({ step }) => {
  step("probeFiles", async (state, context) => {
    if (state.probes.length === 0) {
      return done({ state });
    }

    const [current, ...remaining] = state.probes;
    if (current === undefined) {
      return done({ state });
    }

    try {
      const spec = context.target.request.toSpec();
      spec.setPath(current.path);
      spec.setMethod("GET");

      const { request, response } = await context.sdk.requests.send(spec);

      if (response !== undefined) {
        const statusCode = response.getCode();
        const body = response.getBody()?.toText() ?? "";

        if (statusCode === 200 && body.length > 0) {
          const matched = current.patterns.some((pattern) => pattern.test(body));

          if (matched) {
            return done({
              findings: [
                {
                  name: `Exposed Configuration: ${current.label}`,
                  description: `The file at \`${current.path}\` is publicly accessible and contains configuration data.\n\nThis may expose sensitive server configuration, authentication credentials, or application internals.`,
                  severity: Severity.MEDIUM,
                  correlation: {
                    requestID: request.getId(),
                    locations: [],
                  },
                },
              ],
              state: { probes: remaining },
            });
          }
        }
      }
    } catch {
      // continue
    }

    return continueWith({
      nextStep: "probeFiles",
      state: { probes: remaining },
    });
  });

  return {
    metadata: {
      id: "htaccess-disclosure",
      name: "Configuration File Disclosure",
      description:
        "Detects exposed .htaccess, web.config, crossdomain.xml, and Java deployment descriptors",
      type: "active",
      tags: [Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.MEDIUM],
      aggressivity: {
        minRequests: 1,
        maxRequests: PROBES.length,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      probes: [...PROBES],
    }),
  };
});
