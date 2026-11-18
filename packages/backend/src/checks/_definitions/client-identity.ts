import { defineCheck, done, Severity } from "engine";
import type { BrowserConfig } from "shared";

import { BrowserService } from "../../services/browser/service";
import { newMarker } from "../../evidence/sanitize";
import { keyStrategy } from "../../utils/key";
import { Tags } from "../tags";

type BrowserFactory = (config: BrowserConfig) => BrowserService;

const defaultBrowserFactory: BrowserFactory = (config) => new BrowserService(config);

export function createXssCheck(browserFactory: BrowserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        // Sandbox-native reflected-XSS detection (no browser): flag unencoded reflection of a breakout canary.
        const reflTarget = new URL(context.target.request.getUrl());
        const reflParam = reflTarget.searchParams.keys().next().value;
        if (reflParam === undefined) return done({ state });
        const reflMarker = newMarker("xss");
        const canary = `'"></${reflMarker}>`;
        reflTarget.searchParams.set(reflParam, canary);
        const reflSpec = context.target.request.toSpec();
        reflSpec.setQuery(reflTarget.searchParams.toString());
        const reflSent = await context.sdk.requests.send(reflSpec);
        const reflBody = reflSent.response?.getBody()?.toText() ?? "";
        if (!reflBody.includes(canary)) return done({ state });
        return done({
          findings: [{
            name: "Reflected input without output encoding (XSS-prone)",
            description: `The parameter \`${reflParam}\` was reflected into the response verbatim, including \`<\`, \`>\`, \`"\` and \`'\`. Browser execution is not confirmed in the Caido sandbox runtime; confirm the HTML/JS context manually.\n\nParameter: ${reflParam}\nCanary: ${canary}`,
            severity: Severity.MEDIUM,
            validationStatus: "suspected",
            correlation: { requestID: reflSent.request.getId(), locations: [] },
          }],
          state,
        });
      }
      const marker = newMarker("xss");
      const target = new URL(context.target.request.getUrl());
      const parameter = target.searchParams.keys().next().value ?? "offensia_probe";
      const baselineUrl = target.toString();
      const payload = `<img src=x onerror="window.__offensia_xss_proof='${marker}'">`;
      target.searchParams.set(parameter, payload);
      const browser = browserFactory(context.config.motor!.browser);
      const page = await browser.open(baselineUrl);
      try {
        const baseline = await page.evaluate<string>("window.__offensia_xss_proof");
        if (baseline === marker) return done({ state });
        await page.navigate(target.toString());
        const executed = await page.evaluate<string>("window.__offensia_xss_proof");
        if (executed !== marker) return done({ state });
        return done({
          findings: [{
            name: "Cross-Site Scripting confirmed in browser",
            description: `The inert payload executed after navigation and set the expected marker. The baseline did not contain that marker.\n\nParameter: ${parameter}\nProbe URL: ${target.toString()}`,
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
        id: "reflected-xss-advanced",
        name: "Reflected and DOM XSS",
        description: "Requires execution in the isolated browser instead of reflection",
        type: "active",
        tags: [Tags.XSS],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser"],
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    };
  });
}

export const reflectedXssAdvanced = createXssCheck();

export function createStoredXssCheck(browserFactory: BrowserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
  step("browser", async (state, context) => {
    if (context.config.motor?.browser.enabled === false) {
      // Sandbox-native stored-XSS detection (no browser): store a canary via account A and read it back via account B.
      const sa = context.config.motor?.identities.accountARequestID;
      const sb = context.config.motor?.identities.accountBRequestID;
      if (!sa || !sb) return done({ state });
      const [aEntry, bEntry] = await Promise.all([context.sdk.requests.get(sa), context.sdk.requests.get(sb)]);
      if (!aEntry || !bEntry) return done({ state });
      const storedMarker = newMarker("stored-xss");
      const storedCanary = `'"></${storedMarker}>`;
      const sSpec = aEntry.request.toSpec();
      if (aEntry.request.getMethod().toUpperCase() === "GET") {
        const q = new URLSearchParams(aEntry.request.getQuery());
        q.set("offensia_stored", storedCanary);
        sSpec.setQuery(q.toString());
      } else {
        const q = new URLSearchParams(aEntry.request.getBody()?.toText() ?? "");
        q.set("offensia_stored", storedCanary);
        sSpec.setBody(q.toString(), { updateContentLength: true });
      }
      const beforeBody = (await context.sdk.requests.send(bEntry.request.toSpec())).response?.getBody()?.toText() ?? "";
      if (beforeBody.includes(storedCanary)) return done({ state });
      await context.sdk.requests.send(sSpec);
      const afterSent = await context.sdk.requests.send(bEntry.request.toSpec());
      const afterBody = afterSent.response?.getBody()?.toText() ?? "";
      if (!afterBody.includes(storedCanary)) return done({ state });
      return done({
        findings: [{
          name: "Stored input reflected cross-account without encoding (XSS-prone)",
          description: `Content stored through account A was reflected verbatim in account B's view, including \`<\`, \`>\`, \`"\` and \`'\`. Browser execution is not confirmed in the Caido sandbox runtime; confirm the context manually.\n\nView request: ${afterSent.request.getId()}`,
          severity: Severity.MEDIUM,
          validationStatus: "suspected",
          correlation: { requestID: afterSent.request.getId(), locations: [] },
        }],
        state,
      });
    }
    const accountAID = context.config.motor?.identities.accountARequestID;
    const accountBID = context.config.motor?.identities.accountBRequestID;
    if (!accountAID || !accountBID) return done({ state });
    const [accountA, accountB] = await Promise.all([
      context.sdk.requests.get(accountAID),
      context.sdk.requests.get(accountBID),
    ]);
    if (!accountA || !accountB) return done({ state });

    const marker = newMarker("stored-xss");
    const payload = `<img src=x onerror="window.__offensia_stored_proof='${marker}'">`;
    const storeSpec = accountA.request.toSpec();
    if (accountA.request.getMethod().toUpperCase() === "GET") {
      const params = new URLSearchParams(accountA.request.getQuery());
      params.set("offensia_stored", payload);
      storeSpec.setQuery(params.toString());
    } else {
      const params = new URLSearchParams(accountA.request.getBody()?.toText() ?? "");
      params.set("offensia_stored", payload);
      storeSpec.setBody(params.toString(), { updateContentLength: true });
    }

    const browser = browserFactory(context.config.motor!.browser);
    const viewUrl = accountB.request.getUrl();
    const page = await browser.open("about:blank");
    try {
      const cookies = accountB.request.getHeader("Cookie") ?? [];
      for (const header of cookies) {
        for (const pair of header.split(";")) {
          const separator = pair.indexOf("=");
          if (separator <= 0) continue;
          await page.setCookie(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim(), viewUrl);
        }
      }
      await page.navigate(viewUrl);
      const baseline = await page.evaluate<string>("window.__offensia_stored_proof");
      if (baseline === marker) return done({ state });
      const { request: storeRequest } = await context.sdk.requests.send(storeSpec);
      await page.navigate(viewUrl);
      const executed = await page.evaluate<string>("window.__offensia_stored_proof");
      if (executed !== marker) return done({ state });
      return done({
        findings: [{
          name: "Stored XSS confirmed through second account",
          description: `Content stored through the first test account executed in the second account's browser view. The second account had no such marker before storage.\n\nView URL: ${viewUrl}`,
          severity: Severity.HIGH,
          validationStatus: "validated",
          correlation: { requestID: storeRequest.getId(), locations: [] },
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
      id: "stored-xss-detection",
      name: "Stored XSS Detection",
      description: "Confirms stored XSS through a second test account",
      type: "active",
      tags: [Tags.XSS],
      severities: [Severity.HIGH, Severity.MEDIUM],
      aggressivity: { minRequests: 1, maxRequests: 2 },
      requiredCapabilities: ["browser", "identity"],
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
  });
}

export const storedXssDetection = createStoredXssCheck();

export function createCsrfCheck(browserFactory: BrowserFactory = defaultBrowserFactory) {
  return defineCheck(({ step }) => {
    step("browser", async (state, context) => {
      if (context.config.motor?.browser.enabled === false) {
        // Sandbox-native CSRF detection (no browser): state-changing request with cookie auth, no anti-CSRF token, no SameSite.
        const method = context.target.request.getMethod().toUpperCase();
        if (!["POST", "PUT", "DELETE", "PATCH"].includes(method)) return done({ state });
        const req = context.target.request;
        const usesCookieAuth = (req.getHeader("Cookie") ?? []).length > 0;
        if (!usesCookieAuth) return done({ state });
        const bodyText = req.getBody()?.toText() ?? "";
        const query = req.getQuery();
        const hasToken = /csrf|xsrf|authenticity_token|__requestverificationtoken|anti-?csrf/i.test(`${bodyText}\n${query}`)
          || (req.getHeader("X-CSRF-Token") ?? []).length > 0
          || (req.getHeader("X-XSRF-Token") ?? []).length > 0
          || (req.getHeader("Anti-CSRF-Token") ?? []).length > 0;
        if (hasToken) return done({ state });
        const probe = context.target.response ?? (await context.sdk.requests.send(req.toSpec())).response;
        const setCookies = probe?.getHeader("Set-Cookie") ?? [];
        const sameSiteProtected = setCookies.some((cookie) => /samesite=(lax|strict)/i.test(cookie));
        if (sameSiteProtected) return done({ state });
        return done({
          findings: [{
            name: "State-changing request without anti-CSRF token",
            description: `A ${method} request authenticates with cookies, carries no anti-CSRF token, and no SameSite=Lax/Strict protection was observed on the session cookie. Cross-origin exploitation was not confirmed in the Caido sandbox runtime; verify manually.\n\nTarget: ${req.getUrl()}`,
            severity: Severity.MEDIUM,
            validationStatus: "suspected",
            correlation: { requestID: req.getId(), locations: [] },
          }],
          state,
        });
      }
      const readID = context.config.motor?.identities.syntheticObjectRequestIDs[0];
      if (!readID) return done({ state });
      const readEntry = await context.sdk.requests.get(readID);
      if (!readEntry || readEntry.request.getMethod().toUpperCase() !== "GET") return done({ state });

      const baseline = await context.sdk.requests.send(readEntry.request.toSpec());
      const baselineBody = baseline.response?.getBody()?.toText() ?? "";
      const marker = newMarker("csrf");
      if (baselineBody.includes(marker)) return done({ state });

      const body = new URLSearchParams(context.target.request.getBody()?.toText() ?? "");
      body.set("offensia_csrf", marker);
      const targetUrl = context.target.request.getUrl();
      const browser = browserFactory(context.config.motor!.browser);
      const page = await browser.open("about:blank");
      try {
        const result = await page.evaluate<{ sent: boolean; error?: string }>(`(async () => {
          try {
            await fetch(${JSON.stringify(targetUrl)}, {
              method: "POST",
              mode: "no-cors",
              credentials: "include",
              headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: ${JSON.stringify(body.toString())}
            });
            return { sent: true };
          } catch (error) {
            return { sent: false, error: String(error) };
          }
        })()`);
        if (!result?.sent) return done({ state });
        const after = await context.sdk.requests.send(readEntry.request.toSpec());
        const afterBody = after.response?.getBody()?.toText() ?? "";
        if (!afterBody.includes(marker) || baselineBody.includes(marker)) return done({ state });
        return done({
          findings: [{
            name: "CSRF state change confirmed",
            description: `A cross-origin request created the synthetic marker ${marker}; an independent read returned that marker. The baseline read did not contain it.\n\nTarget: ${targetUrl}\nRead request: ${after.request.getId()}`,
            severity: Severity.HIGH,
            validationStatus: "validated",
            correlation: { requestID: after.request.getId(), locations: [] },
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
        id: "csrf-missing",
        name: "Cross-Site Request Forgery",
        description: "Requires an actual state change on a synthetic object",
        type: "active",
        tags: [Tags.CSRF],
        severities: [Severity.HIGH, Severity.MEDIUM],
        aggressivity: { minRequests: 1, maxRequests: 2 },
        requiredCapabilities: ["browser", "identity"],
      },
      dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
    };
  });
}

export const csrfMissing = createCsrfCheck();

export const oauthOidc = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    const spec = context.target.request.toSpec();
    const first = await context.sdk.requests.send(spec);
    const firstBody = first.response?.getBody()?.toText() ?? "";
    if (!firstBody.includes("\"access_token\"")) return done({ state });
    const second = await context.sdk.requests.send(spec);
    const secondBody = second.response?.getBody()?.toText() ?? "";
    if (!secondBody.includes("\"access_token\"")) return done({ state });
    return done({
      findings: [{
        name: "OAuth authorization code replay accepted",
        description: `Replaying the same authorization response produced an access token twice. This demonstrates replay acceptance, not a redirect, nonce or PKCE finding.\n\nFirst request: ${first.request.getId()}\nReplay request: ${second.request.getId()}`,
        severity: Severity.CRITICAL,
        validationStatus: "validated",
        correlation: { requestID: second.request.getId(), locations: [] },
      }],
      state,
    });
  });

  return {
    metadata: {
      id: "oauth-oidc",
      name: "OAuth/OIDC/SAML Flow Security",
      description: "Checks authorization-code replay with an independent repeated request",
      type: "active",
      tags: [Tags.AUTH],
      severities: [Severity.CRITICAL],
      aggressivity: { minRequests: 2, maxRequests: 2 },
      requiredCapabilities: ["identity"],
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});

export const sessionLifecycle = defineCheck(({ step }) => {
  step("replay", async (state, context) => {
    const accountID = context.config.motor?.identities.accountARequestID;
    if (!accountID) return done({ state });
    const account = await context.sdk.requests.get(accountID);
    if (!account) return done({ state });
    const authenticated = /["']?authenticated["']?\s*:\s*true/i;
    const baseline = await context.sdk.requests.send(account.request.toSpec());
    if (!authenticated.test(baseline.response?.getBody()?.toText() ?? "")) return done({ state });
    await context.sdk.requests.send(context.target.request.toSpec());
    const replay = await context.sdk.requests.send(account.request.toSpec());
    if (!authenticated.test(replay.response?.getBody()?.toText() ?? "")) return done({ state });
    return done({
      findings: [{
        name: "Session non-revocation after logout",
        description: `The protected request remained authenticated after the logout request. This is non-revocation, not an expired-token finding.\n\nBaseline: ${baseline.request.getId()}\nReplay: ${replay.request.getId()}`,
        severity: Severity.HIGH,
        validationStatus: "validated",
        correlation: { requestID: replay.request.getId(), locations: [] },
      }],
      state,
    });
  });

  return {
    metadata: {
      id: "session-lifecycle",
      name: "Session Lifecycle and Revocation",
      description: "Replays a protected identity-backed request after logout",
      type: "active",
      tags: [Tags.SESSION, Tags.AUTH],
      severities: [Severity.HIGH],
      aggressivity: { minRequests: 3, maxRequests: 3 },
      requiredCapabilities: ["identity"],
    },
    dedupeKey: keyStrategy().withMethod().withHost().withPort().withPath().build(),
  };
});
