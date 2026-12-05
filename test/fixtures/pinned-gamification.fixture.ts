import * as crypto from "node:crypto";
import { posix } from "node:path";
import { Database } from "bun:sqlite";
import { loadPinnedModule, readPinnedSource, type PinnedExports } from "./pinned-handler.fixture.ts";

export const GAMIFICATION_OPERATIONS = [
  "GET /api/gamification/anomalies", "GET /api/gamification/badges", "GET /api/gamification/badges/earned",
  "GET /api/gamification/federation/leaderboard", "POST /api/gamification/federation/score",
  "GET /api/gamification/invite", "POST /api/gamification/invite", "DELETE /api/gamification/invite",
  "POST /api/gamification/invite/redeem", "GET /api/gamification/leaderboard", "GET /api/gamification/level",
  "POST /api/gamification/rotate", "GET /api/gamification/servers", "POST /api/gamification/servers",
  "DELETE /api/gamification/servers", "GET /api/gamification/transfer", "POST /api/gamification/transfer",
] as const;

/** Pinned handlers and domain SQL against disposable SQLite; auth and HTTP are separate boundaries. */
export function createPinnedGamificationFixture() {
  const db = new Database(":memory:");
  db.exec(readPinnedSource("src/lib/db/migrations/060_create_gamification.sql"));
  db.exec("CREATE TABLE key_value (namespace TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(namespace,key)); CREATE TABLE api_keys (id TEXT PRIMARY KEY, name TEXT);");
  const modules = new Map<string, PinnedExports>();
  const loading = new Set<string>();
  const deny = (name: string): never => { throw new Error(`Unapproved gamification fixture boundary: ${name}`); };
  const core = { getDbInstance: () => db, isBuildPhase: false, isCloud: false };
  const resolvePath = (parent: string, specifier: string) => {
    const path = specifier.startsWith("@/") ? `src/${specifier.slice(2)}`
      : specifier.startsWith("@omniroute/open-sse/") ? `open-sse/${specifier.slice("@omniroute/open-sse/".length)}`
      : specifier.startsWith(".") ? posix.normalize(posix.join(posix.dirname(parent), specifier)) : deny(specifier);
    return /\.[cm]?[jt]s$/.test(path) ? path : `${path}.ts`;
  };
  const load = (path: string): PinnedExports => {
    if (path === "src/lib/db/core.ts") return core;
    if (path === "open-sse/utils/error.ts") return { sanitizeErrorMessage: () => "fixture-sanitized-error" };
    if (path === "src/shared/utils/cors.ts") return { CORS_HEADERS: {}, handleCorsOptions: () => new Response(null, { status: 204 }) };
    if (path === "src/lib/api/requireManagementAuth.ts") return { requireManagementAuth: async (request: Request) => request.headers.get("authorization") === "Bearer fixture-manage" ? null : Response.json({ error: "denied" }, { status: 401 }) };
    if (!(path.startsWith("src/app/api/gamification/") || path.startsWith("src/lib/gamification/") || ["src/lib/db/gamification.ts", "src/lib/db/apiKeys/displayNames.ts", "open-sse/utils/errorSanitization.ts", "open-sse/utils/errorPathRedaction.ts", "open-sse/utils/credentialPatterns.ts", "open-sse/utils/providerSafety.ts"].includes(path))) deny(path);
    const cached = modules.get(path); if (cached) return cached;
    if (loading.has(path)) throw new Error(`Gamification source cycle: ${path}`);
    loading.add(path);
    try {
      const value = loadPinnedModule(path, specifier => {
        if (specifier === "node:crypto" || specifier === "crypto") return crypto;
        if (specifier === "next/server") return { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } };
        return load(resolvePath(path, specifier));
      });
      modules.set(path, value); return value;
    } finally { loading.delete(path); }
  };
  return {
    db,
    async request(method: "GET" | "POST" | "DELETE", path: string, options: { token?: string; body?: unknown; rawBody?: string } = {}) {
      const pathname = new URL(path, "http://127.0.0.1").pathname;
      if (!GAMIFICATION_OPERATIONS.includes(`${method} ${pathname}` as typeof GAMIFICATION_OPERATIONS[number])) deny(`${method} ${pathname}`);
      const handler = load(`src/app${pathname}/route.ts`)[method];
      if (typeof handler !== "function") throw new Error("Pinned handler unavailable");
      const body = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body));
      const request = new Request(`http://127.0.0.1${path}`, { method, headers: { ...(options.token ? { authorization: `Bearer ${options.token}` } : {}), ...(body === undefined ? {} : { "content-type": "application/json" }) }, ...(body === undefined ? {} : { body }) });
      const response = await handler(request) as Response;
      return { status: response.status, data: await response.json() as unknown };
    },
    close() { db.close(); },
  };
}
