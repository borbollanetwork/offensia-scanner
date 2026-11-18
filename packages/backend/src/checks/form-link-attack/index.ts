import {
  continueWith,
  defineCheck,
  done,
  ScanAggressivity,
  Severity,
} from "engine";

import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";
import {
  SQLI_BOOLEAN_PAIRS,
  SQLI_ERROR_SIGNATURES,
  SSTI_MATH,
} from "../../payloads";

/**
 * Wapiti/Katana-style: crawl the scanned HTML page for forms and
 * parameterized links, then actively attack each discovered insertion
 * point with high-conviction SQLi / XSS / SSTI probes. This lets a scan
 * of a parameter-less page (e.g. a homepage with a login/search form)
 * still find injection bugs behind the forms.
 */

type InsertionPoint = {
  method: "GET" | "POST";
  path: string;
  // other fields carry their default/original value; the target field is injected
  fields: Record<string, string>;
  target: string;
  origin: string; // "form" | "link"
  authFields?: { username: string; password: string };
};

type State = {
  points: InsertionPoint[];
  index: number;
};

const XSS_MARK = "oaiX9f2";
const SSTI_A = 1337;
const SSTI_B = 1331;

function resolvePath(base: string, action: string): string | undefined {
  if (action === "" || action === "#") return base;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(action)) return undefined;
  if (action.startsWith("/")) return action.split("#")[0];
  const dir = base.replace(/\/[^/]*$/, "/");
  return (dir + action).split("#")[0];
}

function crawlPaths(html: string, basePath: string): string[] {
  const paths: string[] = [];
  const hrefRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRe.exec(html)) !== null) {
    const href = match[1];
    if (!href || href.startsWith("#") || href.startsWith("?")) continue;
    const path = resolvePath(basePath, href)?.split("?")[0];
    if (!path || !path.startsWith("/") || path.startsWith("//")) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
    if (/\.(?:pdf|zip|gz|png|jpe?g|gif|svg|woff2?|css|mp4|mp3)$/i.test(path)) continue;
    paths.push(path);
  }
  return paths;
}

export function parseForms(html: string, basePath: string): InsertionPoint[] {
  const points: InsertionPoint[] = [];
  const formRe = /<form\b[^>]*>([\s\S]*?)<\/form>/gi;
  let m: RegExpExecArray | null;
  while ((m = formRe.exec(html)) !== null) {
    const tag = m[0];
    const inner = m[1] ?? "";
    const actionMatch = /action\s*=\s*["']([^"']*)["']/i.exec(tag);
    const methodMatch = /method\s*=\s*["']([^"']*)["']/i.exec(tag);
    const action = actionMatch?.[1] ?? "";
    const method = (methodMatch?.[1] ?? "GET").toUpperCase() === "POST" ? "POST" : "GET";
    const path = resolvePath(basePath, action);
    if (path === undefined) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;

    const fields: Record<string, string> = {};
    const types: Record<string, string> = {};
    const inputRe = /<(?:input|textarea|select)\b[^>]*\bname\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let im: RegExpExecArray | null;
    while ((im = inputRe.exec(inner)) !== null) {
      const name = im[1];
      if (name === undefined) continue;
      const valMatch = /\bvalue\s*=\s*["']([^"']*)["']/i.exec(im[0]);
      const typeMatch = /\btype\s*=\s*["']([^"']*)["']/i.exec(im[0]);
      const type = (typeMatch?.[1] ?? "").toLowerCase();
      if (type === "submit" || type === "button" || type === "file" || type === "image") continue;
      fields[name] = valMatch?.[1] ?? "test";
      types[name] = type;
    }
    const names = Object.keys(fields);
    if (names.length === 0) continue;
    if (method === "POST") {
      const formTag = tag.slice(0, tag.indexOf(">") + 1);
      const loginHint = /login|signin|sign-in|authenticate|session/i.test(`${path} ${basePath} ${formTag}`);
      if (!loginHint || /signup|register|reset|change-password|forgot/i.test(`${path} ${basePath} ${formTag}`)) continue;
      const password = names.find((name) => types[name] === "password");
      const username = names.find((name) => name !== password &&
        types[name] !== "hidden" &&
        (/user(name)?|login|e.?mail/i.test(name) || types[name] === "text" || types[name] === "email"));
      if (!password || !username) continue;
      for (const target of [username, password]) {
        points.push({ method, path, fields: { ...fields }, target, origin: "login-form", authFields: { username, password } });
      }
      continue;
    }
    for (const target of names) {
      points.push({ method, path, fields: { ...fields }, target, origin: "form" });
    }
  }
  return points;
}

export function parseLinks(html: string, basePath: string): InsertionPoint[] {
  const points: InsertionPoint[] = [];
  const hrefRe = /<a\b[^>]*\bhref\s*=\s*["']([^"']*\?[^"'#]+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = hrefRe.exec(html)) !== null) {
    const href = m[1];
    if (href === undefined) continue;
    if (/^https?:\/\//i.test(href)) continue; // cross-origin
    const [rawPath, query] = href.split("?");
    const path = resolvePath(basePath, rawPath ?? "");
    if (path === undefined || query === undefined) continue;
    const params = new URLSearchParams(query);
    for (const [name] of params.entries()) {
      const fields: Record<string, string> = {};
      params.forEach((v, k) => (fields[k] = v));
      points.push({ method: "GET", path, fields, target: name, origin: "link" });
    }
  }
  return points;
}

export function selectPoints(points: InsertionPoint[], limit: number): InsertionPoint[] {
  const grouped = new Map<string, InsertionPoint[]>();
  for (const point of points) {
    const key = `${point.method}|${point.path}|${point.target}`;
    const group = grouped.get(key) ?? [];
    const value = point.fields[point.target] ?? "";
    if (!group.some((item) => item.fields[item.target] === value)) group.push(point);
    grouped.set(key, group);
  }
  const selected: InsertionPoint[] = [];
  for (const group of grouped.values()) {
    // A missing record (often id=0) cannot validate a response differential.
    const meaningful = group.find((point) => /[1-9]/.test(point.fields[point.target] ?? ""));
    if (meaningful) selected.push(meaningful);
    const fallback = group.find((point) => point !== meaningful);
    if (fallback) selected.push(fallback);
  }
  return selected.slice(0, limit);
}

export function sqlBooleanPairs(base: string) {
  return /^\d+$/.test(base)
    ? [SQLI_BOOLEAN_PAIRS[2], SQLI_BOOLEAN_PAIRS[0]]
    : [SQLI_BOOLEAN_PAIRS[0], SQLI_BOOLEAN_PAIRS[2]];
}

function buildBody(fields: Record<string, string>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) p.set(k, v);
  return p.toString();
}

function limitPoints(aggr: ScanAggressivity, profile?: string): number {
  if (profile === "bug-bounty") return 200;
  if (profile === "try-harder") return 120;
  switch (aggr) {
    case ScanAggressivity.LOW:
      return 6;
    case ScanAggressivity.MEDIUM:
      return 20;
    case ScanAggressivity.HIGH:
      return 80;
    default:
      return 6;
  }
}

function crawlLimits(aggr: ScanAggressivity, profile?: string): { pages: number; depth: number } {
  if (profile === "bug-bounty") return { pages: 40, depth: 4 };
  if (profile === "try-harder") return { pages: 24, depth: 3 };
  if (aggr === ScanAggressivity.HIGH) return { pages: 12, depth: 2 };
  if (aggr === ScanAggressivity.MEDIUM) return { pages: 4, depth: 1 };
  return { pages: 0, depth: 0 };
}

export default defineCheck<State>(({ step }) => {
  step("discover", async (state, context) => {
    const response = context.target.response;
    const body = response?.getBody()?.toText();
    const ct = response?.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
    if (body === undefined || !(ct.includes("html") || ct === "")) {
      return done({ state });
    }
    const basePath = context.target.request.getPath();
    const points = [
      ...parseForms(body, basePath),
      ...parseLinks(body, basePath),
    ];
    const { pages, depth } = crawlLimits(context.config.aggressivity, context.config.profile);
    const seen = new Set<string>([basePath]);
    const queue = crawlPaths(body, basePath).map((path) => ({ path, depth: 1 }));
    let fetched = 0;
    while (queue.length > 0 && fetched < pages) {
      const next = queue.shift();
      if (!next || next.depth > depth || seen.has(next.path)) continue;
      seen.add(next.path);
      const spec = context.target.request.toSpec();
      spec.setMethod("GET");
      spec.setPath(next.path);
      spec.setQuery("");
      spec.setBody("");
      try {
        const { response: page } = await context.sdk.requests.send(spec);
        fetched += 1;
        const pageType = page?.getHeader("Content-Type")?.[0]?.toLowerCase() ?? "";
        const pageBody = page?.getBody()?.toText();
        if (!pageBody || (pageType && !pageType.includes("html"))) continue;
        points.push(...parseForms(pageBody, next.path), ...parseLinks(pageBody, next.path));
        if (next.depth < depth) {
          for (const path of crawlPaths(pageBody, next.path)) {
            if (!seen.has(path)) queue.push({ path, depth: next.depth + 1 });
          }
        }
      } catch {
        // A blocked or failed page does not expand the crawl frontier.
      }
    }
    const uniquePoints = selectPoints(points, limitPoints(context.config.aggressivity, context.config.profile));

    if (uniquePoints.length === 0) return done({ state });
    return continueWith({ nextStep: "attack", state: { points: uniquePoints, index: 0 } });
  });

  step("attack", async (state, context) => {
    if (state.index >= state.points.length) return done({ state });
    const point = state.points[state.index];
    if (point === undefined) return done({ state });
    const next = { ...state, index: state.index + 1 };
    if (point.authFields && !context.config.allowLoginSqlProbes) {
      return continueWith({ nextStep: "attack", state: next });
    }
    const synthetic = `oai-invalid-${Date.now().toString(36)}`;

    const mkSpec = (value: string) => {
      const spec = context.target.request.toSpec();
      spec.setMethod(point.method);
      const actionUrl = new URL(point.path, "http://scanner.invalid");
      spec.setPath(actionUrl.pathname);
      const fields = { ...point.fields };
      if (point.authFields) {
        fields[point.authFields.username] = synthetic;
        fields[point.authFields.password] = synthetic;
      }
      fields[point.target] = value;
      if (point.method === "GET") {
        const q = new URLSearchParams(actionUrl.search);
        for (const [k, v] of Object.entries(fields)) q.set(k, v);
        spec.setQuery(q.toString());
        spec.setBody("");
      } else {
        spec.setQuery(actionUrl.search.slice(1));
        spec.setBody(buildBody(fields));
        spec.setHeader("Content-Type", "application/x-www-form-urlencoded");
      }
      return spec;
    };

    const base = point.authFields ? synthetic : point.fields[point.target] ?? "test";
    const where = `${point.origin} field '${point.target}' at ${point.method} ${point.path}`;

    if (point.authFields) {
      try {
        const baseline = await context.sdk.requests.send(mkSpec(base));
        const baselineRepeat = await context.sdk.requests.send(mkSpec(base));
        const baseCode = baseline.response?.getCode();
        const baseLocation = baseline.response?.getHeader("Location")?.[0] ?? "";
        const baseBody = baseline.response?.getBody()?.toText() ?? "";
        if (baseCode === undefined || baseCode !== baselineRepeat.response?.getCode() ||
            baseLocation !== (baselineRepeat.response?.getHeader("Location")?.[0] ?? "")) {
          return continueWith({ nextStep: "attack", state: next });
        }
        const payload = "' OR 1=1 --";
        const injected = await context.sdk.requests.send(mkSpec(payload));
        const injectedBody = injected.response?.getBody()?.toText() ?? "";
        const injectedLocation = injected.response?.getHeader("Location")?.[0] ?? "";
        const signature = SQLI_ERROR_SIGNATURES.find((re) => re.test(injectedBody) && !re.test(baseBody));
        const changedRedirect = injected.response?.getCode() === 302 && injectedLocation !== "" &&
          injectedLocation !== baseLocation && !/login|signin|authenticate/i.test(injectedLocation);
        if (signature || changedRedirect) {
          const repeat = await context.sdk.requests.send(mkSpec(payload));
          const repeatedBody = repeat.response?.getBody()?.toText() ?? "";
          const confirmed = signature
            ? signature.test(repeatedBody)
            : repeat.response?.getCode() === 302 && repeat.response?.getHeader("Location")?.[0] === injectedLocation;
          if (confirmed) {
            return continueWith({
              nextStep: "attack", state: next,
              findings: [{
                name: `Potential login SQLi in field '${point.target}'`,
                description: `A synthetic invalid login was compared twice against payload \`${payload}\` in ${where}. ${signature ? "A database error appeared only with the payload." : `The payload changed the redirect from \`${baseLocation || "none"}\` to \`${injectedLocation}\`.`} The result repeated. Authentication as another identity and SQL query control remain unverified.`,
                severity: Severity.HIGH,
                correlation: { requestID: injected.request.getId(), locations: [] },
              }],
            });
          }
        }
      } catch {
        // A blocked or failed login probe does not establish a finding.
      }
      return continueWith({ nextStep: "attack", state: next });
    }

    try {
      // 1) SQLi error-based
      const baselineBody = (await context.sdk.requests.send(mkSpec(base))).response?.getBody()?.toText() ?? "";
      const { request: r1, response: resp1 } = await context.sdk.requests.send(mkSpec(base + "'"));
      const b1 = resp1?.getBody()?.toText() ?? "";
      const sig = SQLI_ERROR_SIGNATURES.find((re) => re.test(b1) && !re.test(baselineBody));
      if (sig !== undefined) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `SQL Injection (error-based) in ${point.origin} field '${point.target}'`,
            description: `A single quote injected into ${where} produced a database error, confirming SQL injection.\n\n**Matched signature:** \`${sig.source}\``,
            severity: Severity.CRITICAL,
            correlation: { requestID: r1.getId(), locations: [] },
          }],
        });
      }

      // 2) SSTI math evaluation
      const sstiPayload = `${base}${SSTI_MATH[0]?.payload ?? "{{1337*1331}}"}`;
      const { request: r2, response: resp2 } = await context.sdk.requests.send(mkSpec(sstiPayload));
      const b2 = resp2?.getBody()?.toText() ?? "";
      const product = String(SSTI_A * SSTI_B);
      if (b2.includes(product) && !b2.includes("1337*1331")) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `Server-Side Template Injection in ${point.origin} field '${point.target}'`,
            description: `Template expression evaluated to \`${product}\` in ${where}, confirming SSTI (often RCE-capable).`,
            severity: Severity.CRITICAL,
            correlation: { requestID: r2.getId(), locations: [] },
          }],
        });
      }

      // 3) Reflected XSS (unencoded reflection of a unique marker)
      const xssPayload = `"><svg/onload=alert(${XSS_MARK})>`;
      const { request: r3, response: resp3 } = await context.sdk.requests.send(mkSpec(xssPayload));
      const b3 = resp3?.getBody()?.toText() ?? "";
      if (b3.includes(xssPayload) && !baselineBody.includes(xssPayload) &&
          (await context.sdk.requests.send(mkSpec(xssPayload))).response?.getBody()?.toText()?.includes(xssPayload)) {
        return continueWith({
          nextStep: "attack",
          state: next,
          findings: [{
            name: `Potential reflected XSS in ${point.origin} field '${point.target}'`,
            description: `Payload \`${xssPayload}\` was reflected unencoded twice in ${where}. Browser execution and impact require validation.`,
            severity: Severity.HIGH,
            correlation: { requestID: r3.getId(), locations: [] },
          }],
        });
      }

      // 4) SQLi boolean differential (only on medium/high).
      if (context.config.aggressivity !== ScanAggressivity.LOW) {
        const pairs = sqlBooleanPairs(base);
        const baselineRepeat = await context.sdk.requests.send(mkSpec(base));
        const repeatBody = baselineRepeat.response?.getBody()?.toText() ?? "";
        const close = (a: number, b: number) => Math.abs(a - b) / Math.max(b, 1) <= 0.05;
        const stable = baselineBody.length > 0 && close(baselineBody.length, repeatBody.length);
        for (const pair of pairs) {
          if (!pair || !stable) break;
          const sendTrue = await context.sdk.requests.send(mkSpec(base + pair.trueP));
          const sendFalse = await context.sdk.requests.send(mkSpec(base + pair.falseP));
          const trueResp = sendTrue.response?.getBody()?.toText() ?? "";
          const falseResp = sendFalse?.response?.getBody()?.toText() ?? "";
          const diverges = (a: number, b: number) => Math.abs(a - b) / Math.max(b, 1) > 0.1;
          if (
            close(trueResp.length, baselineBody.length) &&
            diverges(falseResp.length, baselineBody.length) &&
            sendTrue.response?.getCode() === baselineRepeat.response?.getCode() &&
            sendFalse.response?.getCode() === baselineRepeat.response?.getCode()
          ) {
            const trueRepeat = await context.sdk.requests.send(mkSpec(base + pair.trueP));
            const falseRepeat = await context.sdk.requests.send(mkSpec(base + pair.falseP));
            const trueRepeatBody = trueRepeat.response?.getBody()?.toText() ?? "";
            const falseRepeatBody = falseRepeat.response?.getBody()?.toText() ?? "";
            if (!close(trueRepeatBody.length, baselineBody.length) ||
                !diverges(falseRepeatBody.length, baselineBody.length) ||
                !close(trueResp.length, trueRepeatBody.length) ||
                !close(falseResp.length, falseRepeatBody.length) ||
                trueRepeat.response?.getCode() !== baselineRepeat.response?.getCode() ||
                falseRepeat.response?.getCode() !== baselineRepeat.response?.getCode()) continue;
            return continueWith({
              nextStep: "attack",
              state: next,
              findings: [{
                name: `Potential SQL Injection (boolean differential) in ${point.origin} field '${point.target}'`,
                description: `Two reproducible TRUE/FALSE comparisons in ${where} showed a boolean differential. SQL query control and impact still require manual validation.\n\n- baseline: ${baselineBody.length}/${repeatBody.length} bytes\n- TRUE (${pair.trueP}): ${trueResp.length}/${trueRepeatBody.length} bytes\n- FALSE (${pair.falseP}): ${falseResp.length}/${falseRepeatBody.length} bytes`,
                severity: Severity.HIGH,
                correlation: { requestID: sendFalse.request.getId(), locations: [] },
              }],
            });
          }
        }
      }
    } catch {
      // ignore and continue
    }

    return continueWith({ nextStep: "attack", state: next });
  });

  return {
    metadata: {
      id: "form-link-attack",
      name: "Form & Link Insertion-Point Attack (crawl)",
      description:
        "Crawls same-host HTML links up to two levels (bounded by aggressivity), then tests discovered form and link parameters for SQLi, SSTI and reflected XSS signals",
      type: "active",
      tags: [Tags.INJECTION, Tags.SQLI, Tags.XSS, Tags.SSTI, Tags.ATTACK_SURFACE],
      severities: [Severity.CRITICAL, Severity.HIGH],
      aggressivity: { minRequests: 0, maxRequests: "Infinity" },
    },
    dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    initState: () => ({ points: [], index: 0 }),
  };
});
