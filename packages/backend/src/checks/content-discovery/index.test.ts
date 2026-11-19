import { describe, expect, it, vi } from "vitest";
import { ScanAggressivity, type RuntimeContext } from "engine";

import check from "./index";

describe("content discovery target routing", () => {
  it("queues a successful parameterized HTML link for focused checks", async () => {
    const queued = vi.fn();
    const toSpec = () => {
      let path = "/";
      let query = "";
      return {
        setMethod: vi.fn(), setBody: vi.fn(),
        setPath: (value: string) => { path = value; },
        setQuery: (value: string) => { query = value; },
        getPath: () => path,
        getQuery: () => query,
      };
    };
    const response = (code: number, body = "", type = "text/html") => ({
      getCode: () => code,
      getBody: () => ({ toText: () => body }),
      getHeader: (name: string) => name === "Content-Type" ? [type] : undefined,
    });
    const context = {
      target: {
        request: { toSpec, getPath: () => "/", getHost: () => "example.test", getTls: () => false, getPort: () => 80 },
        response: response(200, '<a href="/items?id=3">Item</a>'),
      },
      sdk: { requests: { send: async (spec: ReturnType<typeof toSpec>) => {
        if (spec.getPath() === "/items" && spec.getQuery() === "id=3") {
          return { request: { getId: () => "found", getHost: () => "example.test" }, response: response(200, "<html>item</html>") };
        }
        return { request: { getId: () => "other", getHost: () => "example.test" }, response: response(404) };
      } } },
      runtime: { discovery: { enqueue: queued } },
      config: { aggressivity: ScanAggressivity.LOW, profile: "light" },
    } as unknown as RuntimeContext;
    const task = check.create(context);
    await task.tick();
    await task.tick();
    expect(queued).toHaveBeenCalledExactlyOnceWith("found");
  });
});
