import { loadExtractedPinnedDeclarations, loadPinnedModule } from "./pinned-handler.fixture.ts";
/** Pinned handler guard with disposable settings/session/key backends. */
export function compressionSourceAuth() {
  const deny = (name: string): never => { throw Error(`Unexpected compression auth import: ${name}`); };
  const extract = loadExtractedPinnedDeclarations(["src/sse/services/auth.ts", "src/sse/services/headerReader.ts", "src/sse/services/googApiKeyAuth.ts"], ["extractApiKey", "readNonEmptyUrlToken", "readHeaderValue", "extractGoogApiKeyHeader"], deny);
  const publicRoutes = loadPinnedModule("src/shared/constants/publicApiRoutes.ts", deny);
  const scopes = loadPinnedModule("src/shared/constants/managementScopes.ts", deny);
  const keys = { validateApiKey: (key: string) => ["fixture-manage", "fixture-admin", "fixture-unscoped"].includes(key), getApiKeyMetadata: (key: string) => ({ scopes: key === "fixture-manage" ? ["manage"] : key === "fixture-admin" ? ["admin"] : [] }) };
  const modules: Record<string, unknown> = {
    "@/lib/auth/bootstrapToken": {}, "@/lib/db/readCache": { getCachedSettings: async () => ({ requireLogin: true, password: "fixture-password", setupComplete: true }) },
    "@/server/authz/headers": {}, "@/server/authz/peerStamp": {}, "@/server/authz/routeGuard": {}, "@/shared/constants/publicApiRoutes": publicRoutes,
    "@/shared/utils/dashboardSessionToken": { DASHBOARD_SESSION_COOKIE: "auth_token", verifyDashboardSessionToken: async (token: string) => token === "fixture-session" ? { authenticated: true } : null },
    "@/sse/services/auth": extract, "@/lib/db/apiKeys": keys, "@/shared/constants/managementScopes": scopes,
    "next/headers": { cookies: async () => ({ get: () => undefined }) },
  };
  const module = loadPinnedModule("src/shared/utils/apiAuth.ts", name => Object.hasOwn(modules, name) ? modules[name] : deny(name));
  return module.isAuthenticated as (request: Request) => Promise<boolean>;
}
