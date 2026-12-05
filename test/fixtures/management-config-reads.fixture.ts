import { isIP } from "node:net";
import * as zod from "zod";
import { createPinnedSettingsFixture } from "./pinned-settings.fixture.ts";
import { loadPinnedModule } from "./pinned-handler.fixture.ts";

export const MANAGEMENT_CONFIG_READS = ["task-routing", "background-degradation", "cli-versions", "ip-filter", "tier-config"] as const;
export type ManagementConfigRead = typeof MANAGEMENT_CONFIG_READS[number];

/** Disposable, warm source handlers with a real authorization guard and in-memory SQLite. */
export function createManagementConfigReadsFixture() {
  const base = createPinnedSettingsFixture(), guard = base.authorization;
  const deny = (name: string): never => { throw new Error(`Unexpected fixture import: ${name}`); };
  const globals = globalThis as typeof globalThis & Record<string, unknown>;
  const keys = ["__omniroute_taskRouting_config__", "__omniroute_backgroundDegradation_config__"];
  const saved = keys.map(key => ({ present: Object.hasOwn(globals, key), value: globals[key] }));
  keys.forEach(key => { delete globals[key]; });
  const envNames = ["CLAUDE_CODE_CLIENT_VERSION", "CODEX_CLIENT_VERSION"] as const;
  const previousEnv = envNames.map(key => process.env[key]);
  envNames.forEach(key => { delete process.env[key]; });
  let dbFailure = false, getterFailure: ManagementConfigRead | null = null;
  const database = { getDbInstance: () => { if (dbFailure) throw new Error("fixture database failure"); return base.db; } };
  const task = loadPinnedModule("open-sse/services/taskAwareRouter.ts", deny);
  const background = loadPinnedModule("open-sse/services/backgroundTaskDetector.ts", deny);
  const ip = loadPinnedModule("open-sse/services/ipFilter.ts", name => name === "node:net" ? { isIP } : name === "../../src/lib/db/core.ts" ? database : deny(name));
  const versions = loadPinnedModule("open-sse/config/cliVersions.ts", deny);
  const codexConstants = loadPinnedModule("src/shared/constants/codexClient.ts", deny);
  const noauth = loadPinnedModule("src/shared/constants/providers/noauth.ts", deny);
  const tierTypes = loadPinnedModule("open-sse/services/tierTypes.ts", deny);
  const tierConfig = loadPinnedModule("open-sse/services/tierConfig.ts", name => {
    if (name === "zod") return zod;
    if (name === "./tierTypes") return tierTypes;
    if (name === "@/shared/constants/providers") return noauth;
    return deny(name);
  });
  const tierDb = loadPinnedModule("src/lib/db/tierConfig.ts", name => {
    if (name === "./core") return database;
    if (name === "../../../open-sse/services/tierConfig") return tierConfig;
    if (name === "@omniroute/open-sse/utils/logger") return { defaultLogger: { warn() {} } };
    return deny(name);
  });
  (tierDb.initTierConfigTable as () => void)();
  const refreshBoundary = { canStartBackgroundRefresh: () => false, BACKGROUND_REFRESH_RETRY_AFTER_FAILURE_MS: 900000 };
  const claude = loadPinnedModule("src/shared/constants/claudeCodeClient.ts", name => name === "../utils/backgroundRefresh" ? refreshBoundary : name === "@omniroute/open-sse/config/cliVersions.ts" ? versions : deny(name));
  const codex = loadPinnedModule("open-sse/config/codexClient.ts", name => name === "zod" ? zod : name === "@/shared/utils/backgroundRefresh" ? refreshBoundary : name === "@/shared/constants/codexClient" ? codexConstants : name === "./cliVersions.ts" ? versions : deny(name));
  const wrap = (name: ManagementConfigRead, module: Record<string, unknown>, getter: string) => ({ ...module, [getter]: (...args: unknown[]) => {
    if (getterFailure === name) throw new Error("fixture getter failure");
    return (module[getter] as (...args: unknown[]) => unknown)(...args);
  } });
  const modules: Record<string, unknown> = {
    "next/server": { NextResponse: { json: Response.json.bind(Response) } }, zod,
    "@/lib/api/requireManagementAuth": { requireManagementAuth: guard.requireManagementAuth },
    "@omniroute/open-sse/services/taskAwareRouter.ts": wrap("task-routing", task, "getTaskRoutingConfig"),
    "@omniroute/open-sse/services/backgroundTaskDetector.ts": wrap("background-degradation", background, "getBackgroundDegradationConfig"),
    "@omniroute/open-sse/services/ipFilter.ts": wrap("ip-filter", ip, "getIPFilterConfig"),
    "@omniroute/open-sse/config/cliVersions.ts": wrap("cli-versions", versions, "getCliVersionOverrides"),
    "@/shared/constants/claudeCodeClient": claude, "@omniroute/open-sse/config/codexClient.ts": codex,
    "@/lib/db/tierConfig": tierDb,
    "@/lib/db/settings": {}, "@/shared/validation/schemas": {}, "@/shared/validation/helpers": {},
    "@/shared/utils/freeModels": {}, "@omniroute/open-sse/services/tierResolver": {}, "@omniroute/open-sse/utils/error": {},
  };
  const handlers = Object.fromEntries(MANAGEMENT_CONFIG_READS.map(name => {
    const route = loadPinnedModule(`src/app/api/settings/${name}/route.ts`, specifier => Object.hasOwn(modules, specifier) ? modules[specifier] : deny(specifier));
    return [name, route.GET as (request: Request) => Promise<Response>];
  })) as Record<ManagementConfigRead, (request: Request) => Promise<Response>>;
  return {
    db: base.db, task, background, ip, versions, tierConfig,
    setDbFailure(value: boolean) { dbFailure = value; },
    setGetterFailure(value: ManagementConfigRead | null) { getterFailure = value; },
    async handle(name: ManagementConfigRead, token?: string) {
      const request = new Request(`http://fixture.invalid/api/settings/${name}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
      return guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, handlers[name]);
    },
    close() {
      keys.forEach((key, index) => { const old = saved[index]!; if (old.present) globals[key] = old.value; else delete globals[key]; });
      envNames.forEach((key, index) => { const old = previousEnv[index]; if (old === undefined) delete process.env[key]; else process.env[key] = old; });
      base.close();
    },
  };
}
