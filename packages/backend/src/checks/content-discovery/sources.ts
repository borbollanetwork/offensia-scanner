export type DiscoveryCandidate = {
  path: string;
  source: "robots.txt" | "sitemap.xml" | "html" | "javascript" | "wordlist";
  depth?: number;
};

export function localPath(value: string, origin: string, base = origin): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes("*") || trimmed.includes("$") || trimmed.startsWith("//")) {
    return undefined;
  }
  try {
    const url = new URL(trimmed, base);
    if (url.origin !== origin || url.username || url.password) return undefined;
    if (!url.pathname.startsWith("/") || url.pathname === "/") return undefined;
    if (url.search.length > 256 || [...url.searchParams].length > 10) return undefined;
    return url.pathname + url.search;
  } catch {
    return undefined;
  }
}

export function htmlCandidates(
  html: string,
  basePath: string,
  origin: string,
  maxPaths: number,
): DiscoveryCandidate[] {
  const out: DiscoveryCandidate[] = [];
  const seen = new Set<string>();
  const href = /<(?:a|script)\b[^>]*\b(?:href|src)\s*=\s*["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  const base = new URL(basePath, origin).href;
  while ((match = href.exec(html.slice(0, 262144))) !== null && out.length < maxPaths) {
    const value = match[1];
    if (!value || value.startsWith("#") || value.startsWith("?")) continue;
    const path = localPath(value.replace(/&amp;/g, "&"), origin, base);
    if (!path || seen.has(path)) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|$)/i.test(path)) continue;
    if (/\.(?:pdf|zip|gz|png|jpe?g|gif|svg|woff2?|css|mp4|mp3)(?:\?|$)/i.test(path)) continue;
    seen.add(path);
    out.push({ path, source: "html" });
  }
  return out;
}

export function javascriptCandidates(
  source: string,
  basePath: string,
  origin: string,
  maxPaths: number,
): DiscoveryCandidate[] {
  const out: DiscoveryCandidate[] = [];
  const seen = new Set<string>();
  const literal = /["'`]((?:\/|https?:\/\/)[A-Za-z0-9_./?=&%+-]{3,200})["'`]/gi;
  const base = new URL(basePath, origin).href;
  let match: RegExpExecArray | null;
  while ((match = literal.exec(source.slice(0, 524288))) !== null && out.length < maxPaths) {
    const path = localPath(match[1] ?? "", origin, base);
    if (!path || seen.has(path)) continue;
    if (/\/(?:logout|signout|delete|remove|destroy|reset|unsubscribe)(?:\/|\?|$)/i.test(path)) continue;
    if (/\.(?:png|jpe?g|gif|svg|woff2?|css|mp4|mp3)(?:\?|$)/i.test(path)) continue;
    seen.add(path);
    out.push({ path, source: "javascript" });
  }
  return out;
}

export function discoveryCandidates(
  robots: string,
  sitemap: string,
  origin: string,
  maxPaths: number,
): DiscoveryCandidate[] {
  const out: DiscoveryCandidate[] = [];
  const seen = new Set<string>();
  const add = (value: string, source: DiscoveryCandidate["source"]) => {
    if (out.length >= maxPaths) return;
    const path = localPath(value, origin);
    if (!path || seen.has(path)) return;
    seen.add(path);
    out.push({ path, source });
  };

  for (const line of robots.slice(0, 65536).split(/\r?\n/)) {
    const match = /^\s*(?:Allow|Disallow)\s*:\s*([^#\s]+)/i.exec(line);
    if (match?.[1]) add(match[1], "robots.txt");
  }
  const loc = /<loc(?:\s[^>]*)?>\s*([^<]+?)\s*<\/loc>/gi;
  let match: RegExpExecArray | null;
  const xml = sitemap.slice(0, 262144);
  while ((match = loc.exec(xml)) !== null && out.length < maxPaths) {
    if (match[1]) add(match[1].replace(/&amp;/g, "&"), "sitemap.xml");
  }
  return out;
}
