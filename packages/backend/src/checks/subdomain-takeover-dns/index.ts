import { defineCheck, done, Severity } from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type State = Record<never, never>;

type Fingerprint = {
  provider: string;
  // All substrings in `all` must be present; any of `any` triggers too.
  all?: string[];
  any?: string[];
};

const FINGERPRINTS: Fingerprint[] = [
  { provider: "GitHub Pages", any: ["There isn't a GitHub Pages site here"] },
  { provider: "AWS S3", all: ["NoSuchBucket", "s3"] },
  { provider: "AWS S3", any: ["The specified bucket does not exist"] },
  {
    provider: "Heroku",
    any: ["No Such App", "herokucdn.com/error-pages/no-such-app.html"],
  },
  { provider: "Fastly", any: ["Fastly error: unknown domain"] },
  {
    provider: "CloudFront",
    all: ["The request could not be satisfied", "CloudFront"],
  },
  { provider: "Shopify", any: ["Sorry, this shop is currently unavailable"] },
  { provider: "Bitbucket / GitHub", any: ["Repository not found"] },
  { provider: "Surge.sh", all: ["project not found", "surge.sh"] },
  { provider: "WordPress", all: ["Do you want to register", "wordpress.com"] },
  {
    provider: "YouTrack",
    any: ["is not a registered InCloud YouTrack"],
  },
  {
    provider: "UserVoice",
    any: ["This UserVoice subdomain is currently available"],
  },
  { provider: "Vercel", all: ["Unrecognized domain", "now.sh"] },
  { provider: "Vercel", all: ["Unrecognized domain", "Vercel"] },
  { provider: "Tumblr / Feedpress", any: ["The feed has not been found."] },
];

export default defineCheck<State>(({ step }) => {
  step("matchFingerprints", (state, context) => {
    const { response, request } = context.target;

    if (response === undefined) {
      return done({ state });
    }

    const body = response.getBody()?.toText();
    if (body === undefined || body.length === 0) {
      return done({ state });
    }

    const status = response.getCode();
    // Reduce false positives: takeover pages are typically errors or short.
    const likelyTakeoverContext = status >= 400 || body.length < 2000;

    const findings: import("engine").Finding[] = [];
    const seenProviders = new Set<string>();

    for (const fp of FINGERPRINTS) {
      if (seenProviders.has(fp.provider)) {
        continue;
      }

      const allMatch =
        fp.all !== undefined && fp.all.every((s) => body.includes(s));
      const anyMatch =
        fp.any !== undefined && fp.any.some((s) => body.includes(s));

      if (allMatch || anyMatch) {
        if (!likelyTakeoverContext) {
          continue;
        }
        seenProviders.add(fp.provider);
        findings.push({
          name: `Potential Subdomain Takeover (${fp.provider})`,
          description: `The response contains a fingerprint associated with an unclaimed **${fp.provider}** resource. If this host points (via CNAME/DNS) to a de-provisioned ${fp.provider} resource, an attacker may be able to claim it and serve content from this domain.\n\n**Provider:** ${fp.provider}\n**Response status:** ${status}\n\nVerify the DNS record and confirm whether the referenced resource is unclaimed.`,
          severity: Severity.HIGH,
          correlation: {
            requestID: request.getId(),
            locations: [],
          },
        });
      }
    }

    if (findings.length === 0) {
      return done({ state });
    }

    return done({ findings, state });
  });

  return {
    metadata: {
      id: "subdomain-takeover-dns",
      name: "Subdomain Takeover Fingerprint",
      description:
        "Detects response fingerprints of unclaimed third-party services that may allow subdomain takeover",
      type: "passive",
      tags: [Tags.SUBDOMAIN_TAKEOVER, Tags.INFRASTRUCTURE],
      severities: [Severity.HIGH],
      aggressivity: {
        minRequests: 0,
        maxRequests: 0,
      },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({}),
  };
});
