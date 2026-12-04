/* Research-only database boundary. Source authorization and token validation remain upstream. */
import { appendFileSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { API_KEY_COLUMN_FALLBACKS } from "@/lib/db/apiKeyColumnFallbacks";

type Row = { id: string; token_hash: string; token_prefix: string; name: string; scope: string; created_at: string; last_used_at: string | null; expires_at: string | null; revoked_at: string | null };
type KeyRow = Record<string, unknown> & { id: string; key_hash: string | null; key?: string | null; key_prefix?: string | null; last_used_at?: string | null };
type State = { tokens: Row[]; apiKeys?: KeyRow[]; ipFilter?: { enabled: boolean; mode: string; blacklist: string[]; whitelist: string[] }; featureFlags?: Record<string, string>; failFeatureFlagRead?: boolean; failTokenRead?: boolean; failApiKeyRead?: boolean };
const file = process.env.INGRESS_STATE_FILE;
const events = process.env.INGRESS_EVENT_FILE;
if (!file?.startsWith("/work/data/") || !events?.startsWith("/work/data/")) throw new Error("INGRESS_SANDBOX_PATH_REQUIRED");
const state = JSON.parse(readFileSync(file, "utf8")) as State;
if (!Array.isArray(state.tokens)) throw new Error("INGRESS_INVALID_STATE");
const rows = state.tokens.map(row => ({ ...row }));
const apiKeys = (state.apiKeys ?? []).map(row => ({ ...row }));
if (!apiKeys.every(row => typeof row.id === "string" && (row.key_hash === null || typeof row.key_hash === "string"))) throw new Error("INGRESS_INVALID_API_KEYS");
if (state.featureFlags !== undefined && (!state.featureFlags || typeof state.featureFlags !== "object" || Array.isArray(state.featureFlags) || !Object.values(state.featureFlags).every(value => typeof value === "string"))) throw new Error("INGRESS_INVALID_FEATURE_FLAGS");
const keyValidationQuery = "SELECT id, expires_at, revoked_at, is_active, is_banned FROM api_keys WHERE key_hash = ?";
const keyMetadataQuery = "SELECT id, name, machine_id, model_access_mode, allowed_models, blocked_models, allowed_combos, allowed_connections, preferred_connections, allowed_quotas, no_log, auto_resolve, is_active, access_schedule, max_requests_per_day, max_requests_per_minute, throttle_delay_ms, max_sessions, revoked_at, expires_at, ip_allowlist, scopes, rate_limits, is_banned, key_hash, allowed_endpoints, stream_default_mode, cache_default_mode, codex_service_mode, disable_non_public_models, allow_usage_command, usage_limit_enabled, daily_usage_limit_usd, weekly_usage_limit_usd, five_hour_usage_limit_usd, chaos_mode_enabled, compression_enabled, allow_auto_combos, allow_cc_discovery_aliases, catalog_scope, forced_model, proxy_id FROM api_keys WHERE key_hash = ?";
const legacyKeyQuery = "SELECT id, key, key_hash, key_prefix FROM api_keys WHERE key_hash IS NULL OR key_hash = ''";
const plaintextKeyQuery = `${legacyKeyQuery} OR substr(key, 1, 7) <> 'enc:v1:'`;
function event(name: string): void { appendFileSync(events!, JSON.stringify({ event: name }) + "\n", { mode: 0o600 }); }
function unsupported(operation: string): never { event(`unsupported:${operation}`); throw new Error(`INGRESS_UNSUPPORTED:${operation}`); }
export const isCloud = false;
export const isBuildPhase = process.env.OMNIROUTE_BUILDING === "1";
export const DATA_DIR = "/work/data";
export const SQLITE_FILE = "/work/data/fixture.sqlite";
export function rowToCamel(): never { return unsupported("rowToCamel"); }
export function cleanNulls(): never { return unsupported("cleanNulls"); }
export function applyDatabaseOptimizationSettings(): never { return unsupported("applyDatabaseOptimizationSettings"); }
let reasoningDb: DatabaseSync | undefined;
let historyDb: DatabaseSync | undefined;
let visibilityDb: DatabaseSync | undefined;
let analyticsDb: DatabaseSync | undefined;
const db = {
    prepare(sql: string) {
      const normalized = sql.replace(/\s+/g, " ").trim();
      return {
        get(...args: unknown[]) {
          if (normalized.includes("FROM compression_analytics")) {
            event("compression:read");
            analyticsDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return analyticsDb.prepare(sql).get(...args as []);
          }
          if (normalized === "SELECT strategy FROM proxy_scope_rotation WHERE scope = ? AND scope_id IS ?" || normalized === "SELECT id, name, type, host, port, username, password, region, notes, status, source, family, subscription_id, created_at, updated_at FROM proxy_registry WHERE id = ?") {
            event("visibility:lookup");
            visibilityDb ??= new DatabaseSync("/work/data/visibility.sqlite");
            return visibilityDb.prepare(sql).get(...args as []);
          }
          if (normalized === "SELECT COUNT(*) as count FROM call_logs WHERE (request_type IS NULL OR request_type <> 'upstream_http_attempt') AND (requested_model = 'auto' OR requested_model LIKE 'auto/%')") {
            event("analytics:total");
            analyticsDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return analyticsDb.prepare(sql).get();
          }
          if (/^SELECT COUNT\(\*\) AS count FROM a2a_tasks(?: WHERE .*)?$/.test(normalized)) {
            event("history:count");
            historyDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return historyDb.prepare(sql).get(...args as []);
          }
          if (normalized === "SELECT * FROM cli_access_tokens WHERE token_hash = ?") {
            event("access-token:lookup");
            if (state.failTokenRead) throw new Error("INGRESS_TOKEN_BACKEND_ERROR");
            return rows.find(row => row.token_hash === args[0]);
          }
          if (normalized === keyValidationQuery || normalized === keyMetadataQuery) {
            event(normalized === keyValidationQuery ? "key-validation-read" : "key-metadata-read");
            if (state.failApiKeyRead) throw new Error("INGRESS_API_KEY_BACKEND_ERROR");
            return apiKeys.find(row => row.key_hash === args[0]);
          }
          if (normalized === "SELECT value FROM key_value WHERE namespace = ? AND key = ?" && args[0] === "feature_flags" && typeof args[1] === "string") {
            event("feature-flag:read");
            if (state.failFeatureFlagRead) throw new Error("INGRESS_FEATURE_FLAG_BACKEND_ERROR");
            const value = state.featureFlags && Object.hasOwn(state.featureFlags, args[1]) ? state.featureFlags[args[1]] : undefined;
            return value === undefined ? undefined : { value };
          }
          if (normalized === "SELECT value FROM key_value WHERE namespace = ? AND key = ?" && args[0] === "ipFilter" && args[1] === "config") {
            event("ip-filter:read");
            return state.ipFilter ? { value: JSON.stringify(state.ipFilter) } : undefined;
          }
          return unsupported(`get:${createHash("sha256").update(normalized).digest("hex")}`);
        },
        run(...args: unknown[]) {
          if (normalized === "UPDATE cli_access_tokens SET last_used_at = ? WHERE id = ?") {
            event("access-token:usage-stamp");
            const row = rows.find(item => item.id === args[1]);
            if (!row || typeof args[0] !== "string") return unsupported("usage-stamp-arguments");
            row.last_used_at = args[0];
            return { changes: 1, lastInsertRowid: 0 };
          }
          if (normalized === "UPDATE api_keys SET last_used_at = @lastUsedAt WHERE id = @id") {
            event("key-usage-stamp");
            const params = args[0] as { id?: unknown; lastUsedAt?: unknown } | undefined;
            const row = apiKeys.find(item => item.id === params?.id);
            if (!row || typeof params?.lastUsedAt !== "string") return unsupported("key-stamp-arguments");
            row.last_used_at = params.lastUsedAt;
            return { changes: 1, lastInsertRowid: 0 };
          }
          if (normalized === "UPDATE api_keys SET key = ?, key_hash = ?, key_prefix = ? WHERE id = ?") {
            event("api-key:backfill");
            const row = apiKeys.find(item => item.id === args[3]);
            if (!row || typeof args[0] !== "string" || typeof args[1] !== "string" || typeof args[2] !== "string") return unsupported("key-backfill-arguments");
            row.key = args[0]; row.key_hash = args[1]; row.key_prefix = args[2];
            return { changes: 1, lastInsertRowid: 0 };
          }
          return unsupported(`run:${createHash("sha256").update(normalized).digest("hex")}`);
        },
        all(...args: unknown[]) {
          if (normalized === "PRAGMA table_info(compression_analytics)" || normalized.includes("FROM compression_analytics")) {
            event("compression:read");
            analyticsDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return analyticsDb.prepare(sql).all(...args as []);
          }
          if (normalized.startsWith("SELECT p.id, p.name, p.type, p.host, p.port, p.username, p.password, p.notes, p.family, a.position AS __pos, a.id AS __aid FROM proxy_assignments a JOIN proxy_registry p ON p.id = a.proxy_id WHERE a.scope = ? ")) {
            event("visibility:pool");
            visibilityDb ??= new DatabaseSync("/work/data/visibility.sqlite");
            return visibilityDb.prepare(sql).all(...args as []);
          }
          if ((normalized.startsWith("SELECT CASE WHEN requested_model = 'auto' THEN 'default'") || normalized.startsWith("SELECT provider, COUNT(*) as count FROM call_logs")) && normalized.includes("FROM call_logs WHERE (request_type IS NULL OR request_type <> 'upstream_http_attempt')")) {
            event("analytics:aggregate");
            analyticsDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return analyticsDb.prepare(sql).all();
          }
          if (/^SELECT id, state, skill_id, input_json, output_json, api_key_id, created_at, updated_at, completed_at FROM a2a_tasks(?: WHERE .*)? ORDER BY created_at DESC LIMIT @limit OFFSET @offset$/.test(normalized)) {
            event("history:read");
            historyDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            return historyDb.prepare(sql).all(...args as []);
          }
          if (normalized === "SELECT * FROM reasoning_routing_rules ORDER BY priority DESC, created_at ASC, id ASC") {
            event("reasoning:read");
            reasoningDb ??= new DatabaseSync("/work/data/metrics.sqlite");
            try { return reasoningDb.prepare(sql).all(); }
            catch (error) { event("reasoning:fault"); throw new Error("INGRESS_PRIVATE_REASONING_FAULT", { cause: error }); }
          }
          if (normalized === "PRAGMA table_info(api_keys)") { event("key-schema-read"); return API_KEY_COLUMN_FALLBACKS.map(column => ({ name: column.name })); }
          if (normalized === "SELECT key, value FROM key_value WHERE namespace = ?" && args[0] === "feature_flags") {
            event("feature-flag:list");
            if (state.failFeatureFlagRead) throw new Error("INGRESS_FEATURE_FLAG_BACKEND_ERROR");
            return Object.entries(state.featureFlags ?? {}).map(([key, value]) => ({ key, value }));
          }
          if (normalized === legacyKeyQuery || normalized === plaintextKeyQuery) {
            event("key-legacy-read");
            return apiKeys.filter(row => row.key_hash === null || row.key_hash === "" || (normalized === plaintextKeyQuery && typeof row.key === "string" && !row.key.startsWith("enc:v1:")));
          }
          return unsupported(`all:${createHash("sha256").update(normalized).digest("hex")}`);
        },
      };
    },
    exec(sql: string) {
      if (!/^ALTER TABLE compression_analytics ADD COLUMN [a-z_]+ (?:INTEGER(?: DEFAULT 0)?|REAL|TEXT)$/.test(sql)) return unsupported("exec");
      event("compression:schema");
      analyticsDb ??= new DatabaseSync("/work/data/metrics.sqlite");
      return analyticsDb.exec(sql);
    },
    pragma() { return unsupported("pragma"); },
    transaction() { return unsupported("transaction"); },
};
export function getDbInstance() { return db; }
