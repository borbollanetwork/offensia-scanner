import { defineCheck, done, Severity, type Finding } from "engine";

import { Tags } from "../tags";

/**
 * PortSwigger "Sensitive Discoverer"-style passive regex engine.
 * Runs a categorized regex corpus over response bodies to surface
 * secrets, tokens, banners, SQL errors and PII (incl. Brazilian CPF/CNPJ).
 * Curated from Gitleaks, Trendyol awesome-regex-list and Sensitive Discoverer
 * concepts; rules are adapted for JavaScript and HTTP responses, not imported wholesale.
 *
 * Each rule has an optional `validate` to cut false positives (e.g. CPF
 * check-digit, Luhn for cards).
 */

type Rule = {
  id: string;
  name: string;
  re: RegExp;
  severity: Severity;
  validate?: (match: string) => boolean;
  keywords?: string[];
};

// Gitleaks-inspired validation for generic values. Provider formats use their own rules.
function entropy(value: string): number {
  const counts = new Map<string, number>();
  for (const char of value) counts.set(char, (counts.get(char) ?? 0) + 1);
  let result = 0;
  for (const count of counts.values()) {
    const probability = count / value.length;
    result -= probability * Math.log2(probability);
  }
  return result;
}

function plausibleGenericSecret(match: string): boolean {
  const value = /[:=]\s*['"]?([A-Za-z0-9_\-!@#$%+/=]{12,})/.exec(match)?.[1];
  if (!value || /example|sample|placeholder|dummy|changeme|your[_-]?key|^x+$|^0+$/i.test(value)) return false;
  return entropy(value) >= 3.5;
}

function validIPv4(match: string): boolean {
  return match.split(".").every((part) => Number(part) <= 255);
}

function validIBAN(match: string): boolean {
  const compact = match.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(compact)) return false;
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const digits = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

function luhn(num: string): boolean {
  const digits = num.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i] as string, 10);
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function validCPF(raw: string): boolean {
  const c = raw.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  const calc = (len: number) => {
    let s = 0;
    for (let i = 0; i < len; i++) s += parseInt(c[i] as string, 10) * (len + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === parseInt(c[9] as string, 10) && calc(10) === parseInt(c[10] as string, 10);
}

function validCNPJ(raw: string): boolean {
  const c = raw.replace(/\D/g, "");
  if (c.length !== 14 || /^(\d)\1{13}$/.test(c)) return false;
  const calc = (len: number) => {
    const w = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let s = 0;
    for (let i = 0; i < len; i++) s += parseInt(c[i] as string, 10) * (w[i] as number);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === parseInt(c[12] as string, 10) && calc(13) === parseInt(c[13] as string, 10);
}

const RULES: Rule[] = [
  // ---- Secrets / keys / tokens
  { id: "aws-access-key", name: "AWS Access Key ID", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, severity: Severity.LOW, validate: (match) => !/EXAMPLE$/i.test(match), keywords: ["AKIA", "ASIA"] },
  { id: "aws-secret", name: "AWS Secret Access Key", re: /aws_secret_access_key\s*[=:]\s*['"]?[A-Za-z0-9/+]{40}/i, severity: Severity.HIGH },
  { id: "google-api-key", name: "Google API Key", re: /AIza[0-9A-Za-z_\-]{35}/, severity: Severity.HIGH },
  { id: "gcp-sa", name: "GCP Service Account JSON", re: /"type"\s*:\s*"service_account"/, severity: Severity.HIGH },
  { id: "github-token", name: "GitHub Token", re: /gh[pousr]_[0-9A-Za-z]{36,}/, severity: Severity.HIGH },
  { id: "github-fine-grained", name: "GitHub fine-grained token", re: /github_pat_[0-9A-Za-z_]{40,}/, severity: Severity.HIGH, keywords: ["github_pat_"] },
  { id: "gitlab-pat", name: "GitLab PAT", re: /glpat-[0-9A-Za-z_\-]{20}/, severity: Severity.HIGH },
  { id: "slack-token", name: "Slack Token", re: /xox[baprs]-[0-9A-Za-z\-]{10,}/, severity: Severity.HIGH },
  { id: "slack-webhook", name: "Slack webhook", re: /https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]{20,}/, severity: Severity.HIGH, keywords: ["hooks.slack.com/services/"] },
  { id: "discord-webhook", name: "Discord webhook", re: /https:\/\/(?:discord(?:app)?\.com)\/api\/webhooks\/\d{17,20}\/[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["/api/webhooks/"] },
  { id: "pypi-token", name: "PyPI API token", re: /pypi-[A-Za-z0-9_-]{32,128}/, severity: Severity.HIGH, keywords: ["pypi-"] },
  { id: "stripe-key", name: "Stripe Live Key", re: /(?:sk|rk)_live_[0-9A-Za-z]{24,}/, severity: Severity.CRITICAL },
  { id: "twilio-sid", name: "Twilio Account SID", re: /AC[0-9a-fA-F]{32}/, severity: Severity.MEDIUM },
  { id: "sendgrid", name: "SendGrid Key", re: /SG\.[0-9A-Za-z_\-]{22}\.[0-9A-Za-z_\-]{43}/, severity: Severity.HIGH },
  { id: "private-key", name: "Private Key block", re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----[\s\S]{32,4096}?-----END (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/, severity: Severity.HIGH, keywords: ["-----BEGIN"] },
  { id: "jwt", name: "JSON Web Token", re: /eyJ[A-Za-z0-9_\-]+\.eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/, severity: Severity.LOW },
  { id: "basic-auth-url", name: "Credentials in URL", re: /https?:\/\/[^/\s:@]+:[^/\s:@]+@/, severity: Severity.HIGH },
  { id: "generic-secret", name: "Generic secret assignment", re: /(?:api[_-]?key|secret|passwd|password|token|access[_-]?token|client[_-]?secret)['"]?\s*[:=]\s*['"]?[0-9A-Za-z_\-!@#$%+/=]{12,}/i, severity: Severity.MEDIUM, validate: plausibleGenericSecret, keywords: ["key", "secret", "passwd", "password", "token"] },
  { id: "database-url", name: "Database URL with credentials", re: /(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s:@/]{1,100}:[^\s@/]{4,150}@[^\s/"'<>]{3,180}(?:\/[^\s"'<>]{0,120})?/i, severity: Severity.HIGH, keywords: ["://"] },
  { id: "cloudflare-token", name: "Cloudflare API token assignment", re: /cloudflare[_ -]?(?:api[_ -]?)?(?:token|key)['"]?\s*[:=]\s*['"]?[A-Za-z0-9_-]{40}/i, severity: Severity.HIGH, keywords: ["cloudflare"] },
  { id: "bearer-token", name: "Hardcoded bearer token", re: /\bBearer\s+[A-Za-z0-9._~+/-]{24,}={0,2}\b/i, severity: Severity.MEDIUM, validate: (match) => entropy(match.replace(/^Bearer\s+/i, "")) >= 3.5, keywords: ["bearer "] },
  { id: "azure-storage-key", name: "Azure Storage connection string", re: /DefaultEndpointsProtocol=https?;AccountName=[A-Za-z0-9]{3,24};AccountKey=[A-Za-z0-9+/]{60,}={0,2}/i, severity: Severity.HIGH, keywords: ["AccountKey="] },
  { id: "openai-key", name: "OpenAI API key candidate", re: /\bsk-(?:proj-|svcacct-)[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["sk-"] },
  { id: "anthropic-key", name: "Anthropic API key candidate", re: /\bsk-ant-(?:api03|admin01)-[A-Za-z0-9_-]{40,}/, severity: Severity.HIGH, keywords: ["sk-ant-"] },
  { id: "firebase", name: "Firebase URL", re: /[a-z0-9.-]+\.firebaseio\.com/, severity: Severity.LOW },

  // ---- SQL errors / banners (information disclosure)
  { id: "sql-error", name: "SQL error message", re: /(SQL syntax.*MySQL|valid MySQL result|PostgreSQL.*ERROR|ORA-\d{5}|Unclosed quotation mark|SQLite\/JDBC|SQLSTATE\[)/i, severity: Severity.MEDIUM },
  { id: "stack-trace", name: "Stack trace / exception", re: /(Traceback \(most recent call last\)|at java\.[\w.]+\(|System\.\w+Exception|Fatal error:.*on line \d+|\.rb:\d+:in)/, severity: Severity.MEDIUM },
  { id: "server-banner", name: "Software version banner", re: /(Apache\/\d+\.\d+\.\d+|nginx\/\d+\.\d+|PHP\/\d+\.\d+\.\d+|OpenSSL\/\d+\.\d+|Microsoft-IIS\/\d+\.\d+)/, severity: Severity.INFO },
  { id: "internal-ip", name: "Internal IP address", re: /\b(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})\b/, severity: Severity.LOW, validate: validIPv4 },
  { id: "public-ip", name: "Public IPv4 address reference", re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/, severity: Severity.INFO, validate: (match) => validIPv4(match) && !/^(?:10\.|127\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(match) },

  // ---- Contextual references and PII candidates. A match is not proof of exposure.
  { id: "rg", name: "Brazilian RG candidate", re: /\b(?:RG|registro\s+geral)\s*(?:n[ºo.]?\s*)?[:#-]?\s*\d{1,2}\.?\d{3}\.?\d{3}-?[0-9Xx]\b/i, severity: Severity.INFO, keywords: ["RG", "registro geral"] },
  { id: "passport", name: "Passport number candidate", re: /\b(?:passport|passaporte|passport[_ ]?number)\s*[:#-]?\s*[A-Z0-9]{6,9}\b/i, severity: Severity.INFO, keywords: ["passport", "passaporte"] },
  { id: "iban", name: "IBAN bank account", re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]){11,30}\b/, severity: Severity.MEDIUM, validate: validIBAN },
  { id: "bank-account", name: "Bank account reference", re: /\b(?:ag[eê]ncia|agency|branch|conta(?:[_ ]?(?:corrente|banc[aá]ria))?|account[_ ]?number)\s*[:#=-]\s*\d[\d .-]{3,25}\d\b/i, severity: Severity.INFO, keywords: ["conta", "account", "agency", "branch", "agência"] },
  { id: "sensitive-file", name: "Sensitive file reference", re: /(?:\/|\b)(?:[\w.-]+\/){0,5}(?:\.env(?:\.[\w-]+)?|wp-config\.php|config\.(?:json|ya?ml|ini|php)|(?:backup|dump)[\w.-]*\.(?:zip|tar|gz|sql|bak)|\.git\/config|id_rsa|\.npmrc|\.pypirc)\b/i, severity: Severity.INFO, keywords: [".env", "config", "backup", "dump", ".git", "id_rsa", ".npmrc", ".pypirc"] },
  { id: "sensitive-directory", name: "Sensitive directory reference", re: /\/(?:admin|backup|private|internal|debug|config)(?:\/[A-Za-z0-9._-]+){0,5}\/?/i, severity: Severity.INFO },
  { id: "html-comment", name: "Sensitive HTML comment", re: /<!--[\s\S]{0,200}?(?:TODO|FIXME|password|secret|api[_-]?key|internal|staging)[\s\S]{0,200}?-->/i, severity: Severity.INFO, keywords: ["<!--"] },
  { id: "code-comment", name: "Sensitive code comment", re: /(?:\/\/|\/\*)[^\r\n]{0,160}(?:TODO|FIXME|password|secret|api[_-]?key|internal)[^\r\n]{0,160}/i, severity: Severity.INFO },

  // ---- PII
  { id: "email", name: "E-mail address", re: /[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}/, severity: Severity.INFO },
  { id: "credit-card", name: "Credit card number candidate", re: /\b(?:4\d{3}(?:[ -]?\d){9,15}|5[1-5]\d{2}(?:[ -]?\d){12}|3[47]\d{2}(?:[ -]?\d){11}|6(?:011|5\d{2})(?:[ -]?\d){12})\b/, severity: Severity.MEDIUM, validate: luhn },
  { id: "cpf", name: "Brazilian CPF", re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/, severity: Severity.MEDIUM, validate: validCPF },
  { id: "cnpj", name: "Brazilian CNPJ", re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/, severity: Severity.LOW, validate: validCNPJ },
  { id: "br-phone", name: "Brazilian phone number", re: /\b(?:\+55\s?)?\(?\d{2}\)?\s?9?\d{4}-?\d{4}\b/, severity: Severity.INFO },
];

function literalCodeBlock(value: string): string {
  const longestRun = Math.max(2, ...[...value.matchAll(/`+/g)].map((match) => match[0].length));
  const fence = "`".repeat(longestRun + 1);
  return `${fence}\n${value}\n${fence}`;
}

export function scanSensitiveBody(body: string, requestID: string, host?: string): Finding[] {
    const findings: Finding[] = [];
    // Inspect response bodies regardless of URL suffix or Content-Type.
    const sample = body.slice(0, 5_000_000);
    const lowerSample = sample.toLowerCase();
    for (const rule of RULES) {
      if (rule.keywords && !rule.keywords.some((keyword) => lowerSample.includes(keyword.toLowerCase()))) continue;
      let re: RegExp;
      try {
        re = new RegExp(rule.re.source, rule.re.flags.includes("i") ? "gi" : "g");
      } catch {
        continue;
      }
      const seen = new Set<string>();
      let m: RegExpExecArray | null;
      let count = 0;
      let examined = 0;
      while ((m = re.exec(sample)) !== null && count < 50 && examined++ < 2000) {
        const match = m[0];
        if (rule.id === "code-comment" && sample[m.index - 1] === ":") continue;
        if (rule.id === "email" && /[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]*$/i.test(sample.slice(Math.max(0, m.index - 120), m.index))) continue;
        if (rule.validate && !rule.validate(match)) continue;
        if (seen.has(match)) continue;
        seen.add(match);
        count++;
      }
      if (seen.size === 0) continue;

      const samples = Array.from(seen).slice(0, 3);
      findings.push({
        name: `${rule.name} disclosed in response`,
        description: `The response body contains ${seen.size} match(es) for **${rule.name}** (rule \`${rule.id}\`).\n\n**Sample(s):**\n${literalCodeBlock(samples.join("\n"))}\n\nReview whether this data should be exposed to clients.`,
        severity: rule.severity,
        correlation: { requestID, locations: [] },
      });
    }

    if (host) {
      const normalizedHost = host.toLowerCase();
      const subdomains = new Set<string>();
      const fqdn = /\b(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,}\b/gi;
      let match: RegExpExecArray | null;
      while ((match = fqdn.exec(sample)) !== null && subdomains.size < 20) {
        const name = match[0].toLowerCase();
        if (name.endsWith(`.${normalizedHost}`)) subdomains.add(name);
      }
      if (subdomains.size) findings.push({
        name: "Subdomain reference in response",
        description: `The response references ${subdomains.size} subdomain(s) of ${normalizedHost}. This is an attack-surface signal, not proof the hosts are in scope or vulnerable.\n\n**Sample(s):**\n\`\`\`\n${[...subdomains].slice(0, 3).join("\n")}\n\`\`\``,
        severity: Severity.INFO,
        correlation: { requestID, locations: [] },
      });
    }
    return findings;
}

export default defineCheck(({ step }) => {
  step("scan", (state, context) => {
    const body = context.target.response?.getBody()?.toText();
    if (!body) return done({ state });
    return done({ findings: scanSensitiveBody(body, context.target.request.getId(), context.target.request.getHost()), state });
  });

  return {
    metadata: {
      id: "sensitive-discoverer",
      name: "Sensitive Data Discoverer (regex)",
      description:
        "Passive regex engine for all in-scope HTTP response bodies regardless of file extension or Content-Type; detects credentials, SQL errors, banners and PII with contextual validation",
      type: "passive",
      tags: [Tags.SECRET, Tags.SENSITIVE_DATA, Tags.PII, Tags.INFORMATION_DISCLOSURE],
      severities: [Severity.CRITICAL, Severity.HIGH, Severity.MEDIUM, Severity.LOW, Severity.INFO],
      aggressivity: { minRequests: 0, maxRequests: 0 },
    },
    initState: () => ({}),
  };
});
