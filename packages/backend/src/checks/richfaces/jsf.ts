import type { RuntimeContext } from "engine";

export async function freshJsfState(context: RuntimeContext): Promise<string | undefined> {
  const request = context.target.request;
  const originalBody = request.getBody()?.toText();
  if (request.getMethod().toUpperCase() !== "POST" || !originalBody) return;
  const original = new URLSearchParams(originalBody);
  if (!original.has("jsf_tree_64") || !original.has("jsf_state_64") || !original.has("jsf_viewid")) return;
  const referrer = request.getHeader("Referer")?.[0];
  if (!referrer) return;
  const page = new URL(referrer, request.getUrl());
  if (page.origin !== new URL(request.getUrl()).origin) return;
  const spec = request.toSpec();
  spec.setMethod("GET");
  spec.setPath(page.pathname);
  spec.setQuery(page.search.slice(1));
  const { response } = await context.sdk.requests.send(spec);
  if (response?.getCode() !== 200) return;
  const html = response.getBody()?.toText() ?? "";
  if (html.length > 2000000) return;
  const match = html.match(/<form\b[^>]*>([\s\S]*?)<\/form\s*>/i);
  if (!match) return;
  const fields = new URLSearchParams(originalBody);
  for (const name of ["jsf_tree_64", "jsf_state_64", "jsf_viewid"]) {
    const input = match[1].match(new RegExp(`<input\\b[^>]*name=["']${name}["'][^>]*>`, "i"))?.[0];
    const value = input?.match(/value=["']([^"']*)["']/i)?.[1];
    if (value === undefined) return;
    fields.set(name, value);
  }
  return fields.toString();
}
