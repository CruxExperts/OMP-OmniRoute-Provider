import { describe, expect, test } from "bun:test";
import { executeRuntime, type RuntimeInput } from "../src/runtime-inference.ts";

const image = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/a1sAAAAASUVORK5CYII=", "base64"));
const audio = Uint8Array.from(Buffer.from("SUQzBAAAAAAA", "base64"));
const img = { name: "x.png", data: image, mime: "image/png", ext: "png", kind: "image" as const };
const sound = { name: "x.mp3", data: audio, mime: "audio/mpeg", ext: "mp3", kind: "audio" as const };
const cases: { input: RuntimeInput; path: string; response: unknown; expected: Record<string, unknown> }[] = [
  { input: { action: "embed", model: "a/b", input: "hi" }, path: "embeddings", response: { data: [{ index: 0, embedding: [0.25, -0.5] }] }, expected: { model: "a/b", input: "hi", encoding_format: "float" } },
  { input: { action: "embed-media", model: "a/b", upload: img }, path: "multimodal-embeddings", response: { data: [{ index: 0, embedding: [1] }] }, expected: { model: "a/b" } },
  { input: { action: "rerank", model: "a/b", query: "q", documents: ["a"] }, path: "rerank", response: { results: [{ index: 0, relevance_score: 0.5 }] }, expected: { model: "a/b", query: "q", documents: ["a"] } },
  { input: { action: "moderate", model: "a/b", input: "hi" }, path: "moderations", response: { results: [{ flagged: false }] }, expected: { model: "a/b", input: "hi" } },
  ...(["image", "video", "music"] as const).map(action => ({ input: { action, model: "a/b", prompt: "hi" } as RuntimeInput, path: action === "image" ? "images/generations" : action === "video" ? "videos/generations" : "music/generations", response: { data: [{ url: "https://example.com/result" }] }, expected: { model: "a/b", prompt: "hi" } })),
  { input: { action: "edit-image", model: "a/b", prompt: "hi", upload: img }, path: "images/edits", response: { data: [{ b64_json: Buffer.from(image).toString("base64") }] }, expected: { model: "a/b", prompt: "hi" } },
  { input: { action: "upscale", model: "a/b", upload: img, factor: 2 }, path: "images/upscale", response: { data: [{ url: "/v1/media/result" }] }, expected: { model: "a/b", factor: 2 } },
  { input: { action: "ocr", model: "a/b", upload: img }, path: "ocr", response: { pages: [{ markdown: "hi" }] }, expected: { model: "a/b" } },
  { input: { action: "tokens", model: "a/b", input: "hi", api: "openai-responses" }, path: "responses/input_tokens", response: { input_tokens: 2 }, expected: { model: "a/b", input: "hi" } },
  { input: { action: "tokens", model: "a/b", input: "hi", api: "openai-completions" }, path: "messages/count_tokens", response: { input_tokens: 2 }, expected: { model: "a/b", messages: [{ role: "user", content: "hi" }] } },
  { input: { action: "decide", model: "a/b", format: "systemone", input: "hi", instructions: "choose", question: "choice", labels: ["a", "b"] }, path: "systemone", response: { answers: { q: "a" } }, expected: { model: "a/b", state: "hi" } },
  { input: { action: "decide", model: "a/b", format: "decisions", input: "hi", instructions: "judge", question: "predicate" }, path: "decisions", response: { answers: [{ value: true }] }, expected: { model: "a/b", input: "hi" } },
  { input: { action: "search", query: "hi", provider: "p" }, path: "search", response: { results: [] }, expected: { query: "hi", provider: "p" } },
  { input: { action: "fetch", url: "https://example.com/" }, path: "web/fetch", response: { content: "hi" }, expected: { url: "https://example.com/", format: "markdown", depth: 0 } },
  { input: { action: "map", url: "https://example.com/" }, path: "web/map", response: { success: true, links: [] }, expected: { url: "https://example.com/", limit: 100 } },
  { input: { action: "classify", input: "hi", labels: ["a", "b"] }, path: "classify", response: { category: "a" }, expected: { input: "hi", labels: ["a", "b"] } },
  { input: { action: "segment", content: "hi" }, path: "segment", response: { chunks: ["hi"] }, expected: { content: "hi", return_chunks: true } },
  { input: { action: "music-plan", prompt: "hi" }, path: "music/plan", response: { sections: ["intro"] }, expected: { prompt: "hi" } },
];

describe("runtime codecs", () => {
  for (const item of cases) test(`${item.input.action}: fixed wire and malformed result`, async () => {
    let calls = 0; let invalid = false;
    const server = Bun.serve({ port: 0, fetch: async req => {
      calls++;
      expect(req.method).toBe("POST"); expect(new URL(req.url).pathname).toBe(`/prefix/v1/${item.path}`);
      expect(req.headers.get("authorization")).toBe("Bearer synthetic-key");
      expect(await req.json()).toMatchObject(item.expected);
      return Response.json(invalid ? { error: "no" } : item.response);
    } });
    try {
      await executeRuntime(item.input, `http://127.0.0.1:${server.port}/prefix`, "synthetic-key", new AbortController().signal);
      invalid = true;
      await expect(executeRuntime(item.input, `http://127.0.0.1:${server.port}/prefix`, "synthetic-key", new AbortController().signal)).rejects.toMatchObject({ code: "invalid-json" });
      expect(calls).toBe(2);
    } finally { server.stop(true); }
  });
  for (const action of ["transcribe", "translate"] as const) test(`${action}: multipart contains synthetic filename and bytes`, async () => {
    const server = Bun.serve({ port: 0, fetch: async req => { const data = await req.formData(); const file = data.get("file") as File; expect(file.name).toBe("input.mp3"); expect(new Uint8Array(await file.arrayBuffer())).toEqual(audio); expect(data.get("model")).toBe("a/b"); return Response.json({ text: "hello" }); } });
    try { const result = await executeRuntime({ action, model: "a/b", upload: sound }, `http://127.0.0.1:${server.port}`, "synthetic-key", new AbortController().signal); expect(new TextDecoder().decode(result.files[0]!.data)).toBe("hello"); } finally { server.stop(true); }
  });
  for (const action of ["speech", "sound"] as const) test(`${action}: validates binary audio`, async () => {
    const server = Bun.serve({ port: 0, fetch: () => new Response(audio) });
    try { const input: RuntimeInput = action === "speech" ? { action, model: "a/b", input: "hi", voice: "v" } : { action, text: "hi" }; expect((await executeRuntime(input, `http://127.0.0.1:${server.port}`, "synthetic-key", new AbortController().signal)).files[0]?.data).toEqual(audio); } finally { server.stop(true); }
  });
  test("rejects unsafe URLs before dispatch", async () => {
    await expect(executeRuntime({ action: "fetch", url: "https://127.0.0.1/private" }, "http://127.0.0.1:1", "synthetic-key", new AbortController().signal)).rejects.toMatchObject({ code: "invalid-json" });
  });
  test("sanitizes provider metadata and rejects credential output", async () => {
    let secret = false;
    const server = Bun.serve({ port: 0, fetch: () => Response.json({ result: secret ? "synthetic-key" : "ok", nested: { authorization: "bad", useful: true } }) });
    try { const input = { action: "segment", content: "hi" } as const; const endpoint = `http://127.0.0.1:${server.port}`; const result = await executeRuntime(input, endpoint, "synthetic-key", new AbortController().signal); expect(JSON.parse(new TextDecoder().decode(result.files[0]!.data))).toEqual({ result: "ok", nested: { useful: true } }); secret = true; await expect(executeRuntime(input, endpoint, "synthetic-key", new AbortController().signal)).rejects.toMatchObject({ code: "invalid-json" }); } finally { server.stop(true); }
  });
});


test("all media items are validated, URLs remain inert, redirects never replay", async () => {
  let calls = 0;
  let data: unknown[] | undefined;
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() {
    calls++;
    return data ? Response.json({data}) : new Response(null,{status:307,headers:{location:"/unexpected"}});
  }});
  const run = () => executeRuntime({action:"image",model:"a/b",prompt:"test"},server.url.href,"synthetic-key",new AbortController().signal);
  try {
    await expect(run()).rejects.toMatchObject({code:"redirect"});
    const valid = {url:"/v1/media/safe"};
    for (data of [[valid,{error:"failed"}], [valid,{url:"/v1/media/%2e%2e/bad"}], [valid,{url:"https://media.example/#"}], [{...valid,b64_json:null}],Array(17).fill(valid)]) await expect(run()).rejects.toMatchObject({code:"invalid-json"});
    data = [valid,{url:"https://media.example/item"}];
    const result = await run();
    expect(JSON.parse(new TextDecoder().decode(result.files[0]?.data))).toEqual([valid.url,"https://media.example/item"]);
    expect(calls).toBe(7);
  } finally { server.stop(true); }
});

test("structured results reject mixed failures without discarding ordinary error text", async () => {
  let response: unknown;
  const server = Bun.serve({ port: 0, fetch: () => Response.json(response) });
  const run = (input: RuntimeInput) => executeRuntime(input, server.url.href, "synthetic-key", new AbortController().signal);
  const map = { action: "map", url: "https://example.com/" } as const;
  const search = { action: "search", query: "hi" } as const;
  try {
    for (const links of [["https://example.com/ok", { error: "failed" }], ["https://example.com/ok", { title: "missing URL" }], ["https://example.com/ok", 42]]) {
      response = { success: true, links };
      await expect(run(map)).rejects.toMatchObject({ code: "invalid-json" });
    }
    const links = ["https://example.com/error", { url: "https://example.com/page", title: "Error handling", description: "An error occurred" }];
    response = { success: true, links };
    expect(JSON.parse(new TextDecoder().decode((await run(map)).files[0]!.data))).toEqual(links);
    response = { results: [{ url: "https://example.com/ok" }, { error: "failed" }] };
    await expect(run(search)).rejects.toMatchObject({ code: "invalid-json" });
    const results = [{ url: "https://example.com/error", title: "Error handling" }];
    response = { results };
    expect(JSON.parse(new TextDecoder().decode((await run(search)).files[0]!.data))).toEqual(results);
    for (const action of ["classify", "segment", "music-plan"] as const) {
      const input: RuntimeInput = action === "classify" ? { action, input: "hi", labels: ["a", "b"] } : action === "segment" ? { action, content: "hi" } : { action, prompt: "hi" };
      for (const failed of [{ error: { message: "failed" } }, { success: false }, { status: "failed" }]) {
        response = { results: [{ text: "ok" }, { nested: failed }] };
        await expect(run(input)).rejects.toMatchObject({ code: "invalid-json" });
      }
      response = { results: [{ text: "An error occurred", status: "ok", error: null }] };
      expect(JSON.parse(new TextDecoder().decode((await run(input)).files[0]!.data))).toEqual({ results: [{ text: "An error occurred", status: "ok" }] });
    }
  } finally { server.stop(true); }
});
