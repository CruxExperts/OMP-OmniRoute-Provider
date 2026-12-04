import { expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setAgentDirResolverForTests, loadConfig, updateConfig } from "../src/config.ts";
import * as adminRegistry from "../src/admin/registry.ts";
import { createAdminRuntime } from "../src/admin/runtime.ts";
import { fixtureRegistry } from "./fixtures/admin-qualification.fixture.ts";
import { preflightContract } from "./fixtures/pinned-preflight-contract.fixture.ts";

// The registry authority is synthetic; runtime, authorization, transport and
// loopback HTTP server are real, and no eligibility record is promoted.
test("real runtime omits credentials and aborts an in-flight preflight when disabled", async () => {
  const id = "OPTIONS /api/v1", original = adminRegistry.getOperation(id);
  if (!original) throw new Error("Missing client API preflight operation");
  const descriptor = { ...original, ...preflightContract(id), mediaType: { request: null, response: null },
    coverage: { status: "invokable" as const, adapterId: "typed.fixture.preflight", reason: null } };
  const registry = fixtureRegistry([descriptor]);
  const registrySpy = spyOn(adminRegistry, "getOperationRegistry").mockReturnValue(registry);
  const directory = await mkdtemp(join(tmpdir(), "preflight-runtime-"));
  setAgentDirResolverForTests(() => directory);
  const requested = Promise.withResolvers<void>(), release = Promise.withResolvers<void>();
  const seen: { method: string; authorization: string | null; cookie: string | null }[] = [];
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    seen.push({ method: request.method, authorization: request.headers.get("authorization"), cookie: request.headers.get("cookie") });
    if (seen.length === 2) { requested.resolve(); await release.promise; }
    return new Response(null, { status: 204 });
  } });
  const endpoint = server.url.origin;
  const nativeFetch = globalThis.fetch;
  const modes: (RequestCredentials | undefined)[] = [];
  const trackedFetch = Object.assign((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    modes.push(init?.credentials);
    return nativeFetch(input, init);
  }, { preconnect: nativeFetch.preconnect });
  const transportSpy = spyOn(globalThis, "fetch").mockImplementation(trackedFetch);
  let runtime: ReturnType<typeof createAdminRuntime> | undefined;
  try {
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, adminEnabled: true,
      invitationDismissed: true, active: { endpoint, generation: 1 } }));
    runtime = createAdminRuntime({ pi: {} as never,
      credentials: { resolve: async () => ({ kind: "apiKey", value: "fixture-runtime-admin-value" }) } as never,
      context: () => undefined, binding: () => undefined, bindingSignal: () => undefined,
      stopped: () => false, onConfig() {} });
    await runtime.synchronize(await loadConfig());
    await runtime.executor.read(id, {}, { profileId: "omniroute", endpoint });
    expect(seen).toEqual([{ method: "OPTIONS", authorization: null, cookie: null }]);
    expect(modes).toEqual(["omit"]);
    const pending = runtime.executor.read(id, {}, { profileId: "omniroute", endpoint });
    const outcome = pending.then(() => "resolved", () => "rejected");
    await requested.promise;
    await runtime.disable();
    expect(await outcome).toBe("rejected");
    expect(seen[1]).toEqual({ method: "OPTIONS", authorization: null, cookie: null });
    expect(modes).toEqual(["omit", "omit"]);
    await expect(runtime.executor.read(id, {}, { profileId: "omniroute", endpoint })).rejects.toThrow();
  } finally {
    release.resolve();
    await runtime?.shutdown();
    transportSpy.mockRestore();
    registrySpy.mockRestore();
    server.stop(true);
    setAgentDirResolverForTests(undefined);
    await rm(directory, { recursive: true, force: true });
  }
}, 30_000);
