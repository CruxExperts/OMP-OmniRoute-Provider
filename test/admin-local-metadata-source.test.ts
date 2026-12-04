import { expect, test } from "bun:test";
import { sourceGraph } from "./fixtures/local-metadata-graph.fixture.ts";
import { createPinnedManagementAuthorization } from "./fixtures/pinned-handler.fixture.ts";
import { getOperation, projectResponse, type JsonSchema } from "../src/admin/registry.ts";
import { CompressionAnalyticsFixture } from "./fixtures/compression-analytics.fixture.ts";

const json = { NextResponse: { json: Response.json.bind(Response) } };

test("pinned default pricing returns its real constant and a bounded error", async () => {
  let fail = false;
  const load = sourceGraph({ "next/server": { NextResponse: { json: (value: unknown, init?: ResponseInit) => {
    if (fail) { fail = false; throw Error("private fixture failure"); }
    return Response.json(value, init);
  } } } });
  const route = load("src/app/api/pricing/defaults/route.ts") as { GET(): Promise<Response> };
  const data = load("src/shared/constants/pricing.ts");
  const response = await route.GET();
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body).toEqual((data.getDefaultPricing as () => unknown)());
  const numeric: JsonSchema = { type: "number" };
  const fields = { input: numeric, output: numeric, cached: numeric, reasoning: numeric, cache_creation: numeric };
  const model: JsonSchema = { type: "object", properties: { ...fields, long_context: { type: "object", properties: { ...fields, threshold: numeric, inclusive: { type: "boolean" } }, additionalProperties: false } }, additionalProperties: false };
  const models: JsonSchema = { type: "object", "x-key-role": "identifier", additionalProperties: model };
  const providers: JsonSchema = { type: "object", "x-key-role": "identifier", additionalProperties: models };
  const descriptor = getOperation("GET /api/pricing/defaults");
  if (!descriptor) throw new Error("Pricing operation missing");
  expect(projectResponse({ ...descriptor, response: { ...descriptor.response, schema: providers }, streaming: { mode: "json", framing: "application/json" } }, body)).toEqual(body);
  fail = true;
  const failure = await route.GET();
  expect(failure.status).toBe(500);
  expect(await failure.json()).toEqual({ error: "Failed to fetch default pricing" });
});

test("pinned tags handler returns the exact source model list and CORS methods", async () => {
  const load = sourceGraph({ "@/server/cors/origins": { credentialRejectionCorsHeaders: () => ({}) } });
  const route = load("src/app/api/tags/route.ts") as { GET(): Promise<Response>; OPTIONS(): Promise<Response> };
  const expected = load("open-sse/config/ollamaModels.ts").ollamaModels;
  const response = await route.GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/json");
  expect(response.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, DELETE, PATCH, OPTIONS");
  expect(await response.json()).toEqual(expected);
  expect((await route.OPTIONS()).status).toBe(200);
});

test("pinned compression rules and alias share source metadata and enforce the route guard", async () => {
  const guard = createPinnedManagementAuthorization({ isDashboardSession: token => token === "fixture-session", verifyAccessToken: () => null, validateApiKey: () => false, getApiKeyMetadata: () => null });
  let unexpectedRuleLoad = 0;
  const load = sourceGraph({ "next/server": json, "@/lib/api/requireManagementAuth": { requireManagementAuth: guard.requireManagementAuth }, "./ruleLoader.ts": { loadAllRulesForLanguage: () => { unexpectedRuleLoad++; return []; } } });
  const primary = load("src/app/api/compression/rules/route.ts") as { GET(request: Request): Promise<Response> };
  const alias = load("src/app/api/settings/compression/rules/route.ts") as { GET(request: Request): Promise<Response> };
  expect(alias.GET).toBe(primary.GET);
  const request = new Request("http://fixture.invalid/api/compression/rules");
  const denied = await guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, forwarded => primary.GET(forwarded));
  expect(denied.status).toBe(401);
  const session = new Request(request, { headers: { cookie: "auth_token=fixture-session" } });
  const allowed = await guard.dispatch(session, { centralAuthRequired: true, handlerAuthRequired: true }, forwarded => alias.GET(forwarded));
  expect(allowed.status).toBe(200);
  const body = await allowed.json() as { rules: unknown[] };
  const rules = load("open-sse/services/compression/cavemanRules.ts");
  expect(body.rules).toEqual((rules.getCavemanRuleMetadata as () => unknown[])());
  expect(body.rules.length).toBeGreaterThan(0);
  expect(unexpectedRuleLoad).toBe(0);
});

test("pinned context analytics alias reexports the database-backed handler", async () => {
  const fixture = new CompressionAnalyticsFixture();
  try {
    const load = sourceGraph({ "@/app/api/analytics/compression/route": { GET: fixture.handler } });
    const alias = load("src/app/api/context/analytics/route.ts") as { GET(request: Request): Promise<Response> };
    expect(alias.GET).toBe(fixture.handler);
    expect((await fixture.handle()).status).toBe(401);
    expect((await fixture.handle("session", "?since=all")).status).toBe(200);
    fixture.failDb = true;
    const failed = await fixture.handle("session");
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "Internal server error" });
  } finally { fixture.close(); }
});

test("pinned Codex guide handler reads its configured asset and masks missing-file errors", async () => {
  let missing = false;
  let requested = "";
  const load = sourceGraph({ "next/server": json, "fs/promises": { readFile: async (path: string, encoding: string) => {
    requested = path;
    expect(encoding).toBe("utf-8");
    if (missing) throw Error("private fixture error");
    return "fixture guide content";
  } }, path: { join: (...parts: string[]) => parts.join("/") } });
  const route = load("src/app/api/docs/codex-cli/route.ts") as { GET(): Promise<Response> };
  const response = await route.GET();
  expect(response.status).toBe(200);
  expect(requested.endsWith("/docs/guides/CODEX-CLI-CONFIGURATION.md")).toBe(true);
  expect(await response.json()).toEqual({ content: "fixture guide content" });
  missing = true;
  const failure = await route.GET();
  expect(failure.status).toBe(404);
  expect(await failure.json()).toEqual({ error: "Guide not found" });
});

test("pinned web-session contract exposes source metadata only after the management guard", async () => {
  const guard = createPinnedManagementAuthorization({ isDashboardSession: token => token === "fixture-session", verifyAccessToken: () => null, validateApiKey: () => false, getApiKeyMetadata: () => null });
  const load = sourceGraph({ "next/server": json, "@/lib/api/requireManagementAuth": { requireManagementAuth: guard.requireManagementAuth } });
  const route = load("src/app/api/providers/web-session-contract/route.ts") as { GET(request: Request): Promise<Response> };
  const request = new Request("http://fixture.invalid/api/providers/web-session-contract");
  expect((await guard.dispatch(request, { centralAuthRequired: true, handlerAuthRequired: true }, forwarded => route.GET(forwarded))).status).toBe(401);
  const authorized = new Request(request, { headers: { cookie: "auth_token=fixture-session" } });
  const response = await guard.dispatch(authorized, { centralAuthRequired: true, handlerAuthRequired: true }, forwarded => route.GET(forwarded));
  expect(response.status).toBe(200);
  const body = await response.json() as { version: number; providers: unknown[] };
  expect(body).toEqual((load("src/lib/providers/webSessionContract.ts").buildWebSessionContract as () => { version: number; providers: unknown[] })());
  expect(body.version).toBe(1);
  expect(body.providers.length).toBeGreaterThan(0);
});
