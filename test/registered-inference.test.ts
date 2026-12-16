import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { THINKING_EFFORTS, streamSimple, type Api, type Context, type SimpleStreamOptions } from "@oh-my-pi/pi-ai";
import { registerCustomApi, unregisterCustomApis } from "@oh-my-pi/pi-ai/api-registry";
import { projectCatalog } from "../src/catalog.ts";
import { createBoundInferenceStream, projectedModel } from "../src/inference.ts";

const textContext: Context = { messages: [{ role: "user", content: [{ type: "text", text: "hello" }], timestamp: 1 }] };
const tool = { name: "lookup", description: "Look up a value", parameters: { type: "object" as const, properties: { value: { type: "string" as const } }, required: ["value"] } };
const chunk = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({ id: "chat-1", object: "chat.completion.chunk", created: 1, model: "fixture/model", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
const chatReply = `${chunk({ content: "ok" })}${chunk({}, "stop")}data: [DONE]\n\n`;
const responsesReply = [
  { type: "response.created", response: { id: "resp-1", object: "response", status: "in_progress", model: "fixture/model", output: [] } },
  { type: "response.output_item.added", output_index: 0, item: { id: "msg-1", type: "message", role: "assistant", status: "in_progress", content: [] } },
  { type: "response.content_part.added", item_id: "msg-1", output_index: 0, content_index: 0, part: { type: "output_text", text: "", annotations: [] } },
  { type: "response.output_text.delta", item_id: "msg-1", output_index: 0, content_index: 0, delta: "ok" },
  { type: "response.output_text.done", item_id: "msg-1", output_index: 0, content_index: 0, text: "ok" },
  { type: "response.output_item.done", output_index: 0, item: { id: "msg-1", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "ok", annotations: [] }] } },
  { type: "response.completed", response: { id: "resp-1", object: "response", status: "completed", model: "fixture/model", output: [], usage: { input_tokens: 3, output_tokens: 2, total_tokens: 5 } } },
].map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");

function registered(endpoint: string, api: "openai-responses" | "openai-completions", flags: Record<string, boolean> = {}) {
  const id = `registered-test-${randomUUID()}`;
  const guarded = id as Api;
  const projection = projectCatalog({ data: [{ id: "fixture/model", api, input_modalities: ["text"], max_input_tokens: 4096, max_output_tokens: 128, capabilities: flags }] });
  const info = projection.capabilities.get("fixture/model")!;
  if (!info.chat) throw new Error("fixture chat row missing");
  const binding = { endpoint, credential: "fixture-key", generation: 1 };
  const generation = new AbortController();
  const watchers = new Set<() => void>();
  registerCustomApi(guarded, createBoundInferenceStream({ expectedApi: guarded, expectedEndpoint: endpoint, expectedGeneration: 1, currentBinding: () => binding, currentCapabilities: model => projection.capabilities.get(model), currentSignal: () => generation.signal, stopped: () => false, watchCatalog: fn => { watchers.add(fn); return () => watchers.delete(fn); }, reconnectSettings: () => ({ maxAttempts: 1, delayMs: 1 }) }), id);
  const model = projectedModel(info.chat, guarded, `${endpoint}/v1`, 1);
  return { model, close: () => { generation.abort(); unregisterCustomApis(id); } };
}

for (const cancel of [false, true]) {
  test(`registered host serializes requests with one provider slot (${cancel ? "cancel" : "success"})`, async () => {
    const firstSeen = Promise.withResolvers<void>();
    const secondSeen = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    let requests = 0;
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch() {
      requests++;
      if (requests === 1) { firstSeen.resolve(); await release.promise; }
      else secondSeen.resolve();
      return new Response(chatReply, { headers: { "content-type": "text/event-stream" } });
    } });
    const endpoint = `http://127.0.0.1:${server.port}/prefix`;
    const fixture = registered(endpoint, "openai-completions");
    const firstAbort = new AbortController();
    try {
      const options = { maxInFlightRequests: { omniroute: 1 }, streamFirstEventTimeoutMs: 3000, streamIdleTimeoutMs: 3000 };
      const first = streamSimple(fixture.model, textContext, { ...options, signal: firstAbort.signal }).result();
      await firstSeen.promise;
      const second = streamSimple(fixture.model, textContext, options).result();
      // A short deadline deliberately tests the negative guarantee while the first response is held.
      const premature = await Promise.race([secondSeen.promise.then(() => true), Bun.sleep(100).then(() => false)]);
      expect(premature).toBe(false);
      expect(requests).toBe(1);
      if (cancel) {
        firstAbort.abort();
        expect((await first).stopReason).toBe("aborted");
        await secondSeen.promise;
      }
      release.resolve();
      const [firstResult, secondResult] = await Promise.all([first, second]);
      expect(firstResult.stopReason).toBe(cancel ? "aborted" : "stop");
      expect(secondResult.stopReason).toBe("stop");
      expect(requests).toBe(2);
    } finally { release.resolve(); firstAbort.abort(); fixture.close(); server.stop(true); }
  }, 8000);
}

for (const api of ["openai-responses", "openai-completions"] as const) {
  test(`registered ${api} enforces catalog wire controls after payload replacement`, async () => {
    const seen: Array<{ path: string; body: Record<string, unknown>; headers: Headers }> = [];
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
      seen.push({ path: new URL(request.url).pathname, body: await request.json() as Record<string, unknown>, headers: request.headers });
      return new Response(api === "openai-responses" ? responsesReply : chatReply, { headers: { "content-type": "text/event-stream" } });
    } });
    const fixture = registered(`http://127.0.0.1:${server.port}/prefix`, api, { tool_calling: false, temperature: false, reasoning: false, structured_output: false });
    try {
      let callbackCalled = false;
      const options: SimpleStreamOptions = { temperature: 0.8, maxTokens: 999, reasoning: THINKING_EFFORTS.find(e => e === "high")!, headers: { "x-fixture-option": "retained", authorization: "Bearer wrong", cookie: "bad" }, onPayload: payload => { callbackCalled = true; return { ...(payload as object), temperature: 0.7, max_tokens: 999, marker: "replacement" }; } };
      const result = await streamSimple(fixture.model, { ...textContext, tools: [tool] }, options).result();
      expect(result.stopReason).toBe("stop");
      expect(callbackCalled).toBe(true);
      expect(seen).toHaveLength(1);
      const request = seen[0]!;
      expect(request.path).toBe(api === "openai-responses" ? "/prefix/v1/responses" : "/prefix/v1/chat/completions");
      expect(request.headers.get("authorization")).toBe("Bearer fixture-key");
      expect(request.headers.get("cookie")).toBeNull();
      expect(request.headers.get("x-fixture-option")).toBe("retained");
      expect(request.body.model).toBe("fixture/model");
      expect(request.body.marker).toBe("replacement");
      expect(request.body.tools).toBeUndefined();
      expect(request.body.temperature).toBeUndefined();
      expect(request.body.reasoning).toBeUndefined();
      expect(request.body.reasoning_effort).toBeUndefined();
      expect(request.body.max_tokens).toBe(128);
      for (const key of ["max_completion_tokens", "max_output_tokens"]) if (key in request.body) expect(request.body[key]).toBe(128);

      const imageContext: Context = { messages: [{ role: "user", content: [{ type: "image", data: "AA==", mimeType: "image/png" }], timestamp: 1 }] };
      expect(() => streamSimple(fixture.model, imageContext)).toThrow("OmniRoute request conflicts with live model capabilities");
      const structured = await streamSimple(fixture.model, textContext, { onPayload: payload => ({ ...(payload as object), ...(api === "openai-responses" ? { text: { format: { type: "json_object" } } } : { response_format: { type: "json_object" } }) }) }).result();
      expect(structured.stopReason).toBe("error");
      const changedModel = await streamSimple(fixture.model, textContext, { onPayload: payload => ({ ...(payload as object), model: "other" }) }).result();
      expect(changedModel.stopReason).toBe("error");
      expect(seen).toHaveLength(1);
    } finally { fixture.close(); server.stop(true); }
  });
}

test("registered adapter withholds a valid tool when a later tool fails validation", async () => {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() {
    const calls = [
      { index: 0, id: "first", type: "function", function: { name: "lookup", arguments: '{"value":"yes"}' } },
      { index: 1, id: "second", type: "function", function: { name: "lookup", arguments: '{"value":42}' } },
    ];
    return new Response(`${chunk({ tool_calls: calls })}${chunk({}, "tool_calls")}data: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
  } });
  const fixture = registered(`http://127.0.0.1:${server.port}`, "openai-completions", { tool_calling: true });
  try {
    const events = [];
    for await (const event of streamSimple(fixture.model, { ...textContext, tools: [{ ...tool, customFormat: { syntax: "regex", definition: ".*" } }] })) events.push(event);
    expect(events.some(event => event.type.startsWith("toolcall_"))).toBe(false);
    expect(events.at(-1)?.type).toBe("error");
  } finally { fixture.close(); server.stop(true); }
});

test("registered adapter accepts a declared custom wire name", async () => {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch() {
    const call = { index: 0, id: "wire-call", type: "function", function: { name: "wire_lookup", arguments: '{"value":"yes"}' } };
    return new Response(`${chunk({ tool_calls: [call] })}${chunk({}, "tool_calls")}data: [DONE]\n\n`, { headers: { "content-type": "text/event-stream" } });
  } });
  const fixture = registered(`http://127.0.0.1:${server.port}`, "openai-completions", { tool_calling: true });
  try {
    const events = [];
    for await (const event of streamSimple(fixture.model, { ...textContext, tools: [{ ...tool, customWireName: "wire_lookup" }] })) events.push(event);
    expect(events.filter(event => event.type === "toolcall_end")).toHaveLength(1);
    const terminal = events.at(-1);
    expect(terminal?.type).toBe("done");
    if (terminal?.type === "done") expect(terminal.message.content).toContainEqual(expect.objectContaining({ type: "toolCall", id: "wire-call", name: "wire_lookup", arguments: { value: "yes" } }));
  } finally { fixture.close(); server.stop(true); }
});
