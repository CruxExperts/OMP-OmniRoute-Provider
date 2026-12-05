import { Database } from "bun:sqlite";
import * as zod from "zod";
import { createPinnedManagementAuthorization, loadPinnedModule, readPinnedSource, type PinnedExports } from "./pinned-handler.fixture.ts";

/** Source handlers and migration against a disposable database, with explicit infrastructure edges. */
export class ModelsInboxFixture {
  readonly db = new Database(":memory:");
  readonly server: { readonly url: URL; stop(closeActiveConnections?: boolean): unknown };
  failDatabase = false;
  constructor() {
    this.db.exec(readPinnedSource("src/lib/db/migrations/241_seen_models.sql"));
    const seen = loadPinnedModule("src/lib/db/seenModels.ts", specifier => {
      if (specifier === "./core") return { getDbInstance: () => { if (this.failDatabase) throw new Error("fixture-private-storage-failure"); return this.db; } };
      throw new Error(`Unexpected seen-models import: ${specifier}`);
    });
    const inbox = loadPinnedModule("src/lib/newModelsInbox.ts", specifier => {
      if (specifier === "@/lib/db/seenModels") return seen;
      if (specifier === "@/lib/db/providers/nodes") return { getProviderNodeById: async () => { throw new Error("Node lookup is outside this fixture"); } };
      if (specifier === "@/shared/constants/providers") return { getProviderById: (id: string) => ({ name: `Fixture ${id}` }) };
      if (specifier === "@/lib/display/names") return { getProviderDisplayName: (id: string) => id };
      if (specifier === "@/shared/utils/compatibleProviderId") return { isCompatibleProviderConnectionId: () => false };
      if (specifier === "@/shared/utils/freeModels") return { isFreeModel: () => { throw new Error("Model sync classification is outside this fixture"); } };
      throw new Error(`Unexpected inbox import: ${specifier}`);
    });
    const leaf = (name: string) => loadPinnedModule(name, specifier => { throw new Error(`Unexpected ${name} import: ${specifier}`); });
    const flags = leaf("open-sse/utils/registeredFeatureFlag.ts");
    const safety = loadPinnedModule("open-sse/utils/providerSafety.ts", s => { if (s === "./registeredFeatureFlag.ts") return flags; throw new Error(`Unexpected safety import: ${s}`); });
    const paths = leaf("open-sse/utils/errorPathRedaction.ts"), credentials = leaf("open-sse/utils/credentialPatterns.ts");
    const sanitization = loadPinnedModule("open-sse/utils/errorSanitization.ts", s => {
      if (s === "./errorPathRedaction.ts") return paths;
      if (s === "./credentialPatterns.ts") return credentials;
      if (s === "./providerSafety.ts") return safety;
      throw new Error(`Unexpected sanitization import: ${s}`);
    });
    const errors = loadPinnedModule("src/lib/api/errorResponse.ts", s => {
      if (s === "crypto") return require("node:crypto");
      if (s === "@omniroute/open-sse/utils/errorSanitization.ts") return sanitization;
      throw new Error(`Unexpected error response import: ${s}`);
    });
    const auth = createPinnedManagementAuthorization({ isDashboardSession: token => token === "fixture-session", verifyAccessToken: token => {
      const scope = /^oma_live_fixture_(read|write|admin)$/.exec(token)?.[1];
      return scope ? { id: "fixture", name: "fixture", scope } : null;
    },
      validateApiKey: key => ["fixture-manage", "fixture-admin", "fixture-unscoped"].includes(key), getApiKeyMetadata: key => key === "fixture-manage" ? { id: "fixture", scopes: ["manage"] } : key === "fixture-admin" ? { id: "fixture", scopes: ["admin"] } : key === "fixture-unscoped" ? { id: "fixture", scopes: [] } : null });
    const modules: Record<string, PinnedExports | unknown> = {
      "next/server": { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } },
      "zod": zod, "@/lib/api/requireManagementAuth": { requireManagementAuth: (request: Request) => auth.requireManagementAuth(request) },
      "@/lib/api/errorResponse": errors, "@/lib/newModelsInbox": inbox, "@/lib/db/seenModels": seen,
    };
    const load = (name: string) => loadPinnedModule(name, specifier => { if (Object.hasOwn(modules, specifier)) return modules[specifier]; throw new Error(`Unexpected inbox route import: ${specifier}`); });
    const get = load("src/app/api/models/new/route.ts").GET as (request: Request) => Promise<Response>;
    const post = load("src/app/api/models/new/acknowledge/route.ts").POST as (request: Request) => Promise<Response>;
    this.server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: request => {
      const pathname = new URL(request.url).pathname;
      if (request.method === "GET" && pathname === "/api/models/new") return auth.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, get);
      if (request.method === "POST" && pathname === "/api/models/new/acknowledge") return auth.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, post);
      return new Response(null, { status: 404 });
    } });
  }
  insert(provider: string, id: string, time: string, free = false): void { this.db.prepare("INSERT INTO seen_models (provider, model_id, is_free, first_seen_at, acknowledged_at) VALUES (?, ?, ?, ?, NULL)").run(provider, id, Number(free), time); }
  rows(): unknown[] { return this.db.query("SELECT provider, model_id, is_free, first_seen_at, acknowledged_at FROM seen_models ORDER BY provider, model_id").all(); }
  request(path: string, init: RequestInit = {}): Promise<Response> { return fetch(new URL(path, this.server.url), init); }
  close(): void { this.server.stop(true); this.db.close(); }
}
