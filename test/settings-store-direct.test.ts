import { afterAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "../scripts/generate-contracts.ts";
import type { OperationSourceContract } from "../src/admin/eligibility.ts";
import { canonicalizeJson, getOperation, projectResponse } from "../src/admin/registry.ts";
import { settingsStoreContract } from "../src/admin/source-settings-store-contracts.ts";
import { SETTINGS_STORE_IDENTITIES } from "../src/admin/source-settings-store-reads.ts";
import { loadPinnedModule } from "./fixtures/pinned-handler.fixture.ts";

const observations = new Map<string, unknown>();
const ids = Object.keys(SETTINGS_STORE_IDENTITIES);

afterAll(async () => {
  if (observations.size !== ids.length) return;
  const testId = "test/settings-store-direct.test.ts";
  const caseSha256 = testCaseSourceHash(testId);
  for (const id of ids) {
    const contract = settingsStoreContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const binding = operationEvidenceBinding(id, contract);
    const path = outcomeArtifactPath(id);
    await mkdir(resolve(path, ".."), { recursive: true, mode: 0o700 });
    await writeFile(resolve(path), `${canonicalizeJson({operationId:id, testId, caseSha256, binding, observation:observations.get(id)})}\n`, { mode: 0o600 });
    testOutcomeHash(id, testId, caseSha256, binding, contract, path);
  }
});

test("pinned settings handlers read isolated synthetic rows and respect the guard", async () => {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const synthetic = { memoryEnabled:true, qdrantEnabled:true, qdrantApiKey:"fixture-private-key", quotaStore:{driver:"redis",redisUrl:"redis://fixture-private-secret@fixture"} };
  const insert = db.prepare("INSERT INTO settings (key,value) VALUES (?,?)");
  for (const [key,value] of Object.entries(synthetic)) insert.run(key,JSON.stringify(value));
  const readSettings = async () => Object.fromEntries((db.query("SELECT key,value FROM settings").all() as {key:string;value:string}[]).map(row => [row.key,JSON.parse(row.value)]));
  const authenticated = (request: Request) => request.headers.get("authorization") === "Bearer fixture-session";
  const moduleFor = (specifier: string): Record<string, unknown> => {
    if (specifier === "next/server") return { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body,init) } };
    if (specifier === "@/lib/db/settings") return { getSettings: readSettings, updateSettings: () => { throw Error("Unexpected write"); } };
    if (specifier === "@/shared/utils/apiAuth") return { isAuthenticated: authenticated };
    if (specifier === "@/lib/api/requireManagementAuth") return { requireManagementAuth: async (request: Request) => authenticated(request) ? null : Response.json({error:"unauthorized"},{status:401}) };
    if (specifier === "@/lib/memory/settings") return { normalizeMemorySettings: (value: typeof synthetic) => ({enabled:value.memoryEnabled}), invalidateMemorySettingsCache:()=>{}, toMemorySettingsUpdates:()=>({}) };
    if (specifier === "@/lib/memory/qdrant") return { normalizeQdrantConfig: (value: typeof synthetic) => ({enabled:value.qdrantEnabled,apiKey:value.qdrantApiKey,host:"fixture-private-host",port:1,collection:"fixture",embeddingModel:"fixture",quantization:"fixture"}), getQdrantConfig:()=>({}) };
    if (specifier === "@omniroute/open-sse/utils/error.ts" || specifier === "@omniroute/open-sse/utils/error") return {sanitizeErrorMessage:()=>"fixture-error",buildErrorBody:()=>({error:"fixture-error"})};
    if (specifier === "@/shared/validation/helpers") return {isValidationFailure:()=>false,validateBody:()=>({})};
    if (specifier === "@/shared/schemas/memory") return {MemorySettingsExtendedSchema:{}};
    if (specifier === "@/shared/schemas/qdrant") return {QdrantSettingsUpdateSchema:{}};
    if (specifier === "@/shared/schemas/quota") return {QuotaStoreSettingsSchema:{}};
    if (specifier === "@/lib/compliance/index") return {logAuditEvent:()=>{},getAuditRequestContext:()=>({})};
    if (specifier === "@/lib/quota/QuotaStore") return {resetQuotaStoreSingleton:()=>{}};
    throw Error(`Unexpected pinned fixture dependency: ${specifier}`);
  };
  try {
    for (const id of ids) {
      const name = id.slice("GET /api/settings/".length);
      const route = loadPinnedModule(`src/app/api/settings/${name}/route.ts`,moduleFor);
      if (typeof route.GET !== "function") throw Error("Missing handler");
      const snapshot = () => JSON.stringify(db.query("SELECT key,value FROM settings ORDER BY key").all());
      const before = snapshot();
      const denied = await route.GET(new Request(`http://fixture.invalid/api/settings/${name}`)) as Response;
      expect(denied.status).toBe(401);
      expect(snapshot()).toBe(before);
      const response = await route.GET(new Request(`http://fixture.invalid/api/settings/${name}`,{headers:{authorization:"Bearer fixture-session"}})) as Response;
      expect(response.status).toBe(200);
      const source = getOperation(id);
      if (!source) throw Error("Missing operation");
      const contract = settingsStoreContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
      const body = projectResponse({...source,...contract}, await response.json());
      const after = snapshot();
      expect(after).toBe(before);
      expect(JSON.stringify(body)).not.toContain("fixture-private");
      observations.set(id,{before:{rowsUnchanged:true,deniedStatus:denied.status},after:{rowsUnchanged:true},result:{status:response.status,body}});
    }
  } finally { db.close(); }
});
