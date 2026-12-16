import { visibleTurn } from "./inference-events.ts";
import { createAssistantMessageEventStream, streamSimple, type Api, type AssistantMessageEventStream, type Context, type Model, type SimpleStreamOptions } from "@oh-my-pi/pi-ai";
import { buildModel } from "@oh-my-pi/pi-catalog/build";
import { canonical, type EndpointApi, type ProjectedModel, type RuntimeCapabilities } from "./catalog.ts";

export const OMNIROUTE_GUARDED_API = "omniroute-native-guard" as Api;

export interface InferenceBinding {
  readonly endpoint: string;
  readonly credential: string;
  readonly generation: number;
}

export interface BoundInferenceOptions {
  expectedApi?: Api;
  expectedEndpoint: string;
  expectedGeneration: number;
  currentBinding(): InferenceBinding | undefined;
  currentCapabilities(id: string): RuntimeCapabilities | undefined;
  watchCatalog(listener: () => void): () => void;
  currentSignal(): AbortSignal | undefined;
  stopped(): boolean;
  reconnectSettings?(): ReconnectSettings;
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

const refusedCodes = new Set(["ECONNREFUSED", "ConnectionRefused", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);
function preAcceptanceFailure(error: unknown): boolean {
  for (let depth = 0; depth < 4 && record(error); depth++, error = error.cause) {
    if (typeof error.code === "string") return refusedCodes.has(error.code);
  }
  return false;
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

function composeAbortSignals(...signals: Array<AbortSignal | undefined>): { signal: AbortSignal; cleanup(): void } {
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


  return { signal: controller.signal, cleanup };
}

const nativeModelCache = new WeakMap<ProjectedModel, { api: Api; baseUrl: string; generation: number; model: Model<Api> }>();

export function projectedModel(row: ProjectedModel, api: Api, baseUrl: string, generation: number): Model<Api> {
  const cached = nativeModelCache.get(row);
  if (cached?.api === api && cached.baseUrl === baseUrl && cached.generation === generation) return cached.model;
  const model = buildModel<Api>({ id: row.id, name: row.name, ...(row.thinking ? { thinking: row.thinking } : {}), provider: "omniroute", api, baseUrl, reasoning: !!row.reasoning,
    input: row.input!, contextWindow: row.contextWindow!, maxTokens: row.maxTokens!, cost: row.cost! });
  // Policy expansion supplies identity and wire compatibility, not dispatch authority.
  Object.assign(model, row, { api, thinking: row.thinking, supportsTools: row.supportsTools });
  if (api === row.api) nativeModelCache.set(row, { api, baseUrl, generation, model });
  return model;
}

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function mismatch(): never {
  throw inferenceError("OmniRoute request conflicts with live model capabilities", "inference-capability-mismatch");
}
function wireOptions(info: RuntimeCapabilities, context: Context, options: SimpleStreamOptions = {}) {
  const row = info.chat!;
  const next = { ...options };
  const noTools = info.flags.tool_calling === false;
  if (noTools) {
    if (next.toolChoice && next.toolChoice !== "auto" && next.toolChoice !== "none") mismatch();
    delete next.toolChoice;
    context = { ...context };
    delete context.tools;
  }
  const images = row.input?.includes("image");
  if (!images && context.messages.some(m => m.role !== "assistant" && Array.isArray(m.content) && m.content.some(b => b.type === "image"))) mismatch();
  if (!row.reasoning) delete next.reasoning;
  else if (next.reasoning && row.thinking && !row.thinking.efforts.includes(next.reasoning)) mismatch();
  if (info.flags.temperature === false) delete next.temperature;
  const max = row.maxTokens!;
  next.maxTokens = Number.isSafeInteger(next.maxTokens) && next.maxTokens! > 0 ? Math.min(next.maxTokens!, max) : max;
  if (options.waitForTerminalDrain === true) next.maxInFlightRequests = {};
  let rejected = false;
  next.onPayload = async (original, model, signal) => {
    const replacement = await options.onPayload?.(original, model, signal);
    const payload = replacement === undefined ? original : replacement;
    rejected = true;
    if (!record(payload) || payload.model !== row.id) mismatch();
    if (noTools) {
      if ((payload.tools !== undefined && (!Array.isArray(payload.tools) || payload.tools.length)) || payload.functions ||
          payload.function_call || (payload.tool_choice && payload.tool_choice !== "none" && payload.tool_choice !== "auto")) mismatch();
      delete payload.tools; delete payload.tool_choice; delete payload.parallel_tool_calls;
    }
    if (info.flags.structured_output === false) {
      for (const format of [payload.response_format, record(payload.text) ? payload.text.format : undefined]) {
        if (format !== undefined && (!record(format) || format.type !== "text")) mismatch();
      }
    }
    if (!images) for (const items of [payload.messages, payload.input]) {
      if (Array.isArray(items) && items.some(m => record(m) && (m.type === "input_image" || Array.isArray(m.content) &&
        m.content.some(b => record(b) && (b.type === "input_image" || b.type === "image_url"))))) mismatch();
    }
    if (info.flags.temperature === false) delete payload.temperature;
    if (!row.reasoning) for (const key of ["reasoning", "reasoning_effort", "thinking", "enable_thinking", "reasoning_budget"]) delete payload[key];
    for (const key of ["max_tokens", "max_completion_tokens", "max_output_tokens"]) {
      if (key in payload) {
        const value = payload[key];
        if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0) mismatch();
        payload[key] = Math.min(max, value);
      }
    }
    rejected = false;
    return payload;
  };
  return { context, options: next, rejected: () => rejected };
}

function relevant(info: RuntimeCapabilities) {
  const row = info.chat!;
  return [row.api, row.input, row.contextWindow, row.maxTokens, row.reasoning, row.thinking, info.flags];
}

export function createSingleDispatchFetch(
  endpoint: string,
  api: EndpointApi,
  baseFetch: typeof fetch = globalThis.fetch,
  canDispatch?: () => boolean,
  boundCredential?: string,
): typeof fetch {
  const root = endpointApiRoot(endpoint);
  const targetPath = `${root.pathname}${api === "openai-responses" ? "responses" : "chat/completions"}`;
  let attempts = 0;
  const guarded: typeof fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    attempts++;
    if (attempts > 1) throw inferenceError("inference replay suppressed", "inference-replay-suppressed");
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
    for (const name of [...headers.keys()]) if (/(?:^|-)(?:authorization|cookie|api-?key|auth-?token|access-?token|security-token|auth)(?:-|$)/i.test(name)) headers.delete(name);
    if (boundCredential !== undefined) headers.set("authorization", `Bearer ${boundCredential}`);
    const response = await baseFetch(input, { ...init, headers, credentials: "omit", redirect: "manual" });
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

    const id = model.id;
    const info = options.currentCapabilities(id);
    const api = info?.chat?.api;
    const nativeApi = api === "openai-responses" ? "openai-responses" : api === "openai-completions" ? "openai-completions" : undefined;
    if (!info?.chat || !nativeApi) throw inferenceError("model is not in the validated live catalog", "inference-model-invalid");
    const nativeModel = projectedModel(info.chat, nativeApi, endpointApiRoot(binding.endpoint).toString().slice(0, -1), binding.generation);
    const wire = wireOptions(info, context, streamOptions);
    const revoked = new AbortController();
    let dispatched = false;
    const isCurrent = () => {
      const current = options.currentBinding();
      const updated = options.currentCapabilities(id);
      if (options.stopped() || generationSignal.aborted || options.currentSignal() !== generationSignal || !current || current.endpoint !== binding.endpoint ||
          current.generation !== binding.generation || current.credential !== binding.credential || updated?.chat?.api !== nativeApi) return false;
      if (updated === info) return true;
      if (!dispatched) return canonical(relevant(updated)) === canonical(relevant(info));
      return !Object.entries(updated.flags).some(([k, v]) => v === false && info.flags[k as keyof RuntimeCapabilities["flags"]] !== false)
        && info.chat!.input!.every(m => updated.chat!.input!.includes(m))
        && (!wire.options.reasoning || !updated.chat.thinking || updated.chat.thinking.efforts.includes(wire.options.reasoning));
    };
    const unsubscribe = options.watchCatalog(() => { if (!isCurrent()) revoked.abort(); });
    const settings = options.reconnectSettings?.() ?? { maxAttempts: 5, delayMs: 30000 };
    const outer = createAssistantMessageEventStream();
    const composed = composeAbortSignals(streamOptions?.signal, generationSignal, revoked.signal);
    const turn = visibleTurn(outer, id, nativeApi, wire.context);
    void (async () => {
      let status: number | undefined;
      let exhausted = false;
      let succeeded = false;
      try {
        for (let attempt = 1; attempt <= settings.maxAttempts && isCurrent() && !composed.signal.aborted; attempt++) {
          const attemptSignal = composeAbortSignals(composed.signal);
          let refused = false;
          const baseFetch = streamOptions?.fetch ?? globalThis.fetch;
          const observedFetch: typeof fetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
            dispatched = true;
            try {
              const response = await baseFetch(input, init);
              if (!response.ok) status = response.status;
              return response;
            } catch (error) {
              refused = preAcceptanceFailure(error);
              dispatched = false;
              throw error;
            }
          }, { preconnect: baseFetch.preconnect });
          try {
            const { credential: apiKey } = binding;
            const inner = streamSimple(nativeModel, wire.context, {
              ...wire.options, signal: attemptSignal.signal, apiKey,
              fetch: createSingleDispatchFetch(binding.endpoint, nativeApi, observedFetch, () => !composed.signal.aborted && isCurrent(), binding.credential),
              statefulResponses: false, preferWebsockets: false, maxHttpAttempts: 1, acceptEmptyResponse: true,
            });
            for await (const event of inner) {
              if (event.type === "error") { turn.partial.usage = event.error.usage; break; }
              if (composed.signal.aborted) break;
              if (event.type === "done") {
                turn.partial.usage = event.message.usage;
                if (isCurrent()) succeeded = turn.complete(event);
                break;
              }
              turn.progress(event);
            }
          } catch { /* SDK errors and invalid tool batches use the same sanitized terminal. */ }
          finally { attemptSignal.cleanup(); }
          if (succeeded || !refused || turn.observed() || composed.signal.aborted || !isCurrent()) break;
          if (attempt === settings.maxAttempts) { exhausted = true; break; }
          await reconnectWait(settings.delayMs, composed.signal);
        }
      } catch { /* Cancellation or authority loss during backoff. */ }
      finally {
        unsubscribe();
        composed.cleanup();
        if (!succeeded) {
          const cancelled = streamOptions?.signal?.aborted === true;
          const inactive = revoked.signal.aborted || !isCurrent();
          const stopReason = cancelled || inactive ? "aborted" : "error";
          const errorMessage = cancelled ? "OmniRoute inference cancelled"
            : inactive ? "OmniRoute inference binding is no longer active"
            : wire.rejected() ? "inference-capability-mismatch: OmniRoute request conflicts with live model capabilities"
            : exhausted ? `inference-attempts-exhausted: OmniRoute inference reconnect attempts exhausted (${settings.maxAttempts})`
            : status ? `OmniRoute request rejected (HTTP ${status}). Not retried.`
            : "OmniRoute response interrupted; request may have been processed. Not retried.";
          outer.push({ type: "error", reason: stopReason, error: { ...turn.partial, stopReason, errorMessage } });
        }
      }
    })();
    return outer;
  };
}
