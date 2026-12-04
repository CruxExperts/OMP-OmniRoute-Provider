import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { createHash, createHmac, randomUUID } from "node:crypto";
import * as zod from "zod";
import { readSessionDetail, readSessions } from "../src/usage.ts";
import { loadExtractedPinnedDeclarations, loadPinnedLeaf, loadPinnedModule, readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";

test("current-key session commands use OmniRoute's scoped list and detail handlers", async () => {
  const db = new Database(":memory:");
  const id = "as_" + "a".repeat(32);
  const other = "as_" + "b".repeat(32);
  const unexpected = (specifier: string): never => { throw new Error(`Unexpected session fixture import: ${specifier}`); };
  const scopes = loadPinnedLeaf("src/shared/constants/selfServiceScopes.ts");
  const crypto = { createHash, createHmac, randomUUID };
  const fingerprints = loadPinnedModule("open-sse/utils/opaqueTokenFingerprint.ts", s => s === "node:crypto" ? crypto : unexpected(s));
  const store = loadPinnedModule("src/lib/db/agentSessions.ts", s => {
    if (s === "node:crypto") return crypto;
    if (s === "@omniroute/open-sse/utils/opaqueTokenFingerprint.ts") return fingerprints;
    return unexpected(s);
  });
  const builders = loadExtractedPinnedDeclarations(["src/lib/usage/apiKeySelfService.ts"],
    ["buildApiKeySelfServiceSessions", "buildApiKeySelfServiceSessionDetail"], s => {
      if (s === "@/shared/constants/selfServiceScopes") return scopes;
      if (s === "../db/core") return { getDbInstance: () => db };
      if (s === "../db/agentSessions") return store;
      return unexpected(s);
    }, 'import { hasSelfAccountQuotaScope, hasSelfUsageScope } from "@/shared/constants/selfServiceScopes";');
  function handler(path: string) {
    const route = loadPinnedModule(path, s => {
      if (s === "next/server") return { NextResponse: { json: Response.json.bind(Response) } };
      if (s === "zod") return zod;
      if (s === "@/lib/usage/apiKeySelfService") return builders;
      if (s === "@/shared/constants/selfServiceScopes") return scopes;
      if (s === "@/lib/db/apiKeys") return {
        validateApiKey: (key: string) => ["fixture", "limited"].includes(key),
        getApiKeyMetadata: (key: string) => ({ id: "current", scopes: key === "fixture" ? ["self:usage"] : [] }),
      };
      return unexpected(s);
    });
    return route.GET as (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>;
  }
  const list = handler("src/app/api/v1/me/sessions/route.ts");
  const detail = handler("src/app/api/v1/me/sessions/[id]/route.ts");
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch(request) {
    const path = new URL(request.url).pathname;
    const base = "/v1/me/sessions";
    const context = { params: Promise.resolve({ id: path.slice(base.length + 1) }) };
    if (path === base) return list(request, context);
    if (path.startsWith(base + "/")) return detail(request, context);
    return new Response(null, { status: 404 });
  } });
  try {
    db.exec(readPinnedSource("src/lib/db/migrations/234_agent_sessions.sql"));
    db.exec("CREATE TABLE usage_history(id INTEGER PRIMARY KEY, timestamp TEXT, provider TEXT, model TEXT, tokens_input INTEGER, tokens_output INTEGER, tokens_cache_read INTEGER, tokens_cache_creation INTEGER, tokens_reasoning INTEGER, latency_ms INTEGER, ttft_ms INTEGER, status TEXT, success INTEGER, connection_id TEXT, agent_session_id TEXT)");
    const insert = db.prepare("INSERT INTO agent_sessions(id, api_key_id, first_seen_at, last_seen_at, request_count) VALUES (?, ?, '2026-11-18T12:00:00Z', '2026-11-18T12:00:00Z', ?)");
    insert.run(id, "current", 1);
    insert.run(other, "other", 37);
    db.prepare("INSERT INTO usage_history(id,timestamp,tokens_input,tokens_output,latency_ms,success,agent_session_id) VALUES(1,'2026-11-18T12:00:00Z',7,2,40,1,?)").run(id);
    const binding = { endpoint: server.url.origin, credential: "fixture", generation: 1 };
    expect(await readSessions(binding, undefined)).toContain("total=1, showing=1");
    expect(await readSessions(binding, undefined, ["2"])).toContain("total=1, showing=0");
    expect(await readSessionDetail(binding, undefined, [id])).toContain("success, input=7, output=2, latency=40 ms");
    expect(await readSessionDetail(binding, undefined, [other])).toContain("no matching session");
    for (const credential of ["invalid", "limited"]) {
      expect(await readSessionDetail({ ...binding, credential }, undefined, [id])).toContain("not authorized");
    }
  } finally {
    server.stop(true);
    db.close();
  }
});
