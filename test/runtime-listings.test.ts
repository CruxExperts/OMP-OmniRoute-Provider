import { describe, expect, test } from "bun:test";
import { projectCatalog } from "../src/catalog.ts";
import { runtimeListing, usageReadout } from "../src/runtime-listings.ts";

const signal = () => new AbortController().signal;
const key = "synthetic-key";
const projection = projectCatalog({ data: [
  { id: "blocked", type: "embedding", supported_in_api: false },
  { id: "decision/one", type: "decisions", api_format: "systemone" },
] });

describe("runtime listings", () => {
  test("search and upscale use the configured prefix and runtime key", async () => {
    const paths: string[] = [];
    const server = Bun.serve({ port: 0, fetch: req => {
      expect(req.headers.get("authorization")).toBe(`Bearer ${key}`);
      paths.push(new URL(req.url).pathname);
      return Response.json({ data: paths.length === 1 ? [{ id: "provider", object: "search_provider" }, { id: "blocked", object: "search_provider" }] : [{ id: "up/one", type: "image", subtype: "upscale", factors: [2] }, { id: "gen", type: "image" }] });
    } });
    try {
      const endpoint = `http://127.0.0.1:${server.port}/prefix/v1`;
      expect([...await runtimeListing("search", projection, endpoint, key, signal())].map(([id]) => id)).toEqual(["provider"]);
      expect([...await runtimeListing("upscale", projection, endpoint, key, signal())].map(([id]) => id)).toEqual(["up/one"]);
      expect(paths).toEqual(["/prefix/v1/search", "/prefix/v1/images/upscale"]);
    } finally { server.stop(true); }
  });
  test("decision listing pages and excludes blocked rows", async () => {
    const queries: string[] = [];
    const server = Bun.serve({ port: 0, fetch: req => {
      const url = new URL(req.url); expect(url.pathname).toBe("/prefix/v1/systemone/models"); queries.push(url.searchParams.get("after") ?? "");
      return Response.json(queries.length === 1 ? { data: [{ id: "decision/one", type: "decisions", api_format: "systemone" }], has_more: true, last_id: "decision/one" } : { data: [{ id: "blocked", type: "decisions", api_format: "decisions" }], has_more: false, last_id: "blocked" });
    } });
    try {
      const result = await runtimeListing("decide", projection, `http://127.0.0.1:${server.port}/prefix/v1`, key, signal());
      expect([...result.keys()]).toEqual(["decision/one"]); expect(queries).toEqual(["", "decision/one"]);
    } finally { server.stop(true); }
  });
  test("404 permits declared decision fallback but 403 never falls back", async () => {
    let status = 404;
    const server = Bun.serve({ port: 0, fetch: () => new Response("", { status }) });
    try {
      const endpoint = `http://127.0.0.1:${server.port}`;
      expect([...await runtimeListing("decide", projection, endpoint, key, signal())].map(([id]) => id)).toEqual(["decision/one"]);
      expect((await runtimeListing("search", projection, endpoint, key, signal())).size).toBe(0);
      status = 403;
      await expect(runtimeListing("search", projection, endpoint, key, signal())).rejects.toMatchObject({ status: 403 });
      await expect(runtimeListing("decide", projection, endpoint, key, signal())).rejects.toMatchObject({ status: 403 });
    } finally { server.stop(true); }
  });
  test("malformed and duplicate listing results are rejected", async () => {
    let data: unknown = [{ id: "same", object: "search_provider" }, { id: "same", object: "search_provider" }];
    const server = Bun.serve({ port: 0, fetch: () => Response.json({ data }) });
    try {
      const endpoint = `http://127.0.0.1:${server.port}`;
      await expect(runtimeListing("search", projection, endpoint, key, signal())).rejects.toMatchObject({ code: "invalid-json" });
      data = "bad";
      await expect(runtimeListing("search", projection, endpoint, key, signal())).rejects.toMatchObject({ code: "invalid-json" });
    } finally { server.stop(true); }
  });
  test("usage separates prices, flags retention and rejects malformed values", async () => {
    let bad = false;
    const server = Bun.serve({ port: 0, fetch: req => {
      const url = new URL(req.url); expect(url.pathname).toBe("/prefix/v1/me/usage"); expect(url.searchParams.get("range")).toBe("7d"); expect(req.headers.get("authorization")).toBe(`Bearer ${key}`);
      return Response.json({ range: "7d", summary: { requests: bad ? -1 : 2, promptTokens: 10, completionTokens: 3, totalTokens: 13, costUsd: 0.25, listPriceUsd: 0.75 }, coverage: { truncatedByRetention: true } });
    } });
    try {
      const endpoint = `http://127.0.0.1:${server.port}/prefix/v1`;
      const text = await usageReadout("7d", endpoint, key, signal());
      expect(text).toContain("Cost: $0.25"); expect(text).toContain("List price: $0.75"); expect(text).toContain("Truncated by retention: yes"); expect(text).toContain("totals may be partial");
      bad = true; await expect(usageReadout("7d", endpoint, key, signal())).rejects.toMatchObject({ code: "invalid-json" });
    } finally { server.stop(true); }
  });
  test("scope failure returns a safe message and invalid ranges never request", async () => {
    let calls = 0;
    const server = Bun.serve({ port: 0, fetch: () => { calls++; return new Response("secret", { status: 403 }); } });
    try {
      const endpoint = `http://127.0.0.1:${server.port}`;
      expect(await usageReadout("30d", endpoint, key, signal())).toBe("usage unavailable for this key");
      await expect(usageReadout("other", endpoint, key, signal())).rejects.toMatchObject({ code: "invalid-json" });
      expect(calls).toBe(1);
    } finally { server.stop(true); }
  });
});
