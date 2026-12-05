/** Execute the pinned route modules against a disposable synthetic catalogue. */
import { Database } from "bun:sqlite";
import { loadPinnedModule } from "./pinned-handler.fixture.ts";

export function createDiscoveryCatalogFixture() {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE fixture_store (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const put = db.prepare("INSERT OR REPLACE INTO fixture_store (key,value) VALUES (?,?)");
  const read = db.prepare("SELECT value FROM fixture_store WHERE key = ?");
  const faults = new Set<string>();
  let reads = 0;
  const get = (name: string): unknown => {
    reads++;
    if (faults.has(name)) throw Error("fixture-private-storage-fault");
    const row = read.get(name) as { value: string } | null;
    return row ? JSON.parse(row.value) : null;
  };
  const requireManagementAuth = async (request: Request) => request.headers.get("authorization") === "Bearer fixture-session"
    ? null : Response.json({ error:"unauthorized" }, {status:401});
  const diagnostic = () => ({ "X-Model-Catalog-Version": "fixture-version" });
  const guard = () => { throw Error("Unobserved discovery branch"); };
  const dependencies = (specifier: string): Record<string, unknown> => {
    if (specifier === "next/server") return { NextResponse:{ json:(body:unknown, init?:ResponseInit) => Response.json(body,init) } };
    if (specifier === "@/lib/api/requireManagementAuth") return { requireManagementAuth };
    if (specifier === "@/models") return { getModelAliases:()=>get("aliases"), setModelAlias:guard, deleteModelAlias:guard, isCloudEnabled:guard };
    if (specifier === "@/lib/modelMetadataRegistry") return { INTERNAL_PROXY_ERROR:"INTERNAL_PROXY_ERROR", getCatalogDiagnosticsHeaders:diagnostic, resolveModelAliasLookup:guard };
    if (specifier === "@/app/api/v1/models/catalog") return { getUnifiedModelsResponse:async () => faults.has("catalog-status") ? Response.json({error:"fixture-private-upstream"},{status:503}) : Response.json({data:get("catalog")}) };
    if (specifier === "@/shared/constants/providers") return { AI_PROVIDERS:{ fixture:{name:"Fixture"} }, isOpenAICompatibleProvider:guard, isAnthropicCompatibleProvider:guard };
    if (specifier === "@/lib/db/models") return {
      getCustomModels: (provider:string) => { const all = get("custom") as Record<string,unknown>; return all[provider] ?? []; },
      getAllCustomModels:()=>get("custom"), getAllSyncedAvailableModels:()=>get("synced"),
      getModelCompatOverrides:()=>[], getHiddenModelsByProvider:()=>new Map(),
    };
    if (specifier === "@/lib/db/settings") return { getPricing:()=>get("pricing") };
    if (specifier === "@/lib/providerNodePrefixes") return { getProviderPrefixIndex:() => { if (faults.has("prefix")) throw Error("fixture-private-storage-fault"); return {nodeToPrefix:new Map(),prefixToNode:new Map(),eligibleNodeIds:new Set(),compatibleNodeIds:new Set()}; } };
    if (specifier === "@omniroute/open-sse/config/providerRegistry.ts") return { REGISTRY:{} };
    if (specifier === "@/lib/providerModels/outputTokenOverrides") return { listProviderOutputOverrides:()=>[] };
    if (specifier === "@/lib/db/modelContextOverrides") return { getModelContextOverrideRecord:()=>null, listModelContextOverrides:()=>[] };
    if (specifier === "@/lib/providerModels/endpointAdapterAvailability") return { getRegisteredEndpointAdapterStatuses:()=>({}) };
    if (specifier === "@/shared/utils/modelVisibility") return { isHiddenForModality:()=>false };
    if (specifier === "@omniroute/open-sse/utils/error" || specifier === "@omniroute/open-sse/utils/error.ts") return { sanitizeErrorMessage:()=>"fixture-sanitized" };
    if (specifier === "@/lib/db/readCache") return { getCachedProviderNodes:guard };
    if (specifier === "@/lib/modelCatalogVisibility") return { createCatalogVisibilityAnnotator:guard };
    if (specifier === "@/shared/utils/machineId") return { getConsistentMachineId:guard };
    if (specifier === "@/lib/cloudSync") return { syncToCloud:guard };
    if (specifier === "@/shared/validation/helpers") return { isValidationFailure:guard, validateBody:guard };
    if (specifier === "@/shared/validation/schemas") return { cloudModelAliasUpdateSchema:{}, providerModelMutationSchema:{} };
    if (["@/lib/providerModels/visionOverrides", "@/lib/db/models/compat", "@/lib/providerModels/managedAvailableModels", "@/lib/providerModels/modelIdNormalization"].includes(specifier)) return {};
    throw Error(`Unexpected pinned discovery dependency: ${specifier}`);
  };
  const handlers = new Map<string, (...args: unknown[]) => Promise<Response>>();
  return {
    put(name: string, value: unknown) { put.run(name, JSON.stringify(value)); },
    fault(name: string, enabled: boolean) { if (enabled) faults.add(name); else faults.delete(name); },
    snapshot() { return JSON.stringify(db.query("SELECT key,value FROM fixture_store ORDER BY key").all()); },
    reads() { return reads; },
    async request(path: string, authorized = true) {
      const pathname = new URL(path, "http://fixture.invalid").pathname;
      let handler = handlers.get(pathname);
      if (!handler) {
        const loaded = loadPinnedModule(`src/app${pathname}/route.ts`, dependencies);
        if (typeof loaded.GET !== "function") throw Error("Missing pinned GET handler");
        handler = loaded.GET as (...args: unknown[]) => Promise<Response>;
        handlers.set(pathname, handler);
      }
      const request = new Request(`http://fixture.invalid${path}`, { headers: authorized ? { authorization:"Bearer fixture-session" } : {} });
      const response = await handler(request);
      return {status:response.status,body:await response.json() as unknown};
    },
    close() { db.close(); },
  };
}
