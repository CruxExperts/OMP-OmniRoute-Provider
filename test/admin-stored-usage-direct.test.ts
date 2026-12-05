import { afterAll, expect, test } from "bun:test";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { BY_RUN_ID, usageContract, usageDescriptor } from "./fixtures/stored-usage.fixture.ts";
import { Database } from "bun:sqlite";
import { getOperation, projectResponse, type JsonSchema } from "../src/admin/registry.ts";
import { createPinnedManagementAuthorization, loadExtractedPinnedDeclarations, loadPinnedModule, readPinnedSource } from "./fixtures/pinned-handler.fixture.ts";


let qualifiedObservation: { before: unknown; after: unknown; result: { status: number; body: unknown } } | undefined;
afterAll(async () => {
  if (!qualifiedObservation) return;
  const id = BY_RUN_ID, testId = "test/admin-stored-usage-direct.test.ts", contract = usageContract(id);
  const binding = operationEvidenceBinding(id, contract), caseSha256 = testCaseSourceHash(testId), artifactPath = outcomeArtifactPath(id);
  await mkdir(resolve(process.cwd(), ".agents/state/omp-provider-release/qualification-observations"), { recursive: true, mode: 0o700 });
  await writeFile(resolve(process.cwd(), artifactPath), `${canonicalizeJson({ operationId: id, testId, caseSha256, binding, observation: qualifiedObservation })}\n`, { mode: 0o600 });
  testOutcomeHash(id, testId, caseSha256, binding, contract, artifactPath);
});

// These direct tests cover already-open SQLite and the pinned dispatch/handlers;
// they do not assert cold initialization, HTTP ingress, or release eligibility.
class StoredUsageFixture {
  readonly db = new Database(":memory:");
  readonly guard = createPinnedManagementAuthorization({
    isDashboardSession: () => false, verifyAccessToken: () => null,
    validateApiKey: key => key === "fixture-manage",
    getApiKeyMetadata: key => key === "fixture-manage" ? { id: "fixture", scopes: ["manage"] } : null,
  });
  readonly handlers: Record<string, (request: Request) => Promise<Response>> = {};
  failOpen = false;
  constructor() {
    const create = (path: string, table: string) => {
      const match = readPinnedSource(path).match(new RegExp(`CREATE TABLE(?: IF NOT EXISTS)? ${table} \\([\\s\\S]*?\\n\\);`));
      if (!match) throw new Error(`Missing pinned table DDL: ${table}`);
      this.db.exec(match[0]);
    };
    create("src/lib/db/migrations/025_call_logs_summary_storage.sql", "call_logs");
    this.db.exec(readPinnedSource("src/lib/db/migrations/109_call_logs_correlation_id.sql"));
    this.db.exec(readPinnedSource("src/lib/db/migrations/133_call_logs_session_tag.sql"));
    create("src/lib/db/migrations/182_request_cost_ledger_and_key_quota.sql", "request_cost_ledger");
    this.db.exec("ALTER TABLE request_cost_ledger ADD COLUMN usage_evidence TEXT");
    const unexpected = (specifier: string): never => { throw new Error(`Unexpected import: ${specifier}`); };
    const numeric = loadPinnedModule("open-sse/utils/numeric.ts", unexpected);
    const logical = loadPinnedModule("src/lib/db/logicalCallSql.ts", unexpected);
    const evidence = loadPinnedModule("open-sse/utils/usageEvidence.ts", unexpected);
    const stored = loadPinnedModule("src/lib/usage/storedUsageEvidence.ts", specifier => specifier === "./usageEvidence" ? evidence : unexpected(specifier));
    const getDbInstance = () => { if (this.failOpen) throw new Error("fixture-private-storage-error"); return this.db; };
    const logs = loadExtractedPinnedDeclarations(["src/lib/usage/usageHistory.ts"], ["getRecentLogs"], specifier => {
      if (specifier === "fixture:db") return { getDbInstance };
      if (specifier === "fixture:numeric") return numeric;
      return unexpected(specifier);
    }, 'import { getDbInstance } from "fixture:db"; import { toNumber } from "fixture:numeric";');
    const ledger = loadPinnedModule("src/lib/db/costLedger.ts", specifier => {
      if (specifier === "./core") return { getDbInstance };
      if (specifier === "./logicalCallSql") return logical;
      if (specifier === "../usage/storedUsageEvidence") return stored;
      if (specifier === "@/shared/utils/numeric") return numeric;
      return unexpected(specifier);
    });
    for (const name of ["logs", "request-logs", "by-run"]) {
      const route = loadPinnedModule(`src/app/api/usage/${name}/route.ts`, specifier => {
        if (specifier === "next/server") return { NextResponse: { json: Response.json.bind(Response) } };
        if (specifier === "@/lib/api/requireManagementAuth") return { requireManagementAuth: this.guard.requireManagementAuth };
        if (specifier === "@/lib/usageDb") return logs;
        if (specifier === "@/lib/db/costLedger") return ledger;
        // Error formatting is an isolated boundary; status and message remain observable.
        if (specifier === "@omniroute/open-sse/utils/error.ts") return { buildErrorBody: (_status: number, message: string) => ({ error: { message } }) };
        return unexpected(specifier);
      });
      this.handlers[name] = route.GET as (request: Request) => Promise<Response>;
    }
  }
  async handle(name: string, query = "", key = "fixture-manage") {
    const request = new Request(`http://fixture.invalid/api/usage/${name}${query}`, { headers: { authorization: `Bearer ${key}` } });
    return this.guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, forwarded => this.handlers[name]!(forwarded));
  }
  close() { this.db.close(); }
}

test("recent logs use pinned storage, limit, ordering and selected columns", async () => {
  const fixture = new StoredUsageFixture();
  try {
    for (const name of ["logs", "request-logs"]) {
      const denied = await fixture.handle(name, "", "bad-fixture-secret");
      expect([401, 403]).toContain(denied.status);
      expect(JSON.stringify(await denied.json())).not.toContain("bad-fixture-secret");
      expect(await (await fixture.handle(name)).json()).toEqual([]);
    }
    const insert = fixture.db.prepare("INSERT INTO call_logs(id,timestamp,model,provider,account,tokens_in,tokens_out,status,request_summary) VALUES (?,?,?,?,?,?,?,?,?)");
    for (let i = 0; i < 205; i++) insert.run(String(i), String(i).padStart(4, "0"), `model-${i}`, "alpha", "account", i, i + 1, 200, "private-payload-marker");
    fixture.db.prepare("UPDATE call_logs SET account = ? WHERE id = ?").run("fixture-sensitive-account", "204");
    const before = fixture.db.query("SELECT * FROM call_logs ORDER BY id").all();
    for (const name of ["logs", "request-logs"]) {
      const response = await fixture.handle(name, "?limit=1");
      expect(response.status).toBe(200);
      const rows = await response.json() as string[];
      expect(rows).toHaveLength(200);
      // The actual formatted line retains arbitrary stored strings. It is unsafe
      // to project or publish without a verified content-redaction strategy.
      expect(rows[0]?.includes("fixture-sensitive-account")).toBe(true);
      expect(rows[199]).toStartWith("0005 | model-5 | ");
      expect(JSON.stringify(rows)).not.toContain("private-payload-marker");
      fixture.failOpen = true;
      expect(await (await fixture.handle(name)).json()).toEqual([]);
      fixture.failOpen = false;
    }
    expect(fixture.db.query("SELECT * FROM call_logs ORDER BY id").all()).toEqual(before);
  } finally { fixture.close(); }
});

test("by-run validates and trims IDs, filters logical calls and joins exact priced requests", async () => {
  const fixture = new StoredUsageFixture();
  try {
    const denied = await fixture.handle("by-run", "?run_id=run", "bad-fixture-secret");
    expect([401, 403]).toContain(denied.status);
    expect(JSON.stringify(await denied.json())).not.toContain("bad-fixture-secret");
    for (const query of ["", "?run_id=%20%20", `?run_id=${"x".repeat(257)}`]) expect((await fixture.handle("by-run", query)).status).toBe(400);
    expect(await (await fixture.handle("by-run", `?run_id=${"x".repeat(256)}`)).json()).toEqual({ runId: "x".repeat(256), rows: [] });
    const call = fixture.db.prepare("INSERT INTO call_logs(id,timestamp,session_tag,correlation_id,request_type,request_summary) VALUES (?,?,?,?,?,?)");
    const cost = fixture.db.prepare("INSERT INTO request_cost_ledger(api_key_id,provider,model,amount_usd,timestamp,request_id) VALUES (?,?,?,?,?,?)");
    for (const [id, tag, type, timestamp] of [["old", "run", null, "2026-01-01"], ["new", "run", "chat", "2026-01-02"], ["wire", "run", "upstream_http_attempt", "2026-01-03"], ["other", "run/child", null, "2026-01-04"], ["unpriced", "run", null, "2026-01-05"]] as const) {
      call.run(id, timestamp, tag, id, type, "private-payload-marker");
      if (id !== "unpriced") cost.run("private-api-key", "provider", "model", id === "old" ? 0 : 2, timestamp, id);
    }
    const before = fixture.db.query("SELECT * FROM call_logs ORDER BY id").all();
    const response = await fixture.handle("by-run", "?run_id=%20run%20");
    expect(response.status).toBe(200);
    const body = await response.json() as { runId: string; rows: { requestId: string; amountUsd: number }[] };
    expect(body.runId).toBe("run");
    expect(body.rows.map(row => [row.requestId, row.amountUsd])).toEqual([["new", 2], ["old", 0]]);
    const projected = projectResponse(usageDescriptor(BY_RUN_ID), body);
    expect(projected).toEqual({ rows: [{ amountUsd: 2 }, { amountUsd: 0 }] });
    expect(JSON.stringify(body)).not.toContain("private-payload-marker");
    expect(JSON.stringify(body)).not.toContain("private-api-key");
    expect(fixture.db.query("SELECT * FROM call_logs ORDER BY id").all()).toEqual(before);
    fixture.failOpen = true;
    const failed = await fixture.handle("by-run", "?run_id=run");
    expect(failed.status).toBe(500);
    expect(JSON.stringify(await failed.json())).not.toContain("fixture-private-storage-error");
    qualifiedObservation = { before: { rows: before.length }, after: { rows: fixture.db.query("SELECT id FROM call_logs").all().length }, result: { status: response.status, body: projected } };
  } finally { fixture.close(); }
});
