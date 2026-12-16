import { describe, expect, test } from "bun:test";
import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { promptRuntimeInput } from "../src/runtime-input.ts";

function host(answers: (string | undefined)[]) {
  const prompts: { title: string; choices?: string[] }[] = [];
  const ctx = { ui: {
    input: async (title: string) => { prompts.push({ title }); return answers.shift(); },
    select: async (title: string, choices: string[]) => { prompts.push({ title, choices }); return answers.shift(); },
  } } as unknown as ExtensionContext;
  return { ctx, prompts };
}
const signal = () => new AbortController().signal;

describe("runtime input prompts", () => {
  test("embedding single text uses the expected picker and text prompt", async () => {
    const { ctx, prompts } = host(["Single text", "hello"]);
    expect(await promptRuntimeInput(ctx, signal(), "embed", "fixture/embed", {}, undefined)).toEqual({ action: "embed", model: "fixture/embed", input: "hello" });
    expect(prompts).toEqual([{ title: "Embedding input", choices: ["Single text", "Text list"] }, { title: "Embedding text" }]);
  });
  test("text list must be a bounded JSON string array", async () => {
    const good = host(["Text list", '["one","two"]']);
    expect(await promptRuntimeInput(good.ctx, signal(), "embed", "m", {}, undefined)).toEqual({ action: "embed", model: "m", input: ["one", "two"] });
    const bad = host(["Text list", '["one",""]']);
    await expect(promptRuntimeInput(bad.ctx, signal(), "embed", "m", {}, undefined)).rejects.toMatchObject({ code: "invalid-json" });
  });
  test("cancellation and empty text stop before another prompt", async () => {
    for (const value of [undefined, "  "]) {
      const { ctx, prompts } = host(["Single text", value]);
      await expect(promptRuntimeInput(ctx, signal(), "embed", "m", {}, undefined)).rejects.toMatchObject({ code: "aborted" });
      expect(prompts.length).toBe(2);
    }
  });
  test("advertised sizes only and default omits size", async () => {
    const row = { supported_sizes: ["1024x1024", "bad\nsize", "echoed-fixture-bearer"] };
    const { ctx, prompts } = host(["draw", "1. 1024x1024"]);
    expect(await promptRuntimeInput(ctx, signal(), "image", "m", row, undefined, "fixture-bearer")).toEqual({ action: "image", model: "m", prompt: "draw", size: "1024x1024" });
    expect(prompts[1]?.choices).toEqual(["Default", "1. 1024x1024"]);
    const fallback = host(["draw", "Default"]);
    expect(await promptRuntimeInput(fallback.ctx, signal(), "image", "m", row, undefined, "fixture-bearer")).toEqual({ action: "image", model: "m", prompt: "draw" });
  });
  test("decisions require explicit format and distinct choice labels", async () => {
    const wrongFormat = host([]);
    await expect(promptRuntimeInput(wrongFormat.ctx, signal(), "decide", "m", {}, undefined)).rejects.toMatchObject({ code: "invalid-json" });
    const duplicate = host(["state", "instructions", "Choice", '["a","a"]']);
    await expect(promptRuntimeInput(duplicate.ctx, signal(), "decide", "m", { api_format: "systemone" }, undefined)).rejects.toMatchObject({ code: "invalid-json" });
  });
  test("public URLs reject local destinations", async () => {
    const { ctx } = host(["https://127.0.0.1/private"]);
    await expect(promptRuntimeInput(ctx, signal(), "fetch", "", {}, undefined)).rejects.toMatchObject({ code: "invalid-json" });
  });
  test("aborting while a prompt is open prevents subsequent input", async () => {
    const controller = new AbortController();
    const ctx = { ui: { select: async () => { controller.abort(); return "Single text"; } } } as unknown as ExtensionContext;
    await expect(promptRuntimeInput(ctx, controller.signal, "embed", "m", {}, undefined)).rejects.toMatchObject({ code: "aborted" });
  });
});
