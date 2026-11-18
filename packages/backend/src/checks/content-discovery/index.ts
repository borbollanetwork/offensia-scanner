import {
  continueWith,
  defineCheck,
  done,
  ScanAggressivity,
  Severity,
} from "engine";

import { keyStrategy } from "../../utils/key";
import { scanSensitiveBody } from "../sensitive-discoverer";
import { Tags } from "../tags";
import { WORDLIST } from "./wordlist";
import { discoveryCandidates, htmlCandidates, javascriptCandidates, localPath, type DiscoveryCandidate } from "./sources";

type State = {
  candidates: DiscoveryCandidate[];
  index: number;
  baselineStatus: number | undefined;
  baselineLength: number | undefined;
  origin: string;
  maxDepth: number;
  crawlCap: number;
};

// Server-error bodies that are themselves a finding (reveal internals).
const ERROR_SIGNATURES: { re: RegExp; what: string }[] = [
  { re: /SQL syntax|SQLSTATE|ORA-\d{5}|PostgreSQL.*ERROR|SQLite\/JDBC/i, what: "SQL error" },
  { re: /Traceback \(most recent call last\)/i, what: "Python traceback" },
  { re: /at java\.|at org\.|\.java:\d+\)/i, what: "Java stack trace" },
  { re: /System\.\w+Exception|at System\./i, what: ".NET exception" },
  { re: /Fatal error:|Warning: .*on line \d+|Stack trace:/i, what: "PHP error" },
  { re: /ActiveRecord::|NoMethodError|\.rb:\d+:in/i, what: "Ruby error" },
  { re: /goroutine \d+ \[|panic:/i, what: "Go panic" },
  { re: /Exception in thread|java\.lang\./i, what: "Java exception" },
];

// 200-content classifiers that escalate severity with conviction.
function classify200(
  path: string,
  body: string,
): { severity: Severity; note: string } {
  const low = path.toLowerCase();
  if (
    (low.includes("info.php") || low.includes("phpinfo")) &&
    /phpinfo\(\)|PHP Version|php\.ini|Zend Engine/i.test(body)
  ) {
    return { severity: Severity.HIGH, note: "phpinfo() output exposed — leaks full PHP/env configuration." };
  }
  if (low.includes(".git") && /ref:\s|\[core\]|repositoryformatversion/i.test(body)) {
    return { severity: Severity.HIGH, note: "Exposed .git metadata — source code may be reconstructable." };
  }
  if ((low.includes(".env") || low.endsWith("env")) && /^[A-Z0-9_]+=|APP_KEY|DB_(HOST|PASSWORD|USERNAME)|SECRET/im.test(body)) {
    return { severity: Severity.CRITICAL, note: "Exposed .env — application secrets/credentials disclosed." };
  }
  if (/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(body)) {
    return { severity: Severity.CRITICAL, note: "Private key material exposed." };
  }
  if ((low.includes("backup") || low.endsWith(".bak") || low.includes(".sql") || low.includes("dump")) && body.length > 0) {
    return { severity: Severity.HIGH, note: "Backup/database artifact reachable — may expose data or credentials." };
  }
  if (low.includes("wp-config") && /DB_PASSWORD|DB_NAME|AUTH_KEY/i.test(body)) {
    return { severity: Severity.CRITICAL, note: "wp-config contents exposed — database credentials disclosed." };
  }
  if ((low.includes(".htpasswd") || low.includes(".git-credentials")) && body.length > 0) {
    return { severity: Severity.HIGH, note: "Credential file reachable." };
  }
  if (low.includes("admin") || low.includes("dashboard") || low.includes("phpmyadmin") || low.includes("adminer")) {
    return { severity: Severity.LOW, note: "Administrative interface reachable — review authentication." };
  }
  return { severity: Severity.LOW, note: "Review whether this resource should be publicly reachable." };
}

function limitForAggressivity(aggr: ScanAggressivity): number {
  switch (aggr) {
    case ScanAggressivity.LOW:
      return 60;
    case ScanAggressivity.MEDIUM:
      return 200;
    case ScanAggressivity.HIGH:
      return WORDLIST.length;
    default:
      return 60;
  }
}

export default defineCheck<State>(({ step }) => {
  step("baseline", async (state, context) => {
    const spec = context.target.request.toSpec();
    const base = context.target.request.getPath().replace(/\/[^/]*$/, "/");
    spec.setMethod("GET");
    spec.setPath(`${base}oai-nope-${Date.now().toString(36)}-zzz`);
    spec.setQuery("");

    let baselineStatus: number | undefined;
    let baselineLength: number | undefined;
    try {
      const { response } = await context.sdk.requests.send(spec);
      if (response !== undefined) {
        baselineStatus = response.getCode();
        baselineLength = response.getBody()?.toText()?.length ?? 0;
      }
    } catch {
      // ignore
    }

    const target = context.target.request;
    const scheme = target.getTls() ? "https" : "http";
    const defaultPort = target.getTls() ? 443 : 80;
    const origin = `${scheme}://${target.getHost()}${target.getPort() === defaultPort ? "" : `:${target.getPort()}`}`;
    const fetchText = async (path: string): Promise<string> => {
      const sourceSpec = target.toSpec();
      sourceSpec.setMethod("GET");
      sourceSpec.setPath(path);
      sourceSpec.setQuery("");
      sourceSpec.setBody("");
      try {
        const { response } = await context.sdk.requests.send(sourceSpec);
        return response?.getCode() === 200 ? response.getBody()?.toText() ?? "" : "";
      } catch {
        return "";
      }
    };
    const robots = await fetchText("/robots.txt");
    const sitemap = await fetchText("/sitemap.xml");
    const limit = limitForAggressivity(context.config.aggressivity);
    const profile = context.config.profile;
    const crawlCap = profile === "bug-bounty" ? 250 : profile === "try-harder" ? 160
      : profile === "aggressive" ? 100 : profile === "medium" ? 60 : 30;
    const declared = discoveryCandidates(robots, sitemap, origin, crawlCap);
    const seen = new Set(declared.map((item) => item.path));
    const candidates = [...declared];
    const maxDepth = profile === "bug-bounty" ? 5 : profile === "try-harder" ? 4
      : context.config.aggressivity === ScanAggressivity.HIGH ? 3
      : context.config.aggressivity === ScanAggressivity.MEDIUM ? 2 : 1;
    const startBody = context.target.response?.getBody()?.toText() ?? "";
    for (const item of htmlCandidates(startBody, target.getPath(), origin, crawlCap)) {
      if (!seen.has(item.path)) {
        seen.add(item.path);
        candidates.push({ ...item, depth: 1 });
      }
    }
    for (const word of WORDLIST.slice(0, limit)) {
      const path = `/${word.replace(/^\/+/, "")}`;
      if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
      if (!seen.has(path)) {
        seen.add(path);
        candidates.push({ path, source: "wordlist" });
      }
    }
    return continueWith({
      nextStep: "probe",
      state: {
        candidates,
        index: 0,
        baselineStatus,
        baselineLength,
        origin,
        maxDepth,
        crawlCap,
      },
    });
  });

  step("probe", async (state, context) => {
    if (state.index >= state.candidates.length) {
      return done({ state });
    }

    const candidate = state.candidates[state.index];
    if (candidate === undefined) return done({ state });
    const { path, source } = candidate;
    const nextState = { ...state, index: state.index + 1, candidates: [...state.candidates] };

    const spec = context.target.request.toSpec();
    spec.setMethod("GET");
    const url = new URL(path, state.origin);
    spec.setPath(url.pathname);
    spec.setQuery(url.search.slice(1));
    spec.setBody("");

    try {
      const { request, response } = await context.sdk.requests.send(spec);
      if (response !== undefined) {
        const status = response.getCode();
        const body = response.getBody()?.toText() ?? "";
        const bodyLen = body.length;

        if (status >= 300 && status < 400 && (candidate.depth ?? 0) < state.maxDepth) {
          const location = response.getHeader("Location")?.[0];
          const redirected = location && localPath(location, state.origin, url.href);
          if (redirected && !nextState.candidates.some((item) => item.path === redirected)) {
            nextState.candidates.splice(nextState.index, 0, {
              path: redirected, source, depth: (candidate.depth ?? 0) + 1,
            });
          }
        }

        // 200 OK → discovered resource (unless it mirrors a soft-404 baseline).
        if (
          status === 200 &&
          !(
            state.baselineStatus === 200 &&
            state.baselineLength !== undefined &&
            Math.abs(bodyLen - state.baselineLength) < 32
          )
        ) {
          const contentType = response.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
          if (url.search && source !== "wordlist" &&
              (contentType.includes("html") || contentType.includes("json") || contentType.includes("xml"))) {
            context.runtime.discovery.enqueue(request.getId());
          }
          if ((contentType.includes("html") || contentType.includes("xml") || contentType.includes("javascript") || /\.(?:js|mjs)(?:\?|$)/i.test(path)) &&
              (candidate.depth ?? 0) < state.maxDepth) {
            const remaining = Math.max(0, state.crawlCap - nextState.candidates.filter((item) => item.source === "html" || item.source === "javascript" || item.source === "sitemap.xml").length);
            const known = new Set(nextState.candidates.map((item) => item.path));
            const fromBody = contentType.includes("html") ? [
              ...htmlCandidates(body, path, state.origin, remaining),
              ...javascriptCandidates(body, path, state.origin, remaining),
            ]
              : contentType.includes("xml") ? discoveryCandidates("", body, state.origin, remaining)
              : javascriptCandidates(body, path, state.origin, remaining);
            const discovered = fromBody
              .filter((item, index) => !known.has(item.path) && fromBody.findIndex((candidate) => candidate.path === item.path) === index)
              .slice(0, remaining)
              .map((item) => ({ ...item, depth: (candidate.depth ?? 0) + 1 }));
            nextState.candidates.splice(nextState.index, 0, ...discovered);
          }
          const { severity, note } = classify200(path, body);
          const reportedSeverity = severity === Severity.LOW && source !== "wordlist" ? Severity.INFO : severity;
          const sensitive = scanSensitiveBody(body, request.getId(), request.getHost()).map((finding) => ({
            ...finding,
            name: `${finding.name} at ${path}`,
          }));
          return continueWith({
            nextStep: "probe",
            state: nextState,
            findings: [
              {
                name: `Content discovery: ${path} (HTTP 200)`,
                description: `The path \`${path}\` was listed in ${source} and returned HTTP 200 OK (body ${bodyLen} bytes), distinct from the not-found baseline (HTTP ${state.baselineStatus ?? "?"}). ${note} A listed path is not by itself a vulnerability.`,
                severity: reportedSeverity,
                correlation: { requestID: request.getId(), locations: [] },
              },
              ...sensitive,
            ],
          });
        }

        // 5xx → only a finding when the error body reveals internals.
        if (status >= 500) {
          const sig = ERROR_SIGNATURES.find((s) => s.re.test(body));
          if (sig !== undefined) {
            return continueWith({
              nextStep: "probe",
              state: nextState,
              findings: [
                {
                  name: `Content discovery: ${path} triggers ${sig.what} (HTTP ${status})`,
                  description: `The path \`${path}\` returned HTTP ${status} and the response body exposes a **${sig.what}**. The source was ${source}. Review the exact response before classifying exploitability.`,
                  severity: Severity.MEDIUM,
                  correlation: { requestID: request.getId(), locations: [] },
                },
              ],
            });
          }
        }
        // 40x and generic 5xx → not a finding.
      }
    } catch {
      // ignore and continue
    }

    return continueWith({ nextStep: "probe", state: nextState });
  });

  return {
    metadata: {
      id: "content-discovery",
      name: "Content & Directory Discovery",
      description:
        "Recursively crawls same-origin HTML links, robots.txt and sitemap.xml within depth and path caps; probes a bounded wordlist and scans fetched bodies for sensitive signals",
      type: "active",
      tags: [Tags.ATTACK_SURFACE, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.CRITICAL, Severity.HIGH, Severity.MEDIUM, Severity.LOW, Severity.INFO],
      aggressivity: { minRequests: 61, maxRequests: "Infinity" },
    },
    dedupeKey: keyStrategy().withHost().withPort().build(),
    initState: () => ({
      candidates: [],
      index: 0,
      baselineStatus: undefined,
      baselineLength: undefined,
      origin: "",
      maxDepth: 1,
      crawlCap: 40,
    }),
  };
});
