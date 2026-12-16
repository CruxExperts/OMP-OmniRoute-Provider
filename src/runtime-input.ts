import type { ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { publicUrl } from "./runtime-inference.ts";
import type { EndpointApi } from "./catalog.ts";
import type { RuntimeAction } from "./runtime-actions.ts";
import { readUpload, type RuntimeUpload } from "./runtime-files.ts";
import type { RuntimeInput } from "./runtime-inference.ts";
import { TransportError } from "./transport.ts";

const encoder = new TextEncoder();
const invalid = (): never => { throw new TransportError("invalid-json", "invalid input"); };
const cancelled = (): never => { throw new TransportError("aborted", "cancelled"); };

function validText(value: unknown, max = 65536): string {
  if (typeof value !== "string" || !value.trim() || /\p{Cs}/u.test(value) || (max === 500 || max === 4100 ? [...value].length : encoder.encode(value).length) > max) return invalid();
  return value;
}

function parseList(value: string, min = 1, max = 128, distinct = false): string[] {
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { return invalid(); }
  if (!Array.isArray(parsed) || parsed.length < min || parsed.length > max) return invalid();
  const result = parsed.map(item => validText(item));
  if (encoder.encode(JSON.stringify(result)).length > 262144 || (distinct && new Set(result).size !== result.length)) return invalid();
  return result;
}

export async function promptRuntimeInput(ctx: ExtensionContext, signal: AbortSignal, action: RuntimeAction, model: string, row: Record<string, unknown>, api: EndpointApi | undefined, credential?: string): Promise<RuntimeInput> {
  const check = () => { if (signal.aborted) cancelled(); };
  const ask = async (title: string, max = 65536): Promise<string> => {
    check();
    const value = await ctx.ui.input(title, undefined, { signal });
    check();
    if (value === undefined || !value.trim()) return cancelled();
    return validText(value, max);
  };
  const choose = async (title: string, choices: string[]): Promise<string> => {
    check();
    const value = await ctx.ui.select(title, choices, { signal });
    check();
    if (value === undefined || value === "") return cancelled();
    if (!choices.includes(value)) return invalid();
    return value;
  };
  const list = async (title: string, min = 1, max = 128, distinct = false) => parseList(await ask(title, 262144), min, max, distinct);
  const upload = async (kinds: RuntimeUpload["kind"][], multipart = false): Promise<RuntimeUpload> => {
    const path = await ask("Absolute file path");
    let file: RuntimeUpload;
    try { file = await readUpload(path, multipart, signal); }
    catch (error) { if (signal.aborted) return cancelled(); throw error; }
    check();
    if (!kinds.includes(file.kind)) return invalid();
    return file;
  };
  check();
  switch (action) {
    case "embed": {
      const choice = await choose("Embedding input", ["Single text", "Text list"]);
      return { action, model, input: choice === "Single text" ? await ask("Embedding text") : await list("Embedding texts (JSON array)") };
    }
    case "embed-media": {
      const modalities = Array.isArray(row.input_modalities) ? row.input_modalities : [];
      const kinds: RuntimeUpload["kind"][] = [];
      for (const kind of ["image", "audio", "video", "document"] as const) {
        if (modalities.includes(kind) || (kind === "document" && (modalities.includes("pdf") || modalities.includes("file")))) kinds.push(kind);
      }
      if (!kinds.length) return invalid();
      return { action, model, upload: await upload(kinds) };
    }
    case "rerank": return { action, model, query: await ask("Query"), documents: await list("Documents (JSON array)") };
    case "moderate": return { action, model, input: await ask("Text to moderate") };
    case "image": case "video": case "music": {
      const prompt = await ask("Prompt");
      const sizes = Array.isArray(row.supported_sizes) ? [...new Set(row.supported_sizes.filter((x): x is string =>
        typeof x === "string" && !!x.trim() && encoder.encode(x).length <= 256 &&
        !/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/u.test(x) && (!credential || !x.includes(credential))))] : [];
      if (!sizes.length) return { action, model, prompt };
      const options = ["Default", ...sizes.map((size, index) => `${index + 1}. ${size}`)];
      const selected = await choose("Size", options);
      const index = options.indexOf(selected) - 1;
      return index < 0 ? { action, model, prompt } : { action, model, prompt, size: sizes[index]! };
    }
    case "edit-image": return { action, model, prompt: await ask("Prompt"), upload: await upload(["image"]) };
    case "upscale": {
      const file = await upload(["image"]);
      const factors = Array.isArray(row.factors) ? [...new Set(row.factors.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v > 0))] : [];
      const options = ["Default", ...factors.map((factor, index) => `${index + 1}. ${factor}`)];
      const index = factors.length ? options.indexOf(await choose("Upscale factor", options)) - 1 : -1;
      let prompt: string | undefined;
      if (row.prompt_required === true) prompt = await ask("Prompt");
      else if (row.supports_prompt === true && await choose("Include a prompt?", ["No", "Yes"]) === "Yes") prompt = await ask("Prompt");
      return { action, model, upload: file, ...(index >= 0 ? { factor: factors[index]! } : {}), ...(prompt !== undefined ? { prompt } : {}) };
    }
    case "speech": return { action, model, input: await ask("Speech text"), voice: await ask("Voice", 256) };
    case "transcribe": case "translate": return { action, model, upload: await upload(["audio"], true) };
    case "ocr": return { action, model, upload: await upload(["image", "document"]) };
    case "tokens": if (!api) return invalid(); else return { action, model, api, input: await ask("Text to count") };
    case "decide": {
      const format = row.api_format;
      if (format !== "systemone" && format !== "decisions") return invalid();
      const input = await ask("Input text");
      const instructions = await ask("Instructions");
      const selected = await choose("Decision type", ["Predicate", "Choice", "Score"]);
      const question = selected === "Predicate" ? "predicate" : selected === "Choice" ? "choice" : "score";
      return question === "predicate" ? { action, model, format, input, instructions, question } : { action, model, format, input, instructions, question, labels: await list("Labels (JSON array)", 2, 10, true) };
    }
    case "search": return { action, query: await ask("Search query", 500), ...(model ? { provider: model } : {}) };
    case "fetch": case "map": return { action, url: publicUrl(await ask("Public HTTPS URL")) };
    case "classify": return { action, input: await ask("Text to classify"), labels: await list("Labels (JSON array)", 2, 128, true) };
    case "segment": return { action, content: await ask("Text to segment") };
    case "sound": return { action, text: await ask("Sound description") };
    case "music-plan": return { action, prompt: await ask("Music prompt", 4100) };
  }
}
