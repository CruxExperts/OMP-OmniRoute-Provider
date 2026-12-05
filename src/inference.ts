import { createAssistantMessageEventStream, streamSimple, type Api, type AssistantMessageEventStream, type AssistantMessageEvent, type Context, type Model, type SimpleStreamOptions } from "@oh-my-pi/pi-ai";
import { buildModel } from "@oh-my-pi/pi-catalog/build";
import type { EndpointApi } from "./catalog.ts";

export const OMNIROUTE_GUARDED_API = "omniroute-native-guard" as Api;

/** Closed candidate routes. A fixed placeholder keeps credentials out of URLs. */
export const VSCODE_INFERENCE_ALIASES = Object.freeze({
  'POST /api/v1/vscode/{token}/chat/completions': ['openai-completions', 'vscode/fixed-placeholder/chat/completions'],
  'POST /api/v1/vscode/{token}/v1/chat/completions': ['openai-completions', 'vscode/fixed-placeholder/v1/chat/completions'],
  'POST /api/v1/vscode/{token}/responses': ['openai-responses', 'vscode/fixed-placeholder/responses'],
  'POST /api/v1/vscode/raw/{token}/chat/completions': ['openai-completions', 'vscode/raw/fixed-placeholder/chat/completions'],
  'POST /api/v1/vscode/raw/{token}/v1/chat/completions': ['openai-completions', 'vscode/raw/fixed-placeholder/v1/chat/completions'],
  'POST /api/v1/vscode/raw/{token}/responses': ['openai-responses', 'vscode/raw/fixed-placeholder/responses'],
} as const);
for (const route of Object.values(VSCODE_INFERENCE_ALIASES)) Object.freeze(route);
export type VscodeInferenceAlias = keyof typeof VSCODE_INFERENCE_ALIASES;

const VSCODE_ALIAS_SETTINGS: Readonly<Record<string, VscodeInferenceAlias>> = Object.freeze({
  'normal-chat': 'POST /api/v1/vscode/{token}/chat/completions',
  'normal-v1-chat': 'POST /api/v1/vscode/{token}/v1/chat/completions',
  'normal-responses': 'POST /api/v1/vscode/{token}/responses',
  'raw-chat': 'POST /api/v1/vscode/raw/{token}/chat/completions',
  'raw-v1-chat': 'POST /api/v1/vscode/raw/{token}/v1/chat/completions',
  'raw-responses': 'POST /api/v1/vscode/raw/{token}/responses',
});
export function parseVscodeInferenceAliasSetting(settings: Record<string, unknown>): VscodeInferenceAlias | "invalid" | undefined {
  const value = settings.vscodeInferenceAlias;
  if (value === undefined || value === "canonical") return undefined;
  return typeof value === "string" && Object.hasOwn(VSCODE_ALIAS_SETTINGS, value) ? VSCODE_ALIAS_SETTINGS[value] : "invalid";
}

export interface InferenceBinding {
  readonly endpoint: string;
  readonly credential: string;
  readonly generation: number;
}

export interface BoundInferenceOptions {
  expectedApi?: Api;
  /** Optional held VS Code endpoint; never a caller-supplied URL. */
  vscodeAlias?(): VscodeInferenceAlias | "invalid" | undefined;
  /** Keep the default buffered recovery unless the operator selects live delivery. */
  liveDelivery?(): boolean;
  expectedEndpoint: string;
  expectedGeneration: number;
  currentBinding(): InferenceBinding | undefined;
  currentModelApi(id: string): EndpointApi | undefined;
  currentSignal(): AbortSignal | undefined;
  stopped(): boolean;
  reconnectSettings?(): ReconnectSettings;
}

export function parseLiveInferenceSetting(settings: Record<string, unknown>): boolean {
  return settings.liveInference === true;
}

export interface ReconnectSettings {
  maxAttempts: number;
  delayMs: number;
}

export function parseReconnectSettings(settings: Record<string, unknown>): ReconnectSettings {
  const integer = (value: unknown, max: number, fallback: number): number =>
    typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max ? value : fallback;
  return { maxAttempts: integer(settings.reconnectMaxAttempts, 20, 5), delayMs: integer(settings.reconnectDelayMs, 300000, 30000) };
}

function retryableFailure(status: number | undefined, message: string | undefined, transportMessage?: string): boolean {
  if (status !== undefined) return status === 408 || status === 500 || status === 502 || status === 503 || status === 504;
  if (transportMessage && /\bEPROTO\b|\bTLS handshake failed\b/i.test(transportMessage)) return true;
  return /(?:ECONNREFUSED|ConnectionRefused|ECONNRESET|ETIMEDOUT|UND_ERR_(?:SOCKET|CONNECT_TIMEOUT|HEADERS_TIMEOUT|BODY_TIMEOUT)|EPIPE|ENOTFOUND|EAI_AGAIN|socket (?:closed|hang up)|connection (?:refused|reset|closed|failed)|fetch failed|network[_ ]error|unexpected (?:eof|end)|stream (?:closed before|ended without)|terminated)/i.test(transportMessage || message || "");
}

function reconnectWait(ms: number, signal: AbortSignal): Promise<void> {
  const { promise, resolve, reject } = Promise.withResolvers<void>();
  if (signal.aborted) { reject(signal.reason); return promise; }
  const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
  const abort = () => { clearTimeout(timer); reject(signal.reason); };
  signal.addEventListener("abort", abort, { once: true });
  return promise;
}

function endpointApiRoot(endpoint: string): URL {
  const url = new URL(endpoint);
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    hasUrlUserInfo(endpoint) ||
    url.username ||
    url.password ||
    endpoint.includes("?") ||
    endpoint.includes("#") ||
    url.search ||
    url.hash
  ) throw inferenceError("inference endpoint contains forbidden URL components", "inference-target-mismatch");
  const path = url.pathname.replace(/\/+$/, "").replace(/\/v1$/, "");
  url.pathname = `${path}/v1/`;
  return url;
}

function inferenceError(message: string, code: string): Error {
  return Object.assign(new Error(message), { code });
}

function hasUrlUserInfo(value: string): boolean {
  const schemeEnd = value.indexOf("://");
  if (schemeEnd < 0) return false;
  const authority = value.slice(schemeEnd + 3).split(/[/?#]/, 1)[0] ?? "";
  return authority.includes("@");
}

function composeAbortSignals(...signals: Array<AbortSignal | undefined>): { signal: AbortSignal; abort(): void; cleanup(): void } {
  const controller = new AbortController();
  const active = signals.filter((signal): signal is AbortSignal => signal !== undefined);
  let cleaned = false;
  function abort(event: Event): void {
    if (!controller.signal.aborted) controller.abort((event.target as AbortSignal).reason);
  }
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    for (const signal of active) signal.removeEventListener("abort", abort);
    controller.signal.removeEventListener("abort", cleanup);
  };
  controller.signal.addEventListener("abort", cleanup, { once: true });
  for (const signal of active) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", abort, { once: true });
  }


  return { signal: controller.signal, abort: () => controller.abort(), cleanup };
}

interface NativeModelCacheEntry {
  api: EndpointApi;
  baseUrl: string;
  generation: number;
  compatConfig: Model<Api>["compatConfig"];
  model: Model<Api>;
}

const nativeModelCache = new WeakMap<Model<Api>, NativeModelCacheEntry>();

function materializeNativeModel(model: Model<Api>, api: EndpointApi, baseUrl: string, generation: number): Model<Api> {
  const cached = nativeModelCache.get(model);
  if (
    cached?.api === api &&
    cached.baseUrl === baseUrl &&
    cached.generation === generation &&
    cached.compatConfig === model.compatConfig
  ) return cached.model;
  const nativeModel = buildModel<Api>({
    ...model,
    api,
    baseUrl,
    compat: model.compatConfig,
  });
  nativeModelCache.set(model, { api, baseUrl, generation, compatConfig: model.compatConfig, model: nativeModel });
  return nativeModel;
}

const THINKING_PROBE_PROMPT = "What is 17 times 23? Answer with only the number.\n";
const MAX_THINKING_PROBES = 40;

/** The pinned host probes with its private payload callback, before the real callback. */
function isThinkingProbe(init: RequestInit | undefined, modelId: string, api: EndpointApi): boolean {
  if (typeof init?.body !== "string" || init.body.length > 8192) return false;
  try {
    const body: unknown = JSON.parse(init.body);
    if (!body || typeof body !== "object" || Array.isArray(body)) return false;
    const value = body as Record<string, unknown>;
    if (value.model !== modelId || value.stream !== true) return false;
    if (api === "openai-responses") {
      const allowed = new Set(["model", "input", "stream", "store", "max_output_tokens", "include", "reasoning"]);
      if (!Object.keys(value).every(key => allowed.has(key)) || (value.store !== undefined && value.store !== false)
        || value.max_output_tokens !== 1024 || !Array.isArray(value.input) || value.input.length !== 1) return false;
      const message = value.input[0];
      if (!message || typeof message !== "object" || Array.isArray(message) || Object.keys(message).sort().join(",") !== "content,role"
        || message.role !== "user" || !Array.isArray(message.content) || message.content.length !== 1) return false;
      const text = message.content[0];
      if (!text || typeof text !== "object" || Array.isArray(text) || Object.keys(text).sort().join(",") !== "text,type"
        || text.type !== "input_text" || text.text !== THINKING_PROBE_PROMPT) return false;
      if (value.include !== undefined && (!Array.isArray(value.include) || value.include.length !== 1 || value.include[0] !== "reasoning.encrypted_content")) return false;
      if (value.reasoning !== undefined) {
        if (!value.reasoning || typeof value.reasoning !== "object" || Array.isArray(value.reasoning)) return false;
        const reasoning = value.reasoning as Record<string, unknown>;
        if (Object.keys(reasoning).some(key => key !== "effort" && key !== "summary")
          || typeof reasoning.effort !== "string" || !["minimal", "low", "medium", "high", "xhigh", "max"].includes(reasoning.effort)
          || (reasoning.summary !== undefined && reasoning.summary !== "auto")) return false;
      }
      return true;
    }
    if (!Array.isArray(value.messages) || value.messages.length !== 1) return false;
    const message: unknown = value.messages[0];
    if (!message || typeof message !== "object" || Array.isArray(message)) return false;
    const row = message as Record<string, unknown>;
    if (Object.keys(row).sort().join(",") !== "content,role" || row.role !== "user" || row.content !== THINKING_PROBE_PROMPT) return false;
    const tokenFields = [value.max_tokens, value.max_completion_tokens].filter(item => item !== undefined);
    if (tokenFields.length !== 1 || (tokenFields[0] !== 1024 && tokenFields[0] !== 128)) return false;
    const allowed = new Set(["model", "messages", "stream", "stream_options", "store", "max_tokens", "max_completion_tokens", "reasoning_effort", "reasoning", "thinking", "enable_thinking", "chat_template_kwargs"]);
    if (!Object.keys(value).every(key => allowed.has(key)) || (value.store !== undefined && value.store !== false)) return false;
    const effort = (item: unknown): boolean => typeof item === "string" && ["none", "minimal", "low", "medium", "high", "xhigh", "max"].includes(item);
    const fields = (item: unknown, keys: readonly string[]): Record<string, unknown> | undefined => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return undefined;
      const object = item as Record<string, unknown>;
      return Object.keys(object).every(key => keys.includes(key)) ? object : undefined;
    };
    if (value.reasoning_effort !== undefined && !effort(value.reasoning_effort)) return false;
    if (value.enable_thinking !== undefined && typeof value.enable_thinking !== "boolean") return false;
    if (value.stream_options !== undefined) {
      const options = fields(value.stream_options, ["include_usage"]);
      if (!options || typeof options.include_usage !== "boolean") return false;
    }
    if (value.reasoning !== undefined) {
      const reasoning = fields(value.reasoning, ["effort", "enabled"]);
      if (!reasoning || (reasoning.effort !== undefined && !effort(reasoning.effort)) || (reasoning.enabled !== undefined && typeof reasoning.enabled !== "boolean")) return false;
    }
    if (value.thinking !== undefined) {
      const thinking = fields(value.thinking, ["type"]);
      if (!thinking || (thinking.type !== "enabled" && thinking.type !== "disabled")) return false;
    }
    if (value.chat_template_kwargs !== undefined) {
      const options = fields(value.chat_template_kwargs, ["enable_thinking", "thinking", "reasoning_effort"]);
      if (!options || (options.enable_thinking !== undefined && typeof options.enable_thinking !== "boolean") || (options.thinking !== undefined && typeof options.thinking !== "boolean") || (options.reasoning_effort !== undefined && !effort(options.reasoning_effort))) return false;
    }
    return true;
  } catch { return false; }
}

export function createSingleDispatchFetch(
  endpoint: string,
  api: EndpointApi,
  baseFetch: typeof fetch = globalThis.fetch,
  canDispatch?: () => boolean,
  boundCredential?: string,
  probe?: { realStarted(): boolean; modelId: string; budget?: { count: number } },
  vscodeAlias?: VscodeInferenceAlias,
): typeof fetch {
  const root = endpointApiRoot(endpoint);
  const targetPath = `${root.pathname}${api === "openai-responses" ? "responses" : "chat/completions"}`;
  const alias = vscodeAlias && Object.hasOwn(VSCODE_INFERENCE_ALIASES, vscodeAlias) ? VSCODE_INFERENCE_ALIASES[vscodeAlias] : undefined;
  if (vscodeAlias !== undefined && (!alias || alias[0] !== api || !boundCredential)) {
    throw inferenceError("inference alias is unavailable", "inference-target-mismatch");
  }
  let attempts = 0;
  const probeBudget = probe?.budget ?? { count: 0 };
  const guarded: typeof fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const isProbe = probe !== undefined && !probe.realStarted();
    if (isProbe) {
      if (!isThinkingProbe(init, probe.modelId, api)) throw inferenceError("unrecognized inference probe", "inference-probe-rejected");
      if (++probeBudget.count > MAX_THINKING_PROBES) throw inferenceError("inference probe limit exceeded", "inference-probe-limit");
    } else if (++attempts > 1) throw inferenceError("inference replay suppressed", "inference-replay-suppressed");
    const rawUrl = input instanceof Request ? input.url : String(input);
    if (hasUrlUserInfo(rawUrl)) throw inferenceError("inference target contains URL credentials", "inference-target-mismatch");
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      throw inferenceError("inference target changed", "inference-target-mismatch");
    }
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (
      method !== "POST" ||
      url.origin !== root.origin ||
      url.username ||
      url.password ||
      rawUrl.includes("?") ||
      rawUrl.includes("#") ||
      url.search ||
      url.hash ||
      url.pathname !== targetPath
    ) throw inferenceError("inference target changed", "inference-target-mismatch");
    if (init?.signal?.aborted || (input instanceof Request && input.signal.aborted)) {
      throw inferenceError("inference aborted", "aborted");
    }
    if (canDispatch && !canDispatch()) throw inferenceError("OmniRoute inference binding is no longer active", "inference-binding-invalid");

    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
    if (boundCredential !== undefined) headers.set("authorization", `Bearer ${boundCredential}`);
    let destination = input;
    if (alias) {
      headers.set("x-api-key", boundCredential!);
      const target = new URL(url);
      target.pathname = `${root.pathname.slice(0, -3)}api/v1/${alias[1]}`;
      destination = input instanceof Request ? new Request(target, input) : target;
    }
    const response = await baseFetch(destination, { ...init, headers, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      try { await response.body?.cancel(); } catch { /* best effort */ }
      throw inferenceError("inference redirect rejected", "inference-redirect");
    }
    return response;
  }, { preconnect: baseFetch.preconnect });
  return guarded;
}

export function createBoundInferenceStream(options: BoundInferenceOptions) {
  return (model: Model<Api>, context: Context, streamOptions?: SimpleStreamOptions): AssistantMessageEventStream => {
    if (model.api !== (options.expectedApi ?? OMNIROUTE_GUARDED_API)) {
      throw inferenceError("model does not use the guarded OmniRoute API", "inference-model-invalid");
    }
    const binding = options.currentBinding();
    const generationSignal = options.currentSignal();
    if (
      options.stopped() ||
      !binding ||
      binding.endpoint !== options.expectedEndpoint ||
      binding.generation !== options.expectedGeneration ||
      !generationSignal ||
      generationSignal.aborted
    ) throw inferenceError("OmniRoute inference binding is no longer active", "inference-binding-invalid");
    if (streamOptions?.signal?.aborted) throw inferenceError("inference aborted", "aborted");

    const selectedAlias = options.vscodeAlias?.();
    if (selectedAlias === "invalid") throw inferenceError("inference alias is unavailable", "inference-target-mismatch");
    const nativeApi = options.currentModelApi(model.id);
    if (!nativeApi) throw inferenceError("model is not in the validated live catalog", "inference-model-invalid");
    const isCurrent = () => {
      const current = options.currentBinding();
      return !options.stopped() && !generationSignal.aborted && options.currentSignal() === generationSignal && options.vscodeAlias?.() === selectedAlias && current !== undefined && current.endpoint === binding.endpoint && current.generation === binding.generation && current.credential === binding.credential && options.currentModelApi(model.id) === nativeApi;
    };
    const settings = options.reconnectSettings?.() ?? { maxAttempts: 5, delayMs: 30000 };
    const liveDelivery = selectedAlias !== undefined || options.liveDelivery?.() === true;
    const outer = createAssistantMessageEventStream();
    const consumerAbort = new AbortController();
    const composed = composeAbortSignals(streamOptions?.signal, generationSignal, consumerAbort.signal);
    // Bound only outstanding snapshots. A promptly draining consumer does not
    // accumulate a lifetime limit as its response grows.
    let pendingEvents = 0, pendingBytes = 0;
    const sizes = new WeakMap<object, number>();
    if (liveDelivery) {
      const original = outer[Symbol.asyncIterator].bind(outer);
      outer[Symbol.asyncIterator] = () => {
        const iterator = original();
        return {
          async next() {
            const result = await iterator.next();
            if (!result.done) {
              const size = sizes.get(result.value);
              if (size !== undefined) { sizes.delete(result.value); pendingEvents--; pendingBytes -= size; }
            }
            return result;
          },
          async return() {
            consumerAbort.abort();
            return iterator.return ? iterator.return() : { done: true as const, value: undefined };
          },
        };
      };
    }
    const publishLive = (event: AssistantMessageEvent): void => {
      const snapshot = structuredClone(event);
      const size = new TextEncoder().encode(JSON.stringify(snapshot)).byteLength;
      if (pendingEvents >= 1024 || pendingBytes + size > 64 * 1024 * 1024) throw inferenceError("live inference consumer is too slow", "inference-stream-limit");
      sizes.set(snapshot, size); pendingEvents++; pendingBytes += size;
      outer.push(snapshot);
    };
    const probeBudget = { count: 0 };
    void (async () => {
      try {
        for (let attempt = 1; attempt <= settings.maxAttempts; attempt++) {
          if (!isCurrent() || composed.signal.aborted) throw inferenceError("OmniRoute inference binding is no longer active", "inference-binding-invalid");
          const attemptSignal = composeAbortSignals(composed.signal);
          let status: number | undefined;
          let realStarted = false;
          let transportMessage: string | undefined;
          const baseFetch = streamOptions?.fetch ?? globalThis.fetch;
          const observedFetch: typeof fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
            const realRequest = realStarted;
            try {
              const response = await baseFetch(input, init);
              if (realRequest && !response.ok) status = response.status;
              return response;
            } catch (error) {
              const details: string[] = [];
              for (let cause: unknown = error, depth = 0; cause && typeof cause === "object" && depth < 4; depth++) {
                if ("message" in cause && typeof cause.message === "string") details.push(cause.message);
                if ("code" in cause && typeof cause.code === "string") details.push(cause.code);
                cause = "cause" in cause ? cause.cause : undefined;
              }
              if (realRequest) transportMessage = details.join(" ");
              throw error;
            }
          }, { preconnect: baseFetch.preconnect });
          const nativeModel = materializeNativeModel(model, nativeApi, endpointApiRoot(binding.endpoint).toString().replace(/\/$/, ""), binding.generation);
          let terminal: Extract<AssistantMessageEvent, { type: "done" | "error" }> | undefined;
          let livePublished = false, liveBatch = 0;
          let pendingStart: AssistantMessageEvent | undefined;
          try {
            const inner = streamSimple(nativeModel, context, {
              ...streamOptions, signal: attemptSignal.signal, apiKey: binding.credential,
              onPayload: async (...args) => {
                const replacement = await streamOptions?.onPayload?.(...args);
                realStarted = true;
                return replacement;
              },
              fetch: createSingleDispatchFetch(binding.endpoint, nativeApi, observedFetch, isCurrent, binding.credential, { realStarted: () => realStarted, modelId: nativeModel.requestModelId ?? nativeModel.id, budget: probeBudget }, selectedAlias),
              statefulResponses: false, preferWebsockets: false, maxHttpAttempts: 1, acceptEmptyResponse: true,
            });
            for await (const event of inner) {
              if (event.type === "done" || event.type === "error") { terminal = event; break; }
              if (liveDelivery) {
                if (!isCurrent() || composed.signal.aborted) throw inferenceError("OmniRoute inference binding is no longer active", "inference-binding-invalid");
                // The host can emit its start event before a failing HTTP response.
                // Hold that marker so an otherwise invisible attempt may retry.
                if (event.type === "start") { pendingStart = structuredClone(event); continue; }
                if (pendingStart) { publishLive(pendingStart); pendingStart = undefined; livePublished = true; }
                // The native parser mutates its accumulator after yielding. A snapshot
                // prevents later data or a rotated binding from changing published events.
                publishLive(event); livePublished = true;
                // Give an active consumer a turn before applying the backlog limit.
                if (++liveBatch % 64 === 0) await new Promise(resolve => setTimeout(resolve, 0));
              }
            }
            if (!terminal) throw inferenceError("inference stream ended without a result", "inference-stream-ended");
          } catch (error) {
            attemptSignal.cleanup();
            const message = error instanceof Error ? error.message : "";
            if (!livePublished && !composed.signal.aborted && isCurrent() && retryableFailure(status, message, transportMessage)) {
              if (attempt < settings.maxAttempts) {
                await reconnectWait(settings.delayMs, composed.signal);
                continue;
              }
              throw inferenceError(`OmniRoute inference reconnect attempts exhausted (${settings.maxAttempts})`, "inference-attempts-exhausted");
            }
            throw error;
          } finally { if (!terminal) attemptSignal.abort(); attemptSignal.cleanup(); }
          if (terminal.type === "done") {
            if (!isCurrent() || composed.signal.aborted) throw inferenceError("OmniRoute inference binding is no longer active", "inference-binding-invalid");
            if (liveDelivery && livePublished) { publishLive(terminal); return; }
            // The host's replay-safe stream wrapper commits only on content events;
            // a terminal-only successful tool call can be mistaken for an empty response.
            // Reconstruct one lifecycle from the final accumulator, never failed attempts.
            const partial = terminal.message;
            outer.push({ type: "start", partial });
            for (let contentIndex = 0; contentIndex < partial.content.length; contentIndex++) {
              const block = partial.content[contentIndex]!;
              if (block.type === "text" || block.type === "thinking") {
                if (block.type === "text") {
                  outer.push({ type: "text_start", contentIndex, partial });
                  outer.push({ type: "text_delta", contentIndex, delta: block.text, partial });
                  outer.push({ type: "text_end", contentIndex, content: block.text, partial });
                } else {
                  outer.push({ type: "thinking_start", contentIndex, partial });
                  outer.push({ type: "thinking_delta", contentIndex, delta: block.thinking, partial });
                  outer.push({ type: "thinking_end", contentIndex, content: block.thinking, partial });
                }
              } else if (block.type === "toolCall") {
                outer.push({ type: "toolcall_start", contentIndex, partial });
                outer.push({ type: "toolcall_delta", contentIndex, delta: JSON.stringify(block.arguments), partial });
                outer.push({ type: "toolcall_end", contentIndex, toolCall: block, partial });
              } else if (block.type === "image") {
                outer.push({ type: "image_end", contentIndex, content: block, partial });
              }
            }
            outer.push(terminal);
            return;
          }
          const recoverable = !livePublished && !composed.signal.aborted && isCurrent() && retryableFailure(status ?? terminal.error.errorStatus, terminal.error.errorMessage, transportMessage);
          if (recoverable && attempt < settings.maxAttempts) {
            try { await reconnectWait(settings.delayMs, composed.signal); } catch { /* handled below */ }
            if (!composed.signal.aborted && isCurrent()) continue;
          }
          const error = { ...terminal.error, content: [] };
          if (composed.signal.aborted) { error.stopReason = "aborted"; error.errorMessage = "OmniRoute inference cancelled"; delete error.errorId; delete error.errorStatus; }
          else if (!isCurrent()) { error.errorMessage = "OmniRoute inference binding is no longer active"; delete error.errorId; delete error.errorStatus; }
          else if (recoverable) { error.errorMessage = `OmniRoute inference reconnect attempts exhausted (${settings.maxAttempts}); last failure category: ${status ? "gateway" : "transport"}`; delete error.errorId; delete error.errorStatus; }
          if (liveDelivery && !composed.signal.aborted && isCurrent() && !recoverable) { error.errorMessage = "OmniRoute inference failed"; delete error.errorId; delete error.errorClassificationMessage; }
          if (composed.signal.aborted || !isCurrent() || recoverable) delete error.errorClassificationMessage;
          outer.push({ type: "error", reason: error.stopReason === "aborted" ? "aborted" : "error", error });
          return;
        }
      } catch (error) {
        if (liveDelivery) outer.fail(inferenceError(composed.signal.aborted ? "OmniRoute inference cancelled" : "OmniRoute inference failed", composed.signal.aborted ? "aborted" : "inference-failed"));
        else outer.fail(error);
      }
      finally { composed.cleanup(); }
    })();
    return outer;
  };
}
