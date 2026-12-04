import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { verifyDescriptor } from "../scripts/verify-contracts.ts";
import { retiredContextComboMethod } from "../scripts/generate-contracts.ts";
import { readRouteSources, resolveQualificationSource } from "../scripts/route-source-store.ts";

const root = resolve(import.meta.dir, "..");
const sourceRoot = process.env.OMNIROUTE_PINNED_SOURCE_ROOT ?? resolveQualificationSource(root).root;
const manifest = readRouteSources(resolve(root, "provenance/route-sources.json")) as unknown as { sourceCorpus: { files: { path: string; bytes: number; sha256: string; gitBlobSha: string }[] }; routeFiles: Record<string, unknown>[] };
function load(path: string, requireDependency: (name: string) => unknown): Record<string, unknown> {
  const receipt = manifest.sourceCorpus.files.find(item => item.path === path);
  if (!receipt) throw new Error(`Missing source receipt: ${path}`);
  const bytes = readFileSync(resolve(sourceRoot, path));
  if (bytes.length !== receipt.bytes || createHash("sha256").update(bytes).digest("hex") !== receipt.sha256 || createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])).digest("hex") !== receipt.gitBlobSha) throw new Error(`Pinned source drift: ${path}`);
  const compiled = ts.transpileModule(bytes.toString("utf8"), { fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} as Record<string, unknown> };
  new Function("require", "module", "exports", compiled)(requireDependency, module, module.exports);
  return module.exports;
}
const unexpected = (name: string): never => { throw new Error(`Unexpected dependency: ${name}`); };

test("retirement is limited to exact pinned methods and source identity", () => {
  const route = manifest.routeFiles.find(candidate => candidate.sourceFile === "src/app/api/context/combos/default/route.ts")!;
  for (const method of ["PUT", "POST"]) expect(retiredContextComboMethod(route, method)).toContain("after management authorization");
  for (const method of ["GET", "DELETE", "OPTIONS"]) expect(retiredContextComboMethod(route, method)).toBeUndefined();
  for (const changed of [{ sha256: "0".repeat(64) }, { gitBlobSha: "0".repeat(40) }, { sourceFile: "src/app/api/other/route.ts" }, { routeTemplate: "/api/other" }]) {
    expect(retiredContextComboMethod({ ...route, ...changed }, "PUT")).toBeUndefined();
  }
});

test("contract verifier applies only the reviewed method and source retirement", () => {
  const route = manifest.routeFiles.find(candidate => candidate.sourceFile === "src/app/api/context/combos/default/route.ts")!;
  const pin = { repository: "fixture", tag: "fixture", commit: "fixture", releaseId: 1, archiveUrl: "fixture", archiveSha256: "fixture", packageGitBlobSha: "fixture" };
  const verify = (method: string, sourceRoute: Record<string, unknown>, reason: string) => {
    const path = "/api/context/combos/default", sourceFile = String(sourceRoute.sourceFile);
    const source = { file: sourceFile, sha256: sourceRoute.sha256, gitBlobSha: sourceRoute.gitBlobSha };
    const operation = { operationId: `${method} ${path}`, method, pathTemplate: path, source, coverage: { status: "non-invokable", adapterId: null, reason } };
    verifyDescriptor(operation, new Map([[`${method} ${path} ${sourceFile}`, sourceRoute]]), pin, new Map());
  };
  const reason = retiredContextComboMethod(route, "PUT")!;
  for (const method of ["PUT", "POST"]) expect(() => verify(method, route, reason)).not.toThrow();
  expect(() => verify("GET", route, reason)).toThrow("non-invokable reason drift");
  for (const changed of [{ sha256: "0".repeat(64) }, { gitBlobSha: "0".repeat(40) }, { sourceFile: "src/app/api/other/route.ts" }, { routeTemplate: "/api/other" }]) {
    expect(() => verify("PUT", { ...route, ...changed }, reason)).toThrow("non-invokable reason drift");
  }
  expect(() => verify("PUT", route, "arbitrary exclusion")).toThrow("non-invokable reason drift");
});

test("pinned PUT and POST require management auth before a fixed 410 without touching settings", async () => {
  const scopes = load("src/shared/constants/managementScopes.ts", unexpected);
  const auth = load("src/lib/api/requireManagementAuth.ts", name => {
    if (name === "@/shared/constants/managementScopes") return scopes;
    if (name === "@/shared/utils/apiAuth") return { isAuthRequired: async () => true, isDashboardSessionAuthenticated: async () => false };
    if (name === "@/lib/api/errorResponse") return { createErrorResponse: ({ status }: { status: number }) => Response.json({ error: "denied" }, { status }) };
    if (name === "@/sse/services/auth") return { extractApiKey: (request: Request) => request.headers.get("authorization")?.replace(/^Bearer /, ""), isValidApiKey: async (key: string) => key === "fixture-manage" };
    if (name === "@/lib/db/apiKeys") return { getApiKeyMetadata: async () => ({ scopes: ["manage"] }) };
    if (name === "@/lib/middleware/cliTokenAuth") return { isCliTokenAuthValid: async () => false };
    if (name === "@/server/authz/accessTokenAuth") return { evaluateAccessTokenAuth: () => ({ kind: "absent" }) };
    if (name === "@/lib/api/internalServiceAuth") return { isTrustedLoopbackInternalServiceRequest: () => false };
    if (name === "@/server/authz/headers") return { AUTHZ_HEADER_AUTH_KIND: "x-fixture-kind", AUTHZ_HEADER_AUTH_LABEL: "x-fixture-label" };
    return unexpected(name);
  });
  let settingsReads = 0, errorsBuilt = 0;
  const route = load("src/app/api/context/combos/default/route.ts", name => {
    if (name === "next/server") return { NextResponse: { json: Response.json.bind(Response) } };
    if (name === "@/lib/api/requireManagementAuth") return auth;
    if (name === "@/lib/db/compression") return { getCompressionSettings: () => { settingsReads++; throw new Error("unexpected settings access"); } };
    if (name === "@omniroute/open-sse/services/compression/deriveDefaultPlan") return { deriveDefaultPlan: () => { throw new Error("unexpected plan build"); } };
    if (name === "@omniroute/open-sse/utils/error") return { buildErrorBody: (status: number, message: string) => { errorsBuilt++; return { status, message }; } };
    return unexpected(name);
  });
  for (const method of ["PUT", "POST"]) {
    const handler = route[method] as (request: Request) => Promise<Response>;
    const rejected = await handler(new Request("http://fixture.invalid/api/context/combos/default", { method }));
    expect(rejected.status).toBe(401);
    const invalid = await handler(new Request("http://fixture.invalid/api/context/combos/default", { method, headers: { authorization: "Bearer invalid" } }));
    expect(invalid.status).toBe(403);
    const request = new Request("http://fixture.invalid/api/context/combos/default", { method, headers: { authorization: "Bearer fixture-manage" }, body: "ignored" });
    const accepted = await handler(request);
    expect(accepted.status).toBe(410);
    expect(request.bodyUsed).toBe(false);
    expect(await accepted.json()).toMatchObject({ status: 410, message: expect.stringContaining("derived from the engines map") });
  }
  expect(settingsReads).toBe(0);
  expect(errorsBuilt).toBe(2);
});
