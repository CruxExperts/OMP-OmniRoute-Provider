import type { RuntimeUpload } from "./runtime-files.ts";
import { isIP } from "node:net";
import { endpointUrl } from "./config.ts";
import { detectMedia } from "./runtime-files.ts";
import { RUNTIME_ACTIONS, eligibleId } from "./runtime-actions.ts";
import { requestJson, requestStream, TransportError } from "./transport.ts";

export type RuntimeInput =
  | { action: "embed"; model: string; input: string | string[] }
  | { action: "embed-media"; model: string; upload: RuntimeUpload }
  | { action: "rerank"; model: string; query: string; documents: string[] }
  | { action: "moderate"; model: string; input: string }
  | { action: "image" | "video" | "music"; model: string; prompt: string; size?: string }
  | { action: "edit-image"; model: string; prompt: string; upload: RuntimeUpload }
  | { action: "upscale"; model: string; upload: RuntimeUpload; factor?: number; prompt?: string }
  | { action: "speech"; model: string; input: string; voice: string }
  | { action: "transcribe" | "translate"; model: string; upload: RuntimeUpload }
  | { action: "ocr"; model: string; upload: RuntimeUpload }
  | { action: "tokens"; model: string; input: string; api: "openai-responses" | "openai-completions" }
  | { action: "decide"; model: string; format: "systemone" | "decisions"; input: string; instructions: string; question: "predicate" | "choice" | "score"; labels?: string[] }
  | { action: "search"; query: string; provider?: string }
  | { action: "fetch" | "map"; url: string }
  | { action: "classify"; input: string; labels: string[] }
  | { action: "segment"; content: string }
  | { action: "sound"; text: string }
  | { action: "music-plan"; prompt: string };

const encoder = new TextEncoder();
const badInput = (): never => { throw new TransportError("invalid-json", "invalid runtime input"); };
const badResult = (): never => { throw new TransportError("invalid-json", "invalid result"); };
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
function text(v: unknown, limit = 65536): string {
  if (typeof v !== "string" || !v.trim() || /\p{Cs}/u.test(v) || encoder.encode(v).length > limit) return badInput();
  return v;
}
function list(v: unknown, min = 1, max = 128): string[] {
  if (!Array.isArray(v) || v.length < min || v.length > max) return badInput();
  const result = v.map(x => text(x));
  if (encoder.encode(JSON.stringify(result)).length > 262144) return badInput();
  return result;
}
function labels(v: unknown, min = 2, max = 128): string[] {
  const result = list(v, min, max);
  if (new Set(result).size !== result.length) return badInput();
  return result;
}
export function publicUrl(value: unknown): string {
  const raw = text(value);
  if (raw.length > 2048 || !/^https:\/\/[^/?#@]+(?:[/?]|$)/i.test(raw) || /[\s\p{Cc}\\#]/u.test(raw)) return badInput();
  let url: URL;
  try { url = new URL(raw); } catch { return badInput(); }
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (url.username || url.password || isIP(host.replace(/^\[|\]$/g, "")) || !host.includes(".") ||
      host.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      /(?:^|\.)(?:localhost|local|internal|lan|home|home\.arpa|localdomain)$/.test(host)) return badInput();
  return raw;
}
function upload(u: RuntimeUpload, kinds: RuntimeUpload["kind"][], max: number): string {
  const detected = detectMedia(u.data);
  if (!detected || !kinds.includes(detected.kind) || detected.kind !== u.kind || detected.mime !== u.mime || detected.ext !== u.ext || u.data.byteLength === 0 || u.data.byteLength > max) return badInput();
  return `data:${u.mime};base64,${Buffer.from(u.data).toString("base64")}`;
}
function rejectFailedItems(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) rejectFailedItems(item);
  } else if (record(value)) {
    if ((Object.hasOwn(value, "error") && value.error != null) || value.success === false || value.status === "failed" || value.status === "error") badResult();
    for (const item of Object.values(value)) rejectFailedItems(item);
  }
}
function sanitized(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitized);
  if (record(value)) {
    const result: Record<string, unknown> = Object.create(null);
    for (const [k, v] of Object.entries(value)) {
      if (/auth|credential|cookie|header|request|error|api.?key|token|secret/i.test(k)) continue;
      result[k] = sanitized(v);
    }
    return result;
  }
  if (typeof value === "number" && !Number.isFinite(value)) return badResult();
  return value;
}
function noSecret(data: Uint8Array, key: string): void {
  if (key && Buffer.from(data.buffer, data.byteOffset, data.byteLength).includes(Buffer.from(key))) badResult();
}
function jsonFile(value: unknown): { name: string; data: Uint8Array } {
  const encoded = JSON.stringify(value, (_, v: unknown) => {
    if (typeof v === "number" && !Number.isFinite(v)) return badResult();
    return v;
  });
  if (encoded === undefined) return badResult();
  return { name: "result.json", data: encoder.encode(encoded) };
}
function resultObject(v: unknown): Record<string, unknown> {
  if (!record(v) || Object.hasOwn(v, "error")) return badResult();
  return v;
}
function mediaResult(v: Record<string, unknown>, kind: "image" | "video" | "audio"): { name: string; data: Uint8Array }[] {
  if (!Array.isArray(v.data) || !v.data.length || v.data.length > 16) return badResult();
  const files: { name: string; data: Uint8Array }[] = [];
  const links: string[] = [];
  for (const [index, entry] of v.data.entries()) {
    if (!record(entry) || Object.hasOwn(entry, "error") || ("b64_json" in entry) === ("url" in entry)) return badResult();
    if (typeof entry.b64_json === "string") {
      const s = entry.b64_json;
      if (!s || s.length % 4 || /[^A-Za-z0-9+/=]/.test(s)) return badResult();
      const bytes = Buffer.from(s, "base64");
      const media = detectMedia(bytes);
      if (bytes.toString("base64") !== s || !media || media.kind !== kind) return badResult();
      files.push({ name: `result-${index + 1}.${media.ext}`, data: bytes });
    } else {
      const url = entry.url;
      if (typeof url !== "string" || url.length > 2048 || /[\p{Cc}\s#\\]|%(?![a-f0-9]{2})/iu.test(url)) return badResult();
      if (url.startsWith("/")) {
        try {
          if (decodeURIComponent(url).split("/").some(part => part === "." || part === ".." || part.includes("\\"))) return badResult();
        } catch { return badResult(); }
      }
      if (!/^\/v1\/media\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]+$/.test(url)) {
        try { publicUrl(url); } catch { return badResult(); }
      }
      links.push(url);
    }
  }
  if (links.length) files.push({ name: "links.json", data: encoder.encode(JSON.stringify(links)) });
  return files;
}

export async function executeRuntime(input: RuntimeInput, endpoint: string, key: string, signal: AbortSignal): Promise<{ summary: string; files: { name: string; data: Uint8Array }[] }> {
  const fields: Record<RuntimeInput["action"], readonly string[]> = {
    embed: ["model", "input"], "embed-media": ["model", "upload"], rerank: ["model", "query", "documents"], moderate: ["model", "input"],
    image: ["model", "prompt", "size"], video: ["model", "prompt", "size"], music: ["model", "prompt", "size"], "edit-image": ["model", "prompt", "upload"],
    upscale: ["model", "upload", "factor", "prompt"], speech: ["model", "input", "voice"], transcribe: ["model", "upload"], translate: ["model", "upload"],
    ocr: ["model", "upload"], tokens: ["model", "input", "api"], decide: ["model", "format", "input", "instructions", "question", "labels"],
    search: ["query", "provider"], fetch: ["url"], map: ["url"], classify: ["input", "labels"], segment: ["content"], sound: ["text"], "music-plan": ["prompt"],
  };
  if (!Object.hasOwn(fields, input.action) || Object.keys(input).some(k => k !== "action" && !fields[input.action].includes(k))) return badInput();
  if (signal.aborted) throw new TransportError("aborted", "request cancelled");
  if (fields[input.action].includes("model") && (!("model" in input) || !eligibleId(input.model))) return badInput();
  let path: string = RUNTIME_ACTIONS[input.action].path;
  let payload: Record<string, unknown> | FormData;
  let count = 1;
  switch (input.action) {
    case "embed": { const value = typeof input.input === "string" ? text(input.input) : list(input.input); count = typeof value === "string" ? 1 : value.length; payload = { model: input.model, input: value, encoding_format: "float" }; break; }
    case "embed-media": { const data = upload(input.upload, ["image", "audio", "video", "document"], 5 * 1024 * 1024); payload = { model: input.model, input: [{ type: input.upload.kind, source: { type: "base64", media_type: input.upload.mime, data: data.slice(data.indexOf(",") + 1) } }] }; break; }
    case "rerank": { const documents = list(input.documents); count = documents.length; payload = { model: input.model, query: text(input.query), documents }; break; }
    case "moderate": payload = { model: input.model, input: text(input.input) }; break;
    case "image": case "video": case "music": payload = { model: input.model, prompt: text(input.prompt), ...(input.size !== undefined ? { size: text(input.size, 256) } : {}), ...(input.action === "image" ? { response_format: "b64_json" } : {}) }; break;
    case "edit-image": payload = { model: input.model, prompt: text(input.prompt), images: [{ image_url: upload(input.upload, ["image"], 5 * 1024 * 1024) }], response_format: "b64_json" }; break;
    case "upscale": if (input.factor !== undefined && (!Number.isFinite(input.factor) || input.factor <= 0)) return badInput(); payload = { model: input.model, image_url: upload(input.upload, ["image"], 5 * 1024 * 1024), response_format: "b64_json", ...(input.factor !== undefined ? { factor: input.factor } : {}), ...(input.prompt !== undefined ? { prompt: text(input.prompt) } : {}) }; break;
    case "speech": payload = { model: input.model, input: text(input.input), voice: text(input.voice, 256), response_format: "mp3" }; break;
    case "transcribe": case "translate": { upload(input.upload, ["audio"], 7 * 1024 * 1024); const form = new FormData(); form.set("model", input.model); form.set("file", new Blob([new Uint8Array(input.upload.data)], { type: input.upload.mime }), `input.${input.upload.ext}`); form.set("response_format", "json"); payload = form; break; }
    case "ocr": { const url = upload(input.upload, ["image", "document"], 5 * 1024 * 1024); payload = { model: input.model, document: input.upload.kind === "document" ? { type: "document_url", document_url: url } : { type: "image_url", image_url: url } }; break; }
    case "tokens": if (input.api === "openai-responses") payload = { model: input.model, input: text(input.input) }; else if (input.api === "openai-completions") { path = RUNTIME_ACTIONS.tokens.alternate; payload = { model: input.model, messages: [{ role: "user", content: text(input.input) }] }; } else return badInput(); break;
    case "decide": { if (!["predicate", "choice", "score"].includes(input.question) || (input.question === "predicate" && input.labels !== undefined)) return badInput(); const ls = input.question === "predicate" ? undefined : labels(input.labels, 2, 10); const instructions = text(input.instructions); const value = text(input.input); if (input.format === "systemone") payload = { model: input.model, state: value, questions: { q: { type: input.question === "predicate" ? "noul" : input.question, instructions, ...(ls ? { criteria: input.question === "choice" ? Object.fromEntries(ls.map(x => [x, null])) : ls } : {}) } } }; else if (input.format === "decisions") { path = RUNTIME_ACTIONS.decide.alternate; payload = { model: input.model, input: value, questions: [{ name: "q", type: input.question, instructions, ...(ls ? input.question === "choice" ? { choices: ls.map(value => ({ value })) } : { levels: ls.map(label => ({ label })) } : {}) }] }; } else return badInput(); break; }
    case "search": if ([...text(input.query)].length > 500 || (input.provider !== undefined && !eligibleId(input.provider))) return badInput(); payload = { query: input.query, ...(input.provider !== undefined ? { provider: input.provider } : {}) }; break;
    case "fetch": payload = { url: publicUrl(input.url), format: "markdown", depth: 0 }; break;
    case "map": payload = { url: publicUrl(input.url), limit: 100 }; break;
    case "classify": payload = { input: text(input.input), labels: labels(input.labels) }; break;
    case "segment": payload = { content: text(input.content), return_chunks: true }; break;
    case "sound": payload = { text: text(input.text) }; break;
    case "music-plan": if ([...text(input.prompt)].length > 4100) return badInput(); payload = { prompt: input.prompt }; break;
  }
  const body = payload instanceof FormData ? payload : JSON.stringify(payload);
  if (typeof body === "string" && encoder.encode(body).length > 8 * 1024 * 1024) throw new TransportError("payload-too-large", "request too large");
  const timeoutMs = ["image", "edit-image", "upscale", "video", "music", "speech", "sound", "transcribe", "translate"].includes(input.action) ? 300000 : 60000;
  const target = { endpoint: endpointUrl(endpoint, `/v1/${path}`), method: "POST", body, credentials: "omit" as const };
  const limits = { timeoutMs, totalBudgetMs: timeoutMs, maxBytes: 8 * 1024 * 1024, maxDepth: 24 };
  if (input.action === "speech" || input.action === "sound") {
    const response = await requestStream(target, key, { ...limits, maxBytes: 64 * 1024 * 1024 }, signal);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const media = detectMedia(bytes);
    if (!media || media.kind !== "audio") return badResult();
    if (signal.aborted) throw new TransportError("aborted", "request cancelled");
    noSecret(bytes, key);
    return { summary: "Audio saved", files: [{ name: `result-1.${media.ext}`, data: bytes }] };
  }
  const value = resultObject(await requestJson(target, key, limits, signal));
  let files: { name: string; data: Uint8Array }[] = [];
  let summary: string;
  switch (input.action) {
    case "embed": case "embed-media": {
      if (!Array.isArray(value.data) || value.data.length !== count) return badResult();
      const seen = new Set<number>(); let dimension = 0;
      const vectors = value.data.map(row => { if (!record(row) || "error" in row || !Number.isSafeInteger(row.index) || (row.index as number) < 0 || (row.index as number) >= count || seen.has(row.index as number) || !Array.isArray(row.embedding) || !row.embedding.length || row.embedding.some((x: unknown) => typeof x !== "number" || !Number.isFinite(x)) || (dimension && dimension !== row.embedding.length)) return badResult(); seen.add(row.index as number); dimension = row.embedding.length; return { index: row.index, embedding: row.embedding }; });
      files = [jsonFile(vectors)]; summary = `Embedding saved: dimensions=${dimension}`; break;
    }
    case "rerank": { if (!Array.isArray(value.results) || !value.results.length) return badResult(); const seen = new Set<number>(); const rows = value.results.map(row => { if (!record(row) || "error" in row || !Number.isSafeInteger(row.index) || (row.index as number) < 0 || (row.index as number) >= count || seen.has(row.index as number) || typeof row.relevance_score !== "number" || !Number.isFinite(row.relevance_score)) return badResult(); seen.add(row.index as number); return { index: row.index, relevance_score: row.relevance_score }; }); files = [jsonFile(rows)]; summary = `Reranking saved: ${rows.length} results`; break; }
    case "moderate": { if (!Array.isArray(value.results) || !value.results.length) return badResult(); const rows = value.results.map(row => { if (!record(row) || "error" in row || typeof row.flagged !== "boolean") return badResult(); const r: Record<string, unknown> = { flagged: row.flagged }; for (const field of ["categories", "category_scores"] as const) if (row[field] !== undefined) { if (!record(row[field]) || Object.values(row[field]).some(x => field === "categories" ? typeof x !== "boolean" : typeof x !== "number" || !Number.isFinite(x))) return badResult(); r[field] = row[field]; } return r; }); files = [jsonFile(rows)]; summary = "Moderation saved"; break; }
    case "image": case "edit-image": case "upscale": case "video": case "music": files = mediaResult(value, input.action === "video" ? "video" : input.action === "music" ? "audio" : "image"); summary = `Media saved: ${value.data instanceof Array ? value.data.length : 0} items`; break;
    case "transcribe": case "translate": if (typeof value.text !== "string") return badResult(); files = [{ name: "result.txt", data: encoder.encode(value.text) }]; summary = value.text ? "Transcript saved" : "Empty transcript saved"; break;
    case "ocr": if (!Array.isArray(value.pages) || !value.pages.length || value.pages.some(p => !record(p) || "error" in p || typeof p.markdown !== "string")) return badResult(); files = [{ name: "result.md", data: encoder.encode(value.pages.map(p => p.markdown).join("\n\n")) }]; summary = `OCR saved: ${value.pages.length} pages`; break;
    case "tokens": if (!Number.isSafeInteger(value.input_tokens) || (value.input_tokens as number) < 0) return badResult(); summary = `Estimated input tokens: ${value.input_tokens}`; break;
    case "decide": { const answer = input.format === "systemone" ? record(value.answers) && Object.hasOwn(value.answers, "q") ? value.answers.q : undefined : Array.isArray(value.answers) && value.answers.length === 1 ? value.answers[0] : undefined; if (answer === undefined || record(answer) && "error" in answer) return badResult(); files = [jsonFile(answer)]; summary = "Decision saved"; break; }
    case "search": if (!Array.isArray(value.results)) return badResult(); rejectFailedItems(value.results); if (value.results.some(row => !record(row) || typeof row.url !== "string")) return badResult(); files = [jsonFile(value.results)]; summary = `Search saved: ${value.results.length} results`; break;
    case "fetch": if (typeof value.content !== "string") return badResult(); files = [{ name: "result.md", data: encoder.encode(value.content) }]; summary = "Fetched content saved"; break;
    case "map": if (value.success !== true || !Array.isArray(value.links)) return badResult(); rejectFailedItems(value.links); if (value.links.some(link => typeof link === "string" ? !link.trim() : !record(link) || typeof link.url !== "string" || !link.url.trim() || (link.title !== undefined && typeof link.title !== "string") || (link.description !== undefined && typeof link.description !== "string"))) return badResult(); files = [jsonFile(value.links)]; summary = `Map saved: ${value.links.length} links`; break;
    case "classify": case "segment": case "music-plan": { rejectFailedItems(value); const safe = sanitized(value); if (!record(safe) || !Object.keys(safe).length) return badResult(); files = [jsonFile(safe)]; summary = "Provider data saved"; break; }
    default: return badResult();
  }
  if (signal.aborted) throw new TransportError("aborted", "request cancelled");
  for (const file of files) {
    noSecret(file.data, key);
    if (file.name.endsWith(".json")) noSecret(file.data, JSON.stringify(key).slice(1, -1));
  }
  return { summary, files };
}
