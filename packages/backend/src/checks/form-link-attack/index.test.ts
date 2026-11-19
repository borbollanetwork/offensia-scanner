import { describe, expect, it } from "vitest";

import { parseForms, parseLinks, selectPoints, sqlBooleanPairs } from "./index";

describe("discovered insertion points", () => {
  it("keeps a valid record value when the first link uses id=0", () => {
    const html = '<a href="/ReadNews.aspx?id=0">empty</a><a href="/ReadNews.aspx?id=1">news</a>';
    const points = selectPoints(parseLinks(html, "/login.aspx"), 10);
    expect(points.map((point) => point.fields.id)).toEqual(["1", "0"]);
  });

  it("caps repeated values per insertion point", () => {
    const html = Array.from({ length: 20 }, (_, i) => `<a href="/ReadNews.aspx?id=${i}">news</a>`).join("");
    expect(selectPoints(parseLinks(html, "/"), 20)).toHaveLength(2);
  });

  it("tries numeric SQL conditions before quoted conditions for numeric IDs", () => {
    expect(sqlBooleanPairs("3")[0]).toEqual({ trueP: " AND 1=1", falseP: " AND 1=2" });
    expect(sqlBooleanPairs("news")[0]?.trueP).toContain("' AND '");
  });

  it("selects only username and password from a POST login form", () => {
    const html = '<form method="post" action="/login.aspx?next=%2Fhome"><input type="hidden" name="csrf" value="token"><input name="username" type="text"><input type="password" name="password"></form>';
    const points = parseForms(html, "/");
    expect(points.map((point) => point.target)).toEqual(["username", "password"]);
    expect(points.every((point) => point.method === "POST" && point.origin === "login-form" && point.fields.csrf === "token")).toBe(true);
  });

  it("does not create probes for other POST forms", () => {
    const html = '<form method="POST" action="/delete"><input name="username"><input type="password" name="password"></form>';
    expect(parseForms(html, "/")).toEqual([]);
    const signup = '<form method="POST" action="/signup"><input name="username"><input type="password" name="password"></form>';
    expect(parseForms(signup, "/")).toEqual([]);
  });
});
