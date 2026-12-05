/** Pinned source behavior across qualification states. */
import { expect, test } from "bun:test";
import { getOperation } from "../src/admin/registry.ts";
import { createPinnedManagementAuthorization, loadPinnedModule } from "./fixtures/pinned-handler.fixture.ts";

const health = "src/app/api/v1/models/health/route.ts";
const a2a = "src/app/a2a/route.ts";
const embed = "src/app/(dashboard)/dashboard/providers/services/[name]/embed/[[...path]]/route.ts";
const uncalled = new Proxy({}, { get: (_, name) => () => { throw Error(`Unexpected dependency call: ${String(name)}`); } });

function bind(id: string, file: string, sha256: string, gitBlobSha: string) {
  const operation = getOperation(id);
  expect(operation?.operationId).toBe(id);
  expect(operation?.source).toEqual({ export: "direct", file, sha256, gitBlobSha });
}

test("model health HEAD executes its own bodyless handler without its GET dependencies", async () => {
  bind("HEAD /api/v1/models/health", health, "26b7bad55620e8e408c548838922c24df04623465f5b3ca83332e31b6eb0279b", "2d0b1d45a9dd7876677ef1a3f77ccc9a6609c643");
  const module = loadPinnedModule(health, name => name === "next/server" ? { NextResponse: Response } : uncalled);
  const response = await (module.HEAD as () => Promise<Response>)();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("application/json");
  expect(response.body).toBeNull();
});

test("A2A OPTIONS executes the real handler and its distinct preflight headers", async () => {
  bind("OPTIONS /a2a", a2a, "423292df8776d56cee1bbb2323a3f677c41f6bcc0d5b027e8a4ca3a2ed67d8d1", "544b586dc259a75a31d78c906a625c9d6c974f8f");
  const module = loadPinnedModule(a2a, name => name === "next/server" ? { NextResponse: Response } : name === "@/lib/a2a/taskExecution" ? { A2A_SKILL_HANDLERS: {} } : uncalled);
  const response = await (module.OPTIONS as () => Promise<Response>)();
  expect(response.status).toBe(204);
  expect(response.body).toBeNull();
  expect(response.headers.get("allow")).toBe("POST, OPTIONS");
  expect(response.headers.get("access-control-allow-methods")).toBe("POST, OPTIONS");
  expect(response.headers.get("access-control-allow-headers")).toBe("Content-Type, Authorization");
});

test("dashboard methods forward their real methods and optional path to the proxy edge", async () => {
  const calls: unknown[] = [];
  const module = loadPinnedModule(embed, name => {
    if (name !== "@/lib/services/reverseProxy") throw Error(`Unexpected import: ${name}`);
    return { proxyRequest: async (request: Request, path: string[], options: unknown) => {
      calls.push({ method: request.method, path, options });
      return new Response(null, { status: 204 });
    } };
  });
  for (const method of ["HEAD", "OPTIONS"] as const) {
    bind(`${method} /dashboard/providers/services/{name}/embed/{path}`, embed, "32c8860fc039ed06a3140f6e61f45968fe08022d8ae19ebc22d5f9110e2d1fef", "9630180710f7b98f79777485d858a7bcf84e8dff");
    const request = new Request("http://fixture.invalid/dashboard/providers/services/example/embed", { method });
    await (module[method] as (request: Request, context: unknown) => Promise<Response>)(request, { params: Promise.resolve({ name: "example" }) });
  }
  expect(calls).toEqual(["HEAD", "OPTIONS"].map(method => ({ method, path: [], options: { name: "example", publicPrefix: "/dashboard/providers/services/example/embed", htmlRewrite: true } })));
});

test("dashboard preflight is intercepted before the embedded service proxy", async () => {
  const unexpected = () => { throw new Error("dashboard preflight reached authentication or its handler"); };
  const pipeline = createPinnedManagementAuthorization({
    isDashboardSession: unexpected, verifyAccessToken: unexpected,
    validateApiKey: unexpected, getApiKeyMetadata: unexpected,
  });
  for (const suffix of ["", "/ui/assets"]) {
    for (const authenticated of [false, true]) {
      const path = "/dashboard/providers/services/example/embed" + suffix;
      const headers = new Headers();
      if (authenticated) headers.set("authorization", "Bearer fixture-key");
      const response = await pipeline.dispatch(
        new Request("http://127.0.0.1" + path, { method: "OPTIONS", headers }),
        { centralAuthRequired: true, handlerAuthRequired: true }, unexpected,
      );
      expect(response.status).toBe(204);
      expect(await response.text()).toBe("");
      expect(response.headers.get("x-omniroute-route-class")).toBe("MANAGEMENT");
    }
  }
});
