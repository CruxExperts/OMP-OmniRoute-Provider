import { readLiveCatalog } from "../src/live-catalog.ts";
import { afterEach, expect, test } from "bun:test";
import { requestJson, requestStream } from "../src/transport.ts";
import type { TransportError } from "../src/transport.ts";
const servers: Array<{ stop(): void }> = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.stop();
});

function fixture(handler: (request: Request) => Response | Promise<Response>): string {
  const server = Bun.serve({ port: 0, fetch: handler });
  servers.push(server);
  return `http://127.0.0.1:${server.port}`;
}

async function expectTransport(promise: Promise<unknown>, code: TransportError["code"]): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code });
}

test("bounded JSON reads reject oversized and over-deep responses", async () => {
  const endpoint = fixture((request) => request.url.endsWith("/large")
    ? new Response(JSON.stringify({ payload: "0123456789" }))
    : new Response(JSON.stringify({ a: { b: { c: { d: 1 } } } }), { headers: { "content-type": "application/json" } }));
  await expectTransport(requestJson(`${endpoint}/large`, "secret", { maxBytes: 8 }), "payload-too-large");
  await expectTransport(requestJson(`${endpoint}/deep`, "secret", { maxDepth: 2 }), "depth-limit");
});

test("safe reads retry one transient status but writes never retry", async () => {
  let reads = 0;
  let writes = 0;
  const endpoint = fixture((request) => {
    if (request.method === "POST") {
      writes += 1;
      return new Response("no", { status: 503 });
    }
    reads += 1;
    return reads === 1 ? new Response("retry", { status: 503, headers: { "retry-after": "0" } }) : Response.json({ ok: true });
  });
  await expect(requestJson(endpoint, "secret", { totalBudgetMs: 2_000 }, undefined, { safeRead: true, maxRetries: 1 })).resolves.toEqual({ ok: true });
  expect(reads).toBe(2);
  await expectTransport(requestJson({ endpoint, method: "POST", body: "{}" }, "secret", { totalBudgetMs: 2_000 }, undefined, { safeRead: true, maxRetries: 1 }), "http");
  expect(writes).toBe(1);
});

test("redirects are rejected before credentials can be forwarded", async () => {
  let redirected = false;
  let endpoint = "";
  endpoint = fixture((request) => {
    if (request.url.endsWith("/start")) return new Response(null, { status: 302, headers: { location: `${endpoint}/sink` } });
    redirected = request.headers.has("authorization");
    return Response.json({ ok: true });
  });
  await expectTransport(requestJson(`${endpoint}/start`, "secret"), "redirect");
  expect(redirected).toBe(false);
});

test("stream responses remain bounded and cancellation is typed", async () => {
  const endpoint = fixture(() => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode("1234"));
      controller.enqueue(new TextEncoder().encode("5678"));
      controller.close();
    },
  })));
  const response = await requestStream(endpoint, "secret", { maxBytes: 5 });
  await expectTransport(response.text(), "payload-too-large");
  const controller = new AbortController();
  controller.abort();
  await expectTransport(requestJson(endpoint, "secret", undefined, controller.signal), "aborted");
});

test("TLS failures are classified without exposing certificate details", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = Object.assign(async () => {
    throw Object.assign(new TypeError("private gateway hostname"), {
      cause: Object.assign(new Error("private certificate detail"), { code: "ERR_TLS_CERT_ALTNAME_INVALID" }),
    });
  }, { preconnect: original.preconnect });
  try {
    await expect(requestJson("https://llm.example.com/api/cloud/auth", "fixture-key"))
      .rejects.toMatchObject({ code: "tls", message: "TLS connection failed" });
  } finally {
    globalThis.fetch = original;
  }
});


test("catalog cursors stay opaque and incomplete snapshots never escape", async () => {
  let mode = "ok";
  const cursors: (string | null)[] = [];
  const endpoint = fixture(req => {
    const query = new URL(req.url).searchParams;
    const after = query.get("after");
    cursors.push(after);
    if (mode === "legacy") return query.has("limit") ? new Response(null, {status: 422}) : Response.json({data: []});
    const headers = {
      "X-Model-Catalog-Version": after && mode.startsWith("changed") ? "b" : "a",
      "x-omniroute-catalog": after ? mode : "fresh",
      "x-omniroute-catalog-status": after && mode.endsWith("partial") ? "partial" : "complete",
    };
    if (!after || mode === "loop") return Response.json({ data: [{ id: "auto/a+b" }], has_more: true, last_id: "auto/a+b" }, { headers });
    if (mode === "401" || mode === "503") return new Response(null, { status: Number(mode) });
    if (mode === "changed-malformed") return new Response("not json", { headers });
    return Response.json({ data: [{ id: "p/e", type: "embedding" }], has_more: false }, { headers });
  });
  expect((await readLiveCatalog(endpoint, "fixture")).data).toHaveLength(2);
  expect(cursors.splice(0)).toEqual([null, "auto/a+b"]);
  for (mode of ["loop", "changed", "last-good", "stale", "build-timeout", "partial", "changed-stale", "changed-partial", "changed-malformed", "401", "503"]) {
    await expect(readLiveCatalog(endpoint, "fixture")).rejects.toMatchObject({code: mode === "loop" ? "invalid_live_data" : mode === "changed-malformed" ? "invalid-json" : Number(mode) ? "http" : "network"});
    expect(cursors.splice(0)).toEqual(mode === "changed" ? [null, "auto/a+b", null, "auto/a+b"] : mode === "503" ? [null, "auto/a+b", "auto/a+b"] : [null, "auto/a+b"]);
  }
  mode = "legacy";
  expect(await readLiveCatalog(endpoint, "fixture")).toEqual({data: []});
  expect(cursors).toEqual([null, null]);
});

test("catalog version drift restarts once from the first page and discards all old rows", async () => {
  const cursors: (string | null)[] = [];
  const newFirst = [{ id: "new/first" }, { id: "shared/cursor", name: "new" }];
  const newLast = [{ id: "new/last" }];
  const endpoint = fixture(req => {
    const after = new URL(req.url).searchParams.get("after");
    cursors.push(after);
    const headers = { "x-model-catalog-version": cursors.length === 1 ? "a" : "b" };
    switch (cursors.length) {
      case 1: return Response.json({ data: [{ id: "old/only" }, { id: "shared/cursor", name: "old" }], has_more: true, last_id: "shared/cursor" }, { headers });
      case 2: return Response.json({ data: [{ id: "mixed/only" }], has_more: false }, { headers });
      case 3: return Response.json({ data: newFirst, has_more: true, last_id: "shared/cursor" }, { headers });
      case 4: return Response.json({ data: newLast, has_more: false }, { headers });
      default: return new Response(null, { status: 500 });
    }
  });
  expect(await readLiveCatalog(endpoint, "fixture")).toEqual({ data: [...newFirst, ...newLast] });
  expect(cursors).toEqual([null, "shared/cursor", null, "shared/cursor"]);
});

test("a restarted catalog cannot lose version evidence on either page", async () => {
  for (const versions of [["a", "b", "b", null], ["a", "b", "", "b"]]) {
    let pages = 0;
    const request: typeof requestJson = async (_target, _key, limits) => {
      const version = versions[pages++];
      limits?.onResponse?.(new Headers(version == null ? {} : { "x-model-catalog-version": version }), 1);
      return { data: [{ id: "item" }], has_more: pages % 2 === 1, last_id: "item" };
    };
    await expect(readLiveCatalog("https://fixture.invalid", "fixture", undefined, request))
      .rejects.toMatchObject({ reason: "catalog_changed" });
  }
});

test("catalog version restart shares the original page and byte bounds", async () => {
  for (const [expectedPages, size] of [[64, 1], [4, 8 * 1024 * 1024]] as const) {
    let pages = 0;
    const request: typeof requestJson = async (_target, _key, limits) => {
      const id = `p/${++pages}`;
      limits?.onResponse?.(new Headers({ "x-model-catalog-version": pages === 1 ? "a" : "b" }), size);
      return { data: [{ id }], has_more: true, last_id: id };
    };
    await expect(readLiveCatalog("https://fixture.invalid", "fixture", undefined, request)).rejects.toMatchObject({ code: "invalid_live_data" });
    expect(pages).toBe(expectedPages);
  }
});

test("catalog version drift cannot restart after binding cancellation", async () => {
  const controller = new AbortController();
  let pages = 0;
  const request: typeof requestJson = async (_target, _key, limits) => {
    const id = `p/${++pages}`;
    limits?.onResponse?.(new Headers({ "x-model-catalog-version": pages === 1 ? "a" : "b" }), 1);
    if (pages === 2) controller.abort();
    return { data: [{ id }], has_more: true, last_id: id };
  };
  await expect(readLiveCatalog("https://fixture.invalid", "fixture", controller.signal, request)).rejects.toMatchObject({ name: "AbortError" });
  expect(pages).toBe(2);
});

test("paging cannot be used as arbitrary query and decoding is fatal", async () => {
  const endpoint = fixture(() => new Response(new Uint8Array([34, 255, 34])));
  for (const change of [{method:"POST"}, {path:"/v1/chat"}, {query:"x=1"}, {catalogPage:{limit:0}}, {catalogPage:{limit:1,after:"\n"}}]) {
    await expectTransport(requestJson({endpoint,path:"/v1/models",catalogPage:{limit:1}, ...change}), "invalid-endpoint");
  }
  await expectTransport(requestJson(endpoint), "invalid-json");
});
