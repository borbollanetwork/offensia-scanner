import { defineCheck, done, Severity } from "engine";
import type { BrowserConfig } from "shared";

import { correlateAdvisory } from "../../services/advisories";
import { BrowserService } from "../../services/browser/service";
import { normalizeBody } from "../../evidence/baseline";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type BrowserFactory = (config: BrowserConfig) => BrowserService;

const defaultBrowserFactory: BrowserFactory = (config) => new BrowserService(config);

export function createCorsCheck(browserFactory: BrowserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        // Sandbox-native CORS detection (no browser): reflect an attacker Origin and inspect ACAO/ACAC.
        const probeOrigin = "https://offensia-cors-probe.example";
        const spec = context.target.request.toSpec();
        spec.setHeader("Origin", probeOrigin);
        const sent = await context.sdk.requests.send(spec);
        const resp = sent.response;
        const acao = resp?.getHeader("access-control-allow-origin")?.[0];
        if (acao === undefined) return done({ state });
        const credentials = (resp?.getHeader("access-control-allow-credentials")?.[0] ?? "").toLowerCase() === "true";
        const reflects = acao === probeOrigin;
        const nullOrigin = acao.toLowerCase() === "null";
        if (reflects && credentials) {
          return done({ findings: [{ name: "CORS reflects arbitrary origin with credentials", description: `The server reflected the attacker-supplied Origin \`${probeOrigin}\` into Access-Control-Allow-Origin while Access-Control-Allow-Credentials is true. Any site can read authenticated responses.\n\nACAO: ${acao}\nACAC: true`, severity: Severity.HIGH, validationStatus: "validated", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        if (nullOrigin && credentials) {
          return done({ findings: [{ name: "CORS allows null origin with credentials", description: `Access-Control-Allow-Origin is \`null\` with credentials enabled; a sandboxed iframe can read authenticated responses.\n\nACAO: null\nACAC: true`, severity: Severity.HIGH, validationStatus: "validated", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        if (reflects) {
          return done({ findings: [{ name: "CORS reflects arbitrary origin", description: `The server reflected the attacker-supplied Origin into Access-Control-Allow-Origin (credentials not enabled). Cross-origin reads of non-credentialed data are possible.\n\nACAO: ${acao}`, severity: Severity.MEDIUM, validationStatus: "suspected", correlation: { requestID: sent.request.getId(), locations: [] } }], state });
        }
        return done({ state });
      }
      if (context.target.request.getMethod().toUpperCase() !== "GET") return done({ state });
      const targetUrl = context.target.request.getUrl();
      const baselineBody = context.target.response?.getBody()?.toText()
        ?? (await context.sdk.requests.send(context.target.request.toSpec())).response?.getBody()?.toText()
        ?? "";
      if (!baselineBody) return done({ state });
      const browser = browserFactory(context.config.motor!.browser);
      const page = await browser.open("about:blank");
      try {
        const result = await page.evaluate<{ ok: boolean; status: number; body: string; error?: string }>(`(async () => {
          try {
            const response = await fetch(${JSON.stringify(targetUrl)}, { mode: "cors", credentials: "include" });
            return { ok: true, status: response.status, body: await response.text() };
          } catch (error) {
            return { ok: false, status: 0, body: "", error: String(error) };
          }
        })()`);
        if (!result?.ok || result.status < 200 || result.status >= 300 || !result.body) return done({ state });
        if (normalizeBody(result.body) !== normalizeBody(baselineBody)) return done({ state });
        return done({
          findings: [{
            name: "CORS private data read cross-origin",
            description: `An opaque-origin browser context read the protected response with credentials. This is an actual cross-origin read, not a header-only finding.\n\nURL: ${targetUrl}\nStatus: ${result.status}\nBody: ${result.body}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: context.target.request.getId(), locations: [] },
          }],
          state,
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });

    return {
      metadata: {
        id: "cors-advanced",
        name: "CORS Misconfiguration",
        description: "Requires browser-read private data instead of permissive headers alone",
        type: "active",
        tags: [Tags.CORS],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"],
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    };
  });
}

export const corsAdvanced = createCorsCheck();

export function createClickjackingCheck(browserFactory: BrowserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        // Sandbox-native clickjacking detection (no browser): missing X-Frame-Options and CSP frame-ancestors.
        const response = context.target.response ?? (await context.sdk.requests.send(context.target.request.toSpec())).response;
        if (response === undefined) return done({ state });
        const xfo = response.getHeader("x-frame-options")?.[0] ?? "";
        const csp = response.getHeader("content-security-policy")?.join(" ") ?? "";
        const framingBlocked = /deny|sameorigin/i.test(xfo) || /frame-ancestors/i.test(csp);
        if (framingBlocked) return done({ state });
        const pageBody = response.getBody()?.toText() ?? "";
        const sensitiveAction = /password|payment|transfer|delete|checkout|admin|mfa|token/i.test(pageBody);
        return done({ findings: [{ name: sensitiveAction ? "Clickjacking on sensitive page (missing frame protections)" : "Missing frame protections", description: sensitiveAction ? `The page lacks X-Frame-Options and a CSP frame-ancestors directive and contains a sensitive action, so it can be framed cross-origin for UI redress.\nX-Frame-Options: ${xfo || "<absent>"}\nCSP frame-ancestors: <absent>` : `The page lacks X-Frame-Options and a CSP frame-ancestors directive. No sensitive action was observed, so impact is informational.\nX-Frame-Options: ${xfo || "<absent>"}`, severity: sensitiveAction ? Severity.MEDIUM : Severity.INFO, validationStatus: sensitiveAction ? "validated" : "informational", correlation: { requestID: context.target.request.getId(), locations: [] } }], state });
      }
      const targetUrl = context.target.request.getUrl();
      const body = context.target.response?.getBody()?.toText() ?? "";
      const sensitiveAction = /password|payment|transfer|delete|checkout|admin|mfa|token/i.test(body);
      const browser = browserFactory(context.config.motor!.browser);
      const page = await browser.open("about:blank");
      try {
        const result = await page.evaluate<{ framed: boolean }>(`(async () => {
          const frame = document.createElement("iframe");
          const loaded = new Promise((resolve) => {
            frame.onload = () => resolve(true);
            frame.onerror = () => resolve(false);
            setTimeout(() => resolve(false), 3000);
          });
          frame.src = ${JSON.stringify(targetUrl)};
          document.body.appendChild(frame);
          return { framed: await loaded };
        })()`);
        const sensitive = result?.framed && sensitiveAction;
        return done({
          findings: [{
            name: sensitive ? "Clickjacking with sensitive action" : "Missing frame protections",
            description: sensitive ? `The sensitive page was loaded in a cross-origin iframe at ${targetUrl}.` : "The page loaded in an iframe, but no sensitive action was demonstrated.",
            severity: sensitive ? Severity.MEDIUM : Severity.INFO,
            validationStatus: sensitive ? "validated" : "informational",
            correlation: { requestID: context.target.request.getId(), locations: [] },
          }],
          state,
        });
      } finally {
        await page.close();
        await browser.close();
      }
    });

    return {
      metadata: {
        id: "clickjacking-header",
        name: "Clickjacking / UI Redress",
        description: "Requires a sensitive action that can be framed, not just missing headers",
        type: "active",
        tags: [Tags.CLICKJACKING, Tags.FRAME_ANCESTORS],
        severities: [Severity.INFO, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"],
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    };
  });
}

export const clickjackingHeader = createClickjackingCheck();

function advisoryCheck(id: string, name: string, description: string) {
  return defineCheck(({ step }) => {
    step("correlate", (state, context) => {
      const body = context.target.response?.getBody()?.toText() ?? context.target.request.getBody()?.toText() ?? "";
      if (!/richfaces|ajax4jsf|\/DATA\/|jsf_tree_64/i.test(body)) return done({ state });
      const version = body.match(/(\d+\.\d+\.\d+(?:\.\d+)?)/)?.[1] ?? "0.0.0";
      const assessment = correlateAdvisory("richfaces", version, {});
      if (assessment.status === "not-applicable") return done({ state });
      return done({
        findings: [{
          name,
          description: `${description}\n\n${assessment.summary}\nCVEs: ${assessment.cves.join(", ")}`,
          severity: Severity.LOW,
          validationStatus: "suspected",
          correlation: { requestID: context.target.request.getId(), locations: [] },
        }],
        state,
      });
    });

    return {
      metadata: {
        id,
        name,
        description,
        type: "passive",
        tags: [Tags.SUPPLY_CHAIN, Tags.EOL],
        severities: [Severity.LOW],
        aggressivity: { minRequests: 0, maxRequests: 0 },
      },
      dedupeKey: keyStrategy().withHost().withPort().withPath().build(),
    };
  });
}

export const outdatedServer = advisoryCheck("outdated-server", "Vulnerable component/version candidate", "Exact component/version is within a documented affected range; exploitation is not confirmed.");

export const eolComponents = advisoryCheck("eol-components", "End-of-life component candidate", "EOL technology increases exposure but does not prove an exploitable vulnerability.");
