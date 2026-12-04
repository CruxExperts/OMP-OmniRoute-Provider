import path from "node:path";
import { createPinnedSettingsFixture } from "./pinned-settings.fixture.ts";
import { loadPinnedModule } from "./pinned-handler.fixture.ts";

export const SETTINGS_READ_PATHS = ["auto-disable-accounts", "combo-defaults", "thinking-budget", "system-prompt", "payload-rules"] as const;
export type SettingsRead = (typeof SETTINGS_READ_PATHS)[number];

/** Warm, disposable source handlers: no Next ingress or cold-start claim. */
export function createLocalSettingsReadsFixture() {
  const previousInitialPassword = process.env.INITIAL_PASSWORD;
  delete process.env.INITIAL_PASSWORD;
  const base = createPinnedSettingsFixture();
  const guard = base.authorization;
  const deny = () => { throw new Error("Unexpected settings read fixture boundary"); };
  let failStorage = false, dbRules: unknown = null, fileRules: unknown = null, fileReads = 0;
  const shared = loadPinnedModule("src/lib/db/settings/shared.ts", deny);
  const storage = loadPinnedModule("src/lib/db/settings.ts", specifier => {
    switch (specifier) {
      case "./core": return { getDbInstance: () => { if (failStorage) throw new Error("private database error"); return base.db; } };
      case "@/shared/constants/newConnectionProxy.mjs": return loadPinnedModule("src/shared/constants/newConnectionProxy.mjs", deny);
      case "@/shared/constants/bankedResetAutoApply": return loadPinnedModule("src/shared/constants/bankedResetAutoApply.ts", deny);
      case "./settings/shared": return shared;
      case "@omniroute/open-sse/config/providerModels.ts": return { PROVIDER_ID_TO_ALIAS: {} };
      case "./encryption": return { decrypt: (value: string) => value, encrypt: deny };
      case "@/shared/constants/bodySize": return { requestBodyLimitMbFromEnv: () => null };
      case "@/shared/constants/responsesPreviousResponseId": return { DEFAULT_RESPONSES_PREVIOUS_RESPONSE_ID_MODE: "off" };
      case "@/shared/constants/proxyBulkImport": return { PROXY_BULK_IMPORT_LIMIT_DEFAULT: 100 };
      case "./backup": case "@omniroute/open-sse/utils/proxyRefusalMemory.ts": case "@/shared/utils/featureFlags": case "./readCache": case "./proxies": case "@omniroute/open-sse/config/providerErrorRules.ts": case "@/lib/combos/steps": case "@/shared/utils/decodeUserinfo": case "./settings/noAuthProxyFallback": case "./settings/pricing": case "./settings/lkgp": case "./settings/cacheMetrics": return {};
      default: throw new Error(`Unexpected settings store import: ${specifier}`);
    }
  });
  const scope = loadPinnedModule("src/shared/utils/autoDisableBanned.ts", deny);
  const thinking = loadPinnedModule("open-sse/services/thinkingBudget.ts", specifier => {
    if (specifier === "@/lib/modelCapabilities" || specifier === "../utils/jsonSize.ts") return {};
    throw new Error(`Unexpected thinking import: ${specifier}`);
  });
  const system = loadPinnedModule("open-sse/services/systemPrompt.ts", deny);
  const payload = loadPinnedModule("open-sse/services/payloadRules.ts", specifier => {
    if (specifier === "node:path") return path;
    if (specifier === "node:fs/promises") return { stat: async () => { fileReads++; if (fileRules === null) throw Object.assign(new Error("fixture missing"), { code: "ENOENT" }); return { mtimeMs: 123 }; }, readFile: async () => JSON.stringify(fileRules) };
    if (specifier === "./wildcardRouter.ts") return {};
    if (specifier === "@/lib/db/readCache") return { getCachedSettings: async () => ({ payloadRules: dbRules }) };
    throw new Error(`Unexpected payload import: ${specifier}`);
  });
  const globals = globalThis as typeof globalThis & Record<string, unknown>;
  const keys = ["__omniroute_thinkingBudget_config__", "__omniroute_systemPrompt_config__"] as const;
  const saved = keys.map(key => ({ present: Object.hasOwn(globals, key), value: globals[key] }));
  for (const key of keys) delete globals[key];
  const modules: Record<string, unknown> = {
    "next/server": { NextResponse: { json: Response.json.bind(Response) } },
    "@/lib/api/requireManagementAuth": { requireManagementAuth: guard.requireManagementAuth },
    "@/lib/db/settings": storage, "@/shared/utils/autoDisableBanned": scope,
    "@omniroute/open-sse/services/thinkingBudget.ts": thinking,
    "@omniroute/open-sse/services/systemPrompt.ts": system,
    "@omniroute/open-sse/services/payloadRules.ts": payload,
    "@/shared/validation/schemas": {}, "@/shared/validation/helpers": {}, "@/shared/utils/freeModels": {},
  };
  const handlers = Object.fromEntries(SETTINGS_READ_PATHS.map(name => {
    const route = loadPinnedModule(`src/app/api/settings/${name}/route.ts`, specifier => {
      if (Object.hasOwn(modules, specifier)) return modules[specifier];
      throw new Error(`Unexpected ${name} import: ${specifier}`);
    });
    return [name, route.GET as (request: Request) => Promise<Response>];
  })) as Record<SettingsRead, (request: Request) => Promise<Response>>;
  return {
    db: base.db, thinking, system, payload,
    setStorageFailure(value: boolean) { failStorage = value; },
    setDbRules(value: unknown) { dbRules = value; }, setFileRules(value: unknown) { fileRules = value; },
    fileReads() { return fileReads; },
    async handle(name: SettingsRead, token?: string) {
      const request = new Request(`http://fixture.invalid/api/settings/${name}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      return guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, handlers[name]);
    },
    close() { for (let i=0; i<keys.length; i++) { const key=keys[i]!, value=saved[i]!; if (value.present) globals[key]=value.value; else delete globals[key]; } if (previousInitialPassword === undefined) delete process.env.INITIAL_PASSWORD; else process.env.INITIAL_PASSWORD = previousInitialPassword; base.close(); },
  };
}
