import { describe, expect, it } from "vitest";

import { discoveryCandidates, htmlCandidates, javascriptCandidates, localPath } from "./sources";

describe("discoveryCandidates", () => {
  const origin = "http://businesscorp.com.br";

  it("extracts the paths shown in robots.txt and sitemap.xml", () => {
    const robots = [
      "User-agent: *",
      "Disallow: /_restrito",
      "Disallow: /_docs",
      "Disallow: /admin",
      "Disallow: /bkp",
      "Allow: /configuracoes/comunicacao/projeto.txt",
    ].join("\n");
    const sitemap = `<urlset><url><loc>${origin}/</loc></url><url><loc>${origin}/painelcliente/</loc></url></urlset>`;
    expect(discoveryCandidates(robots, sitemap, origin, 40)).toEqual([
      { path: "/_restrito", source: "robots.txt" },
      { path: "/_docs", source: "robots.txt" },
      { path: "/admin", source: "robots.txt" },
      { path: "/bkp", source: "robots.txt" },
      { path: "/configuracoes/comunicacao/projeto.txt", source: "robots.txt" },
      { path: "/painelcliente/", source: "sitemap.xml" },
    ]);
  });

  it("rejects external origins, wildcard rules and duplicates", () => {
    const robots = "Disallow: /admin\nDisallow: /*\nDisallow: //evil.example/path";
    const sitemap = `<urlset><loc>${origin}/admin</loc><loc>https://other.example/private</loc></urlset>`;
    expect(discoveryCandidates(robots, sitemap, origin, 40)).toEqual([
      { path: "/admin", source: "robots.txt" },
    ]);
  });

  it("caps source-derived requests", () => {
    expect(discoveryCandidates("Disallow: /a\nDisallow: /b", "", origin, 1)).toEqual([
      { path: "/a", source: "robots.txt" },
    ]);
  });

  it("follows local relative links while rejecting external and destructive links", () => {
    const html = '<a href="../docs/">docs</a><a href="https://other.example/secret">external</a>' +
      '<a href="/logout">exit</a><a href="/admin">admin</a>';
    expect(htmlCandidates(html, "/painelcliente/home", origin, 10)).toEqual([
      { path: "/docs/", source: "html" },
      { path: "/admin", source: "html" },
    ]);
  });

  it("keeps bounded query strings and extracts local script URLs", () => {
    const html = '<a href="/api/users?page=2">API</a><script src="/static/app.js"></script>';
    expect(htmlCandidates(html, "/", origin, 10)).toEqual([
      { path: "/api/users?page=2", source: "html" },
      { path: "/static/app.js", source: "html" },
    ]);
    expect(localPath("https://other.example/api", origin)).toBeUndefined();
    expect(localPath("/api/users?page=2", origin)).toBe("/api/users?page=2");
  });

  it("extracts same-origin API paths from JavaScript literals", () => {
    const source = 'fetch("/api/users?page=2"); fetch("https://other.example/secret");';
    expect(javascriptCandidates(source, "/static/app.js", origin, 10)).toEqual([
      { path: "/api/users?page=2", source: "javascript" },
    ]);
  });
});
