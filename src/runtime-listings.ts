import type { CatalogProjection } from "./catalog.ts";
import { endpointUrl, validateEndpoint } from "./config.ts";
import { readLiveCatalog } from "./live-catalog.ts";
import { eligibleId } from "./runtime-actions.ts";
import { requestJson, TransportError } from "./transport.ts";

const limits = { totalBudgetMs: 10_000, maxBytes: 8 * 1024 * 1024, maxDepth: 24 };
const safeRead = { safeRead: true, maxRetries: 1 };
function invalid(): never { throw new TransportError("invalid-json", "invalid result"); }
function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function unsupported(error: unknown): boolean {
  return error instanceof TransportError && (error.status === 404 || error.status === 405);
}
function permitted(id: string, projection: CatalogProjection): boolean {
  const cap = projection.capabilities.get(id);
  return !cap?.blocked && !projection.diagnostics.some(d => d.modelId === id && d.code === "duplicate_identity_conflict");
}
function decisionsEndpoint(row: Record<string, unknown>): boolean {
  return row.type === "decisions" || (Array.isArray(row.supported_endpoints) && row.supported_endpoints.includes("decisions"));
}
export async function runtimeListing(action: "search" | "upscale" | "decide", projection: CatalogProjection, endpoint: string, key: string, signal: AbortSignal): Promise<Map<string, Record<string, unknown>>> {
  const result = new Map<string, Record<string, unknown>>();
  let rows: unknown[];
  let fallback = false;
  try {
    if (action === "decide") {
      rows = (await readLiveCatalog(validateEndpoint(endpoint, true), key, signal, requestJson, "/v1/systemone/models")).data;
    } else {
      const response = await requestJson({ endpoint: endpointUrl(endpoint, action === "search" ? "/v1/search" : "/v1/images/upscale"), credentials: "omit" }, key, limits, signal, safeRead);
      if (!record(response) || !Array.isArray(response.data) || "error" in response) return invalid();
      rows = response.data;
    }
  } catch (error) {
    if (signal.aborted) throw new TransportError("aborted", "cancelled");
    if (!unsupported(error)) throw error;
    if (action !== "decide") return result;
    fallback = true;
    rows = [...projection.rows.values()];
  }
  if (signal.aborted) throw new TransportError("aborted", "cancelled");
  for (const value of rows) {
    if (!record(value) || !eligibleId(value.id)) return invalid();
    if (action === "search" && value.object !== "search_provider") continue;
    if (action === "upscale" && (value.type !== "image" || value.subtype !== "upscale")) continue;
    if (action === "decide" && (!(fallback ? decisionsEndpoint(value) : value.type === "decisions") || (value.api_format !== "systemone" && value.api_format !== "decisions"))) continue;
    if (value.supported_in_api === false || !permitted(value.id, projection)) continue;
    if (fallback && !projection.capabilities.get(value.id)?.actions.includes("decide")) continue;
    if (result.has(value.id)) return invalid();
    result.set(value.id, value);
  }
  return result;
}

export async function usageReadout(range: string, endpoint: string, key: string, signal: AbortSignal): Promise<string> {
  if (!["1d", "7d", "30d", "90d"].includes(range)) return invalid();
  let response: unknown;
  try {
    response = await requestJson({ endpoint: endpointUrl(endpoint, "/v1/me/usage"), query: `range=${range}`, credentials: "omit" }, key, limits, signal, safeRead);
  } catch (error) {
    if (error instanceof TransportError && [403, 404, 405].includes(error.status ?? 0)) return "usage unavailable for this key";
    throw error;
  }
  if (signal.aborted) throw new TransportError("aborted", "cancelled");
  if (!record(response) || response.range !== range || !record(response.summary) || !record(response.coverage) || "error" in response) return invalid();
  const summary = response.summary;
  const count = (name: string): string => {
    const value = summary[name];
    if (value === undefined || value === null) return "unknown";
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return invalid();
    return String(value);
  };
  const money = (name: string): string => {
    const value = summary[name];
    if (value === undefined || value === null) return "unknown";
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return invalid();
    return `$${value}`;
  };
  const retention = response.coverage.truncatedByRetention;
  if (retention !== undefined && typeof retention !== "boolean") return invalid();
  return [`Usage ${range} (totals may be partial)`, `Requests: ${count("requests")}`, `Prompt tokens: ${count("promptTokens")}`, `Completion tokens: ${count("completionTokens")}`, `Total tokens: ${count("totalTokens")}`, `Cost: ${money("costUsd")}`, `List price: ${money("listPriceUsd")}`, `Truncated by retention: ${retention === undefined ? "unknown" : retention ? "yes" : "no"}`].join("\n");
}
