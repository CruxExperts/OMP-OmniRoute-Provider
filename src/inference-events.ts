import { isDeepStrictEqual } from "node:util";
import { validateToolArguments, type AssistantMessage, type AssistantMessageEvent, type AssistantMessageEventStream, type Context } from "@oh-my-pi/pi-ai";
import type { EndpointApi } from "./catalog.ts";

type Progress = Extract<AssistantMessageEvent, { partial: AssistantMessage }>;
type Done = Extract<AssistantMessageEvent, { type: "done" }>;

/** Never publish the native accumulator: it can contain still-unvalidated tool arguments. */
export function visibleTurn(outer: AssistantMessageEventStream, model: string, api: EndpointApi, context: Context) {
  const partial: AssistantMessage = {
    role: "assistant", provider: "omniroute", api, model, timestamp: Date.now(), stopReason: "stop", content: [],
    usage: { input: 0, output: 0, totalTokens: 0, cacheRead: 0, cacheWrite: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
  };
  const indices = new Map<number, number>();
  const ended = new Set<number>();
  const pending = new Set<number>();
  let started = false;
  function start() {
    if (!started) outer.push({ type: "start", partial });
    started = true;
  }
  function progress(event: Progress) {
    partial.usage = event.partial.usage;
    if (event.type === "start") return;
    const index = event.contentIndex;
    if (event.type === "toolcall_start" || event.type === "toolcall_delta" || event.type === "toolcall_end") {
      pending.add(index);
      return;
    }
    // The native terminal already holds the interleaved suffix. Don't duplicate it here.
    if (pending.size && !indices.has(index)) return;
    if (ended.has(index)) return;
    start();
    let contentIndex = indices.get(index);
    if (contentIndex === undefined) {
      contentIndex = partial.content.length;
      indices.set(index, contentIndex);
      if (event.type === "image_end") {
        partial.content.push(event.content);
        outer.push({ ...event, contentIndex, partial });
        ended.add(index);
        return;
      }
      if (event.type.startsWith("text_")) {
        partial.content.push({ type: "text", text: "" });
        outer.push({ type: "text_start", contentIndex, partial });
      } else {
        partial.content.push({ type: "thinking", thinking: "" });
        outer.push({ type: "thinking_start", contentIndex, partial });
      }
    }
    const block = partial.content[contentIndex]!;
    if (event.type === "text_delta" && block.type === "text") block.text += event.delta;
    else if (event.type === "thinking_delta" && block.type === "thinking") block.thinking += event.delta;
    else if (event.type === "text_end" || event.type === "thinking_end") {
      const prior = block.type === "text" ? block.text : block.type === "thinking" ? block.thinking : "";
      if (event.content.length > prior.length && event.content.startsWith(prior)) {
        progress({ type: event.type === "text_end" ? "text_delta" : "thinking_delta", delta: event.content.slice(prior.length), contentIndex: index, partial });
      }
      ended.add(index);
    } else return;
    outer.push({ ...event, contentIndex, partial });
  }
  function complete(event: Done): boolean {
    const { message } = event;
    const ids = new Set<string>();
    const argumentsById = new Map<string, string>();
    for (const i of pending) if (message.content[i]?.type !== "toolCall") return false;
    for (const call of message.content) {
      if (call.type !== "toolCall") continue;
      if (event.reason !== "toolUse" || message.stopReason !== "toolUse" || !call.id?.trim() || ids.has(call.id) || !call.name?.trim() ||
          !call.arguments || typeof call.arguments !== "object" || Array.isArray(call.arguments) || "__parseError" in call.arguments) return false;
      ids.add(call.id);
      const matches = context.tools?.filter(tool => tool.name === call.name || tool.customWireName === call.name);
      if (matches?.length !== 1) return false;
      const tool = matches[0]!;
      const custom = call.customWireName !== undefined;
      const native = call.providerMetadata !== undefined;
      if (custom && (!tool.customFormat || call.customWireName !== (tool.customWireName ?? tool.name))) return false;
      if (native && (!tool.native || call.providerMetadata?.type !== tool.native.type)) return false;
      if (!custom && !native && !isDeepStrictEqual(validateToolArguments(tool, call), call.arguments)) return false;
      argumentsById.set(call.id, JSON.stringify(call.arguments));
    }
    if (event.reason === "toolUse" && !ids.size) return false;
    partial.usage = message.usage;
    pending.clear();
    start();
    // Keep successful calls out of the object referenced by earlier text events too.
    let suffix: AssistantMessage | undefined;
    for (const [contentIndex, block] of message.content.entries()) {
      if (ended.has(contentIndex)) continue;
      if (block.type === "toolCall") {
        suffix ??= { ...partial, content: [...partial.content] };
        suffix.content.push(block);
        outer.push({ type: "toolcall_start", contentIndex, partial: suffix });
        outer.push({ type: "toolcall_delta", contentIndex, delta: argumentsById.get(block.id)!, partial: suffix });
        outer.push({ type: "toolcall_end", contentIndex, toolCall: block, partial: suffix });
      } else if (suffix) {
        suffix.content.push(block);
        if (block.type === "image") outer.push({ type: "image_end", contentIndex, content: block, partial: suffix });
        else if (block.type === "text" || block.type === "thinking") {
          const text = block.type === "text" ? block.text : block.thinking;
          outer.push({ type: block.type === "text" ? "text_start" : "thinking_start", contentIndex, partial: suffix });
          outer.push({ type: block.type === "text" ? "text_delta" : "thinking_delta", contentIndex, delta: text, partial: suffix });
          outer.push({ type: block.type === "text" ? "text_end" : "thinking_end", contentIndex, content: text, partial: suffix });
        }
      } else if (block.type === "text") progress({ type: "text_end", contentIndex, content: block.text, partial });
      else if (block.type === "thinking") progress({ type: "thinking_end", contentIndex, content: block.thinking, partial });
      else if (block.type === "image") progress({ type: "image_end", contentIndex, content: block, partial });
    }
    outer.push(event);
    return true;
  }
  return { partial, progress, complete, observed: () => started || pending.size > 0 };
}
