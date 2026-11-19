import { randomHex } from "../utils/crypto-lite";

export function newMarker(prefix: string): string {
  const normalized = prefix.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "probe";
  return `${normalized}-${randomHex(6)}`;
}

export function sanitizeText(value: string, options: { mode?: "display" | "export" } = {}): string {
  if (options.mode !== "export") return value;
  return value
    .replace(/\b(Bearer\s+)([A-Za-z0-9._~+\/-]+)/gi, (_match, prefix: string, token: string) => `${prefix}${token.slice(0, 6)}…${token.slice(-6)}`)
    .replace(/\b(session=)[^\s;]+/gi, "$1<redacted>")
    .replace(/\b(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})\b/g, "<redacted>")
    .replace(/\b(client_secret|password|passwd|api[-_]?key)=[^\s&]+/gi, "$1=<redacted>");
}
