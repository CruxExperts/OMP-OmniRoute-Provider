import { expect, test } from "bun:test";
import { adapterFor, invokeOptionsAdapter } from "../src/admin/adapters.ts";

test("qualified OPTIONS uses bodyless transport and fails closed", async () => {
  const descriptor = { operationId: "OPTIONS /api/gamification/anomalies", adapterId: "typed.options.anomalies", method: "OPTIONS", pathTemplate: "/api/gamification/anomalies", request: { body: null, pathParameters: [] }, response: { variants: [{ statusCode: "204", body: "empty" as const }] }, mediaType: { request: null, response: null }, coverage: { status: "invokable" as const } };
  const invocation = { descriptor, endpoint: "http://127.0.0.1:20128", resolvedPath: descriptor.pathTemplate, queryParameters: [] };
  expect(adapterFor(descriptor)).toBe("options");
  expect(adapterFor({ ...descriptor, response: { variants: [{ statusCode: "204" }] } })).toBe("unavailable");
  expect(adapterFor({ ...descriptor, coverage: { status: "unqualified" } })).toBe("unavailable");
  await expect(invokeOptionsAdapter({ ...invocation, body: {} })).rejects.toMatchObject({ code: "adapter_unavailable" });
  const prior = globalThis.fetch;
  try {
    globalThis.fetch = Object.assign(async (_url: unknown, init?: RequestInit) => { expect(init?.method).toBe("OPTIONS"); expect(init?.redirect).toBe("error"); expect(init?.credentials).toBe("omit"); expect(new Headers(init?.headers).has("authorization")).toBe(false); expect(new Headers(init?.headers).has("cookie")).toBe(false); return new Response(null, { status: 204, headers: { "x-checked": "yes" } }); }, { preconnect: prior.preconnect }) as typeof fetch;
    expect(await invokeOptionsAdapter({ ...invocation, credential: { kind: "apiKey", value: "must-not-be-sent" } })).toEqual({ status: 204, headers: { "x-checked": "yes" } });
    globalThis.fetch = Object.assign(async () => new Response("unexpected", { status: 200 }), { preconnect: prior.preconnect }) as typeof fetch;
    await expect(invokeOptionsAdapter({ ...invocation, descriptor: { ...descriptor, response: { variants: [{ statusCode: "200", body: "empty" as const }] } } })).rejects.toMatchObject({ code: "invalid_payload" });
    globalThis.fetch = Object.assign(async () => new Response(null, { status: 201 }), { preconnect: prior.preconnect }) as typeof fetch;
    await expect(invokeOptionsAdapter(invocation)).rejects.toMatchObject({ code: "invalid_payload", status: 201 });
    globalThis.fetch = Object.assign(async () => new Response("private error", { status: 503, headers: { "retry-after": "5" } }), { preconnect: prior.preconnect }) as typeof fetch;
    expect(await invokeOptionsAdapter(invocation)).toMatchObject({ status: 503, headers: { "retry-after": "5" } });
    const abort = new AbortController(); abort.abort();
    await expect(invokeOptionsAdapter({ ...invocation, signal: abort.signal })).rejects.toMatchObject({ code: "cancelled" });
    globalThis.fetch = Object.assign(async () => { throw new Error("offline"); }, { preconnect: prior.preconnect }) as typeof fetch;
    await expect(invokeOptionsAdapter(invocation)).rejects.toMatchObject({ code: "request_failed" });
  } finally { globalThis.fetch = prior; }
});

test("only the exact qualified management preflight uses uncredentialed authority", async () => {
  const { getOperation } = await import("../src/admin/registry.ts");
  const { createAdminExecutor } = await import("../src/admin/executor.ts");
  const { fixtureRegistry } = await import("./fixtures/admin-qualification.fixture.ts");
  const { anomaliesOptionsContract, OPTIONS_ANOMALIES } = await import("./fixtures/pinned-options.fixture.ts");
  const original = getOperation(OPTIONS_ANOMALIES);
  if (!original) throw new Error("Missing anomaly OPTIONS operation");
  const contract = anomaliesOptionsContract();
  const descriptor = { ...original, ...contract, mediaType: { request: null, response: null }, coverage: { status: "invokable" as const, adapterId: "typed.fixture.options.anomalies", reason: null } };
  const registry = fixtureRegistry([descriptor]);
  let observed = false;
  const executor = createAdminExecutor({ registry, readTarget: async () => { throw new Error("read target must not be used"); }, dispatch: async (request, context) => {
    expect(request.method).toBe("OPTIONS"); expect(context.auth.credential).toBeUndefined(); expect(context.auth.authority).toEqual({ kind: "uncredentialed", boundary: "preflight" }); observed = true; return undefined;
  } });
  executor.setAdminBinding({ profileId: "omniroute", endpoint: "http://127.0.0.1:20128" });
  await executor.read(OPTIONS_ANOMALIES, {});
  expect(observed).toBe(true);
  expect(() => fixtureRegistry([{ ...descriptor, operationId: "OPTIONS /api/gamification/other", pathTemplate: "/api/gamification/other" }])).toThrow();
  expect(() => fixtureRegistry([{ ...descriptor, source: { ...descriptor.source, sha256: "0".repeat(64) } }])).toThrow();
}, 60_000);
