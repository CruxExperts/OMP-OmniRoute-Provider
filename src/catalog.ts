import { actionNames, eligibleId, type RuntimeAction } from "./runtime-actions.ts";
import { THINKING_EFFORTS, type Api, type Effort, type Model, type ThinkingConfig } from "@oh-my-pi/pi-ai";
import { gatewayThinking } from "./gateway-thinking.ts";
import type { ProviderModelConfig } from "@oh-my-pi/pi-coding-agent";
import type { CatalogMetadataSnapshot } from "./catalog-sources.ts";
import { inspectSellerPrice, type PriceInspection, type ScalarCosts, type SellerPricing } from "./pricing.ts";

type JsonRecord = Record<string, unknown>;

export type EndpointApi = "openai-responses" | "openai-completions";

export interface CatalogDiagnostic {
	code: string;
	modelId?: string;
	source?: string;
	detail?: string;
}

export const flagFields = {
	tool_calling: ["tool_calling", "toolCalling", "supportsTools"], reasoning: ["reasoning", "thinking", "supportsThinking"],
	vision: ["vision"], structured_output: ["structured_output", "structuredOutput"], temperature: ["temperature"],
	attachment: ["attachment"], audio_input: ["audio_input"], video_input: ["video_input"], file_input: ["file_input"],
} as const;
export interface RuntimeCapabilities {
	chat?: ProjectedModel;
	actions: readonly RuntimeAction[];
	input: readonly string[];
	output: readonly string[];
	flags: Partial<Record<keyof typeof flagFields, boolean>>;
	blocked?: string;
}

export interface CatalogProjection {
	capabilities: ReadonlyMap<string, RuntimeCapabilities>;
	/** Rows accepted from the authoritative /v1/models response, keyed by identity. */
	rows: ReadonlyMap<string, JsonRecord>;
	/** OMP-selectable models. Specialty-only rows are deliberately omitted. */
	models: readonly ProjectedModel[];
	/** Exact pricing projection used for each accepted identity. */
	pricing: ReadonlyMap<string, PriceInspection>;
	diagnostics: readonly CatalogDiagnostic[];
	counts: { known: number; unknown: number; conditional: number; stale: number };
}

export interface CatalogOptions {
	metadata?: unknown;
	externalMetadata?: readonly CatalogMetadataSnapshot[];
	pricing?: SellerPricing;
	pricingCurrent?: boolean;
	now?: number;
	stale?: boolean;
}

export class CatalogError extends Error {
	readonly code: string;
	constructor(code: string, detail?: string) {
		super(detail ? `${code}:${detail}` : code);
		this.name = "CatalogError";
		this.code = code;
	}
}

const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 16_384;
const RESPONSE_NAMES: Record<string, true> = {
	"/v1/responses": true, responses: true,
	"openai-responses": true,
	"openai-responses-compatible": true,
	openai_responses: true,
	response: true,
};
const CHAT_NAMES: Record<string, true> = {
	"/v1/chat/completions": true, chat: true,
	completions: true,
	"chat-completions": true,
	"openai-completions": true,
	"openai-chat-completions": true,
	"openai-chat-completions-compatible": true,
	openai_completions: true,
};

function record(value: unknown): value is JsonRecord {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Stable comparison for duplicate identities; object key order is irrelevant. */
export function canonical(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
	if (record(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
	return JSON.stringify(value) ?? "null";
}

export type ProjectedModel = ProviderModelConfig & Pick<Model<Api>, "supportsTools">;
type ModelKind = NonNullable<Model<Api>["kind"]>;

const EFFORT_ORDER = THINKING_EFFORTS;
const EFFORT_BY_NAME: Record<string, Effort> = {};
for (const effort of EFFORT_ORDER) EFFORT_BY_NAME[effort] = effort;
const THINKING_MODE_BY_NAME: Record<string, ThinkingConfig["mode"]> = {
	effort: "effort", budget: "budget", "google-level": "google-level",
	"anthropic-adaptive": "anthropic-adaptive", "anthropic-budget-effort": "anthropic-budget-effort",
};
const CATALOG_SOURCE_BY_NAME: Record<string, true> = { "models.dev": true, openrouter: true };

function positiveNumber(value: unknown): number | undefined {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

const ENDPOINT_KEYS = ["supported_endpoints", "supportedEndpoints", "endpoints", "endpoint", "api_format", "apiFormat", "format", "api"];
const TYPES = new Map<string, RuntimeAction[]>([
	["embedding", ["embed", "embed-media"]], ["rerank", ["rerank"]], ["moderation", ["moderate"]],
	["image", ["image", "edit-image"]], ["video", ["video"]], ["music", ["music"]],
	["audio", ["speech", "transcribe", "translate"]], ["tts", ["speech"]], ["stt", ["transcribe", "translate"]],
	["ocr", ["ocr"]], ["decisions", ["decide"]], ["search", []], ["tiny", []], ["judge", []],
]);
const ENDPOINTS = new Map<string, RuntimeAction[]>([
	["embeddings", ["embed", "embed-media"]], ["multimodal-embeddings", ["embed-media"]],
	["rerank", ["rerank"]], ["moderations", ["moderate"]], ["images", ["image", "edit-image"]],
	["images-generations", ["image"]], ["images-edits", ["edit-image"]], ["video", ["video"]], ["videos", ["video"]],
	["music", ["music"]], ["audio", ["speech", "transcribe"]], ["audio-speech", ["speech"]],
	["audio-transcriptions", ["transcribe"]], ["audio-translations", ["translate"]], ["ocr", ["ocr"]],
	["decisions", ["decide"]], ["search", []],
]);

function endpointNames(row: JsonRecord): string[] {
	return ENDPOINT_KEYS.flatMap(key => {
		const value = row[key];
		if (record(value)) return Object.keys(value).filter(name => value[name] === true);
		return typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : [];
	});
}

function surface(row: JsonRecord, id: string) {
	const empty = (blocked: string) => ({ blocked, actions: [] as RuntimeAction[], api: undefined, explicit: true });
	if (row.supported_in_api === false) return empty("api_disabled");
	const names = endpointNames(row);
	const explicit = ENDPOINT_KEYS.some(key => Object.hasOwn(row, key));
	const types: RuntimeAction[][] = [];
	for (const type of [row.type, row.kind]) {
		if (type === undefined || type === "chat") continue;
		const allowed = typeof type === "string" ? TYPES.get(type) : undefined;
		if (!allowed) return empty("unsupported_model_kind");
		types.push(allowed);
	}
	const audio = row.type === "audio" || row.kind === "audio";
	if (audio && row.subtype === "speech") types.push(["speech"]);
	else if (audio && row.subtype === "transcription") types.push(["transcribe", "translate"]);
	else if (row.subtype != null && row.subtype !== "chat") return empty("specialty_only_route");
	const listed = new Set(names.flatMap(name => ENDPOINTS.get(name) ?? []));
	if (row.type === "decisions" && row.api_format === "systemone" && !ENDPOINT_KEYS.slice(0, 4).some(key => Object.hasOwn(row, key))) listed.add("decide");
	const input = normalizedModalities(row.input_modalities);
	const actions = actionNames.filter(action => {
		if (types.some(group => !group.includes(action))) return false;
		if (explicit ? !listed.has(action) : !types.length || (audio && !row.subtype && types.length === 1)) return false;
		switch (action) {
			case "embed-media": return (row.type === "embedding" || row.kind === "embedding") && !!input?.some(m => ["image", "audio", "video", "document", "pdf", "file"].includes(m));
			case "edit-image": return (row.type === "image" || row.kind === "image") && input?.includes("image");
			case "image": case "video": case "music": return !input || input.includes("text");
			case "translate": return listed.has(action);
			default: return true;
		}
	});
	if (actions.includes("transcribe") && !actions.includes("translate") && ["openai/whisper-1", "groq/whisper-large-v3"].includes(id)) actions.push("translate");
	let api: EndpointApi | undefined;
	if (!types.length) {
		if (!explicit || names.some(n => Object.hasOwn(RESPONSE_NAMES, n))) api = "openai-responses";
		else if (names.some(n => Object.hasOwn(CHAT_NAMES, n))) api = "openai-completions";
	}
	const blocked = types.length || names.some(n => ENDPOINTS.has(n)) ? "specialty_only_route" : "unsupported_endpoint";
	return { api, explicit, actions, blocked };
}

export function audioPair(a: JsonRecord, b: JsonRecord): boolean {
	return a.owned_by === b.owned_by && a.owner === b.owner && a.type === "audio" && b.type === "audio"
		&& ((a.subtype === "speech" && b.subtype === "transcription") || (a.subtype === "transcription" && b.subtype === "speech"));
}

function groupRows(entries: unknown[], diagnostics?: CatalogDiagnostic[]) {
	const grouped = new Map<string, JsonRecord[]>();
	let duplicates = 0, malformed = 0;
	for (const row of entries) {
		if (!record(row) || !eligibleId(row.id)) { malformed++; continue; }
		const group = grouped.get(row.id);
		if (!group) grouped.set(row.id, [row]);
		else if (group.some(item => canonical(item) === canonical(row))) duplicates++;
		else if (group.length === 1 && audioPair(group[0]!, row)) group.push(row);
		else throw new CatalogError("duplicate_identity_conflict");
	}
	if (diagnostics && malformed && !grouped.size) throw new CatalogError("invalid_live_data");
	if (malformed) diagnostics?.push({ code: "malformed_rows", detail: String(malformed) });
	if (duplicates) diagnostics?.push({ code: "duplicate_rows", detail: String(duplicates) });
	return grouped;
}

function catalogRows(metadata: unknown): Map<string, Map<string, JsonRecord>> {
	const result = new Map<string, Map<string, JsonRecord>>();
	if (!record(metadata) || !record(metadata.catalog)) return result;
	for (const [owner, provider] of Object.entries(metadata.catalog)) {
		const entries = record(provider) && Array.isArray(provider.models) ? provider.models : Array.isArray(provider) ? provider : [];
		const rows = new Map<string, JsonRecord>();
		for (const [id, group] of groupRows(entries)) rows.set(id, group[0]!);
		result.set(owner, rows);
	}
	return result;
}

interface ExternalCandidate {
	source: string;
	entry: JsonRecord;
}

function externalRows(snapshots: readonly CatalogMetadataSnapshot[] | undefined, now: number, diagnostics: CatalogDiagnostic[]): Map<string, ExternalCandidate[]> {
	const result = new Map<string, ExternalCandidate[]>();
	for (const snapshot of snapshots ?? []) {
		if (!record(snapshot) || typeof snapshot.source !== "string" || !Object.hasOwn(CATALOG_SOURCE_BY_NAME, snapshot.source)) {
			diagnostics.push({ code: "metadata_snapshot_invalid" });
			continue;
		}
		const source = snapshot.source;
		if (!Number.isFinite(snapshot.fetchedAt) || !Number.isFinite(snapshot.expiresAt) || !/^[0-9a-f]{64}$/i.test(snapshot.digest) || !Array.isArray(snapshot.entries)) {
			diagnostics.push({ code: "metadata_snapshot_invalid", source });
			continue;
		}
		for (const item of snapshot.diagnostics ?? []) {
			diagnostics.push({ code: `metadata_${item.code.slice(0, 64)}`, source, ...(item.detail ? { detail: item.detail.slice(0, 128) } : {}) });
		}
		if (snapshot.expiresAt <= now) {
			diagnostics.push({ code: "metadata_source_stale", source });
			continue;
		}
		for (const entry of snapshot.entries) {
			if (!record(entry) || typeof entry.owner !== "string" || typeof entry.id !== "string" || !entry.owner || !entry.id
				|| typeof entry.sourceOwner !== "string" || !entry.sourceOwner
				|| typeof entry.sourceId !== "string" || !entry.sourceId) {
				diagnostics.push({ code: "metadata_entry_invalid", source });
				continue;
			}
			const openRouterIdentity = source === "openrouter" || (source === "models.dev" && entry.sourceOwner === "openrouter");
			const expectedId = openRouterIdentity && !entry.sourceId.startsWith("openrouter/")
				? `openrouter/${entry.sourceId}`
				: entry.sourceId;
			if (entry.id !== expectedId || (openRouterIdentity && (entry.owner !== "openrouter" || entry.sourceOwner !== "openrouter"))) {
				diagnostics.push({ code: "metadata_entry_invalid", source });
				continue;
			}
			const key = `${entry.owner}\u0000${entry.id}`;
			const candidates = result.get(key) ?? [];
			candidates.push({ source, entry });
			result.set(key, candidates);
		}
	}
	return result;
}

function externalField<T>(
	candidates: readonly ExternalCandidate[],
	field: string,
	valueOf: (entry: JsonRecord) => T | undefined,
	modelId: string,
	diagnostics: CatalogDiagnostic[],
): T | undefined {
	const values = candidates.flatMap(candidate => {
		const value = valueOf(candidate.entry);
		return value === undefined ? [] : [{ source: candidate.source, value }];
	});
	if (values.length === 0) return undefined;
	const distinct = new Map<string, string[]>();
	for (const item of values) {
		const key = canonical(item.value);
		const sources = distinct.get(key) ?? [];
		sources.push(item.source);
		distinct.set(key, sources);
	}
	if (distinct.size > 1) {
		const sources = [...new Set(values.map(item => item.source))].sort().join(",");
		diagnostics.push({ code: "external_field_conflict", modelId, source: sources, detail: field });
		return undefined;
	}
	return values[0]?.value;
}

function normalizedModalities(value: unknown): string[] | undefined {
	if (!Array.isArray(value)) return undefined;
	const seen = new Set<string>();
	for (const item of value) if (typeof item === "string" && /^[a-z0-9_-]{1,32}$/.test(item)) seen.add(item);
	return [...seen].sort();
}

function normalizedThinking(value: unknown): ThinkingConfig | undefined {
	if (!record(value) || typeof value.mode !== "string" || !Array.isArray(value.efforts)) return undefined;
	const mode = Object.hasOwn(THINKING_MODE_BY_NAME, value.mode) ? THINKING_MODE_BY_NAME[value.mode] : undefined;
	if (!mode) return undefined;
	const supported = new Set<Effort>();
	for (const item of value.efforts) {
		const effort = typeof item === "string" ? EFFORT_BY_NAME[item] : undefined;
		if (effort) supported.add(effort);
	}
	const efforts = EFFORT_ORDER.filter(effort => supported.has(effort));
	if (efforts.length === 0) return undefined;
	const defaultLevel = typeof value.defaultLevel === "string" ? EFFORT_BY_NAME[value.defaultLevel] : undefined;
	const config: ThinkingConfig = {
		mode,
		efforts,
		...(defaultLevel && efforts.includes(defaultLevel) ? { defaultLevel } : {}),
	};
	if (record(value.effortMap)) {
		const effortMap: Partial<Record<Effort, string>> = {};
		for (const effort of efforts) {
			const mapping = value.effortMap[effort];
			if (typeof mapping === "string" && mapping.length > 0 && mapping.length <= 64) effortMap[effort] = mapping;
		}
		if (Object.keys(effortMap).length > 0) config.effortMap = effortMap;
	}
	if (record(value.effortBudgets)) {
		const effortBudgets: Partial<Record<Effort, number>> = {};
		for (const effort of efforts) {
			const budget = positiveNumber(value.effortBudgets[effort]);
			if (budget !== undefined) effortBudgets[effort] = budget;
		}
		if (Object.keys(effortBudgets).length > 0) config.effortBudgets = effortBudgets;
	}
	if (typeof value.supportsDisplay === "boolean") config.supportsDisplay = value.supportsDisplay;
	if (typeof value.prefixBinding === "boolean") config.prefixBinding = value.prefixBinding;
	if (typeof value.suppressWhenOff === "boolean") config.suppressWhenOff = value.suppressWhenOff;
	if (typeof value.requiresEffort === "boolean") config.requiresEffort = value.requiresEffort;
	if (typeof value.unverified === "boolean") config.unverified = value.unverified;
	return config;
}

/** Keep native routing/budget details, but never widen the gateway's tier list. */
function sourceThinking(row: JsonRecord | undefined, capabilities: JsonRecord | undefined): ThinkingConfig | null | undefined {
	const declared = gatewayThinking(row);
	const typed = normalizedThinking(row?.thinking) ?? normalizedThinking(capabilities?.thinking);
	if (declared === undefined) return typed;
	if (!typed || !declared) return declared;
	const efforts = typed.efforts.filter(effort => declared.efforts.includes(effort));
	const defaultLevel = declared.defaultLevel ?? typed.defaultLevel;
	return normalizedThinking({ ...typed, efforts, defaultLevel }) ?? null;
}

function booleanTier(
	rows: readonly (JsonRecord | undefined)[],
	fields: readonly string[],
	modelId: string,
	field: string,
	source: string,
	diagnostics: CatalogDiagnostic[],
): boolean | undefined {
	const values = rows.flatMap(row => {
		if (!row) return [];
		return fields.flatMap(key => typeof row[key] === "boolean" ? [row[key]] : []);
	});
	if (values.includes(true) && values.includes(false)) {
		diagnostics.push({ code: "capability_source_conflict", modelId, source, detail: field });
		return false;
	}
	return values.includes(false) ? false : values.includes(true) ? true : undefined;
}

function preferBoolean(
	field: string,
	modelId: string,
	high: boolean | undefined,
	medium: boolean | undefined,
	low: boolean | undefined,
	diagnostics: CatalogDiagnostic[],
): boolean | undefined {
	const selected = high ?? medium ?? low;
	if (selected !== undefined && [medium, low].some(value => value !== undefined && value !== selected)) {
		diagnostics.push({ code: "capability_source_conflict", modelId, detail: field });
	}
	return selected;
}

function tier(rows: JsonRecord[], source: string, id: string, diagnostics: CatalogDiagnostic[]) {
	const entries = rows.flatMap(row => record(row.capabilities) ? [row, row.capabilities] : [row]);
	const flags: RuntimeCapabilities["flags"] = {};
	for (const name of Object.keys(flagFields) as (keyof typeof flagFields)[]) {
		const value = booleanTier(entries, flagFields[name], id, name, source, diagnostics);
		if (value !== undefined) flags[name] = value;
	}
	const modalities = (field: string) => {
		const values = entries.flatMap(entry => {
			const list = normalizedModalities(entry[field]);
			return list ? [list] : [];
		});
		return values[0]?.filter(m => values.every(list => list.includes(m)));
	};
	let input = modalities("input_modalities");
	if (input) {
		const image = input.includes("image");
		if (flags.vision !== undefined && flags.vision !== image) diagnostics.push({ code: "capability_source_conflict", source, modelId: id, detail: "vision" });
		flags.vision = image && flags.vision !== false;
		if (!flags.vision) input = input.filter(m => m !== "image");
	} else if (flags.vision !== undefined) input = flags.vision ? ["text", "image"] : ["text"];
	const declared = rows.map(row => sourceThinking(row, record(row.capabilities) ? row.capabilities : undefined));
	const thinking = declared.find((value): value is ThinkingConfig => value !== null && value !== undefined);
	if (!thinking && declared.includes(null)) flags.reasoning = false;
	else if (thinking && flags.reasoning === undefined) flags.reasoning = true;
	return { input, output: modalities("output_modalities"), flags, thinking, stop: flags.reasoning === false || declared.includes(null) };
}

function firstPositive(...values: unknown[]): number | undefined {
	for (const value of values) {
		const positive = positiveNumber(value);
		if (positive !== undefined) return positive;
	}
	return undefined;
}

function providerModel(
	id: string,
	name: string,
	costs: ScalarCosts,
	stale: boolean,
	endpoint: EndpointApi,
	kind: ModelKind | undefined,
	reasoning: boolean,
	thinking: ThinkingConfig | undefined,
	supportsTools: boolean | undefined,
	input: ("text" | "image")[],
	contextWindow: number,
	maxTokens: number,
): ProjectedModel {
	const model: ProjectedModel = {
		id,
		name: stale ? `${name} (stale)` : name,
		api: endpoint,
		reasoning,
		input,
		contextWindow,
		maxTokens,
		cost: costs,
		...(kind ? { kind } : {}),
		...(thinking ? { thinking } : {}),
		...(supportsTools !== undefined ? { supportsTools } : {}),
	};
	return model;
}

/**
 * Project a bounded /v1/models payload. Runtime rows are never manufactured
 * from management catalog entries; metadata can only enrich an exact owner/id.
 */
export function projectCatalog(payload: unknown, options: CatalogOptions = {}): CatalogProjection {
	if (!record(payload) || !Array.isArray(payload.data)) throw new CatalogError("invalid_live_data");
	const diagnostics: CatalogDiagnostic[] = [];
	const metadata = catalogRows(options.metadata);
	const external = externalRows(options.externalMetadata, options.now ?? Date.now(), diagnostics);
	const rows = new Map<string, JsonRecord>();
	const capabilities = new Map<string, RuntimeCapabilities>();
	const pricing = new Map<string, PriceInspection>();
	const models: ProjectedModel[] = [];
	const counts = { known: 0, unknown: 0, conditional: 0, stale: 0 };
	for (const [id, group] of groupRows(payload.data, diagnostics)) {
		const raw = group[0]!;
		rows.set(id, raw);
		const owner = typeof raw.owned_by === "string" ? raw.owned_by : undefined;
		const catalog = owner ? metadata.get(owner)?.get(id) : undefined;
		const candidates = owner ? external.get(`${owner}\u0000${id}`) ?? [] : [];
		const endpoint = surface(raw, id);
		const live = tier([raw], "live", id, diagnostics);
		const local = tier(catalog ? [catalog] : [], "omniroute-catalog", id, diagnostics);
		const low = tier(candidates.map(c => c.entry), "external", id, diagnostics);
		const flags: RuntimeCapabilities["flags"] = {};
		for (const key of Object.keys(flagFields) as (keyof typeof flagFields)[]) {
			const value = preferBoolean(key === "tool_calling" ? "supportsTools" : key, id, live.flags[key], local.flags[key], low.flags[key], diagnostics);
			if (value !== undefined) flags[key] = value;
		}
		const reported = live.input ?? local.input ?? low.input;
		const input: ("text" | "image")[] = [];
		if (!reported || reported.includes("text")) input.push("text");
		if (reported?.includes("image")) input.push("image");
		if (reported?.some(m => m !== "text" && m !== "image")) diagnostics.push({ code: "unsupported_input_modalities", modelId: id });
		if (!input.length && !live.input) input.push("text");
		const api = input.length && (!live.output || live.output.includes("text")) ? endpoint.api : undefined;
		const actions = new Set(endpoint.actions);
		if (group[1]) for (const action of surface(group[1], id).actions) actions.add(action);
		if (api) actions.add("tokens");
		const info: RuntimeCapabilities = {
			flags, input: reported ?? (api ? input : []), output: live.output ?? local.output ?? low.output ?? [],
			actions: options.stale ? [] : actionNames.filter(a => actions.has(a)),
		};
		capabilities.set(id, info);
		if (!api) {
			diagnostics.push({ code: endpoint.blocked, modelId: id });
			if (!actions.size) { info.blocked = endpoint.blocked; continue; }
		}
		const inspection = inspectSellerPrice(raw, options.pricing, options.pricingCurrent === true, options.now);
		pricing.set(id, inspection);
		counts[inspection.state]++;
		if (!api) continue;
		const externalName = externalField(candidates, "name", entry => typeof entry.name === "string" && entry.name.trim() ? entry.name : undefined, id, diagnostics);
		// OmniRoute keeps a combo's configured display label separate from its routing ID.
		const comboName = owner === "combo" && typeof raw.display_name === "string" ? raw.display_name.trim() : "";
		const name = comboName || (typeof raw.name === "string" && raw.name.trim()
			? raw.name
			: typeof catalog?.name === "string" && catalog.name.trim()
				? catalog.name
				: externalName ?? id);
		const externalContext = externalField(candidates, "context_length", entry => positiveNumber(entry.context_length), id, diagnostics);
		const externalOutput = externalField(candidates, "max_output_tokens", entry => positiveNumber(entry.max_output_tokens), id, diagnostics);
		const ceiling = positiveNumber(raw.max_input_tokens);
		const contextWindow = firstPositive(raw.context_length, raw.contextWindow, ceiling, catalog?.context_length, catalog?.contextWindow, externalContext);
		const maxTokens = firstPositive(raw.max_output_tokens, raw.maxTokens, catalog?.max_output_tokens, catalog?.maxTokens, externalOutput);
		const resolvedContext = Math.min(contextWindow ?? DEFAULT_CONTEXT_WINDOW, ceiling ?? Infinity);
		const resolvedOutput = Math.min(maxTokens ?? DEFAULT_MAX_TOKENS, resolvedContext);
		if (contextWindow === undefined) diagnostics.push({ code: "context_limit_unverified", modelId: id, detail: `conservative default ${DEFAULT_CONTEXT_WINDOW}` });
		if (maxTokens === undefined) diagnostics.push({ code: "output_limit_unverified", modelId: id, detail: `conservative default ${resolvedOutput}` });
		const thinking = !flags.reasoning ? undefined : live.thinking ?? (live.stop ? undefined : local.thinking ?? (local.stop ? undefined : low.thinking));
		if (flags.reasoning === undefined) diagnostics.push({ code: "reasoning_unverified", modelId: id });
		if (!thinking) diagnostics.push({ code: "thinking_tiers_unverified", modelId: id });
		if (flags.tool_calling === undefined) diagnostics.push({ code: "tools_unverified", modelId: id });
		const display = name.replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\p{Zl}\p{Zp}]/gu, "").trim().slice(0, 512) || id;
		info.chat = providerModel(id, display, inspection.cost, !!options.stale, api, raw.kind === "chat" ? "chat" : undefined,
			flags.reasoning ?? false, thinking, flags.tool_calling, input, resolvedContext, resolvedOutput);
		models.push(info.chat);
		if (!endpoint.explicit) diagnostics.push({ code: "endpoint_unverified_default", modelId: id });
	}
	return { rows, capabilities, models, pricing, diagnostics, counts };
}

export const normalizeCatalog = projectCatalog;
export const toProviderModels = projectCatalog;

export const parseCatalog = projectCatalog;