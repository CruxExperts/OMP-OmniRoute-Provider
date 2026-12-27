import { afterEach, expect, spyOn, test } from "bun:test";
import { readdir, mkdtemp, mkdir, rm, readFile, writeFile, chmod, unlink } from "node:fs/promises";
import { appendFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { discoverAuthStorage, z, type ProviderConfig } from "@oh-my-pi/pi-coding-agent";
import { OptionalCredentials, type CredentialStore } from "../src/credentials.ts";
import type { AuthStorage, StoredAuthCredential } from "@oh-my-pi/pi-ai";
import { getConfigPath, loadConfig, resolveEnvironmentBinding, setAgentDirResolverForTests, updateConfig, type PluginConfig } from "../src/config.ts";
import * as configModule from "../src/config.ts";
import { createAdminRuntime } from "../src/admin/runtime.ts";
import register from "../src/index.ts";
import { getCustomApi, registerCustomApi, unregisterCustomApis } from "@oh-my-pi/pi-ai/api-registry";
import { streamSimple, type Api, type Model } from "@oh-my-pi/pi-ai";
import * as adminRegistry from "../src/admin/registry.ts";
import { buildFallbackChainFixtureRegistry } from "./fixtures/fallback-chains.fixture.ts";

let directory: string | undefined;
let cleanupIntegration: (() => void | Promise<void>) | undefined;
let restoreAdminRegistry: (() => void) | undefined;
afterEach(async () => {
  try {
    await cleanupIntegration?.();
  } finally {
    restoreAdminRegistry?.();
    restoreAdminRegistry = undefined;
    setAgentDirResolverForTests(undefined);
    if (directory) await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});
async function isolated() {
  directory = await mkdtemp(join(tmpdir(), "cruxomni-credentials-"));
  setAgentDirResolverForTests(() => directory!);
}
function useFallbackFixtureRegistry() {
  const registry = buildFallbackChainFixtureRegistry();
  const spy = spyOn(adminRegistry, "getOperationRegistry").mockReturnValue(registry);
  restoreAdminRegistry = () => spy.mockRestore();
}
function storage() {
  let id = 0;
  const rows: StoredAuthCredential[] = [];
  const credentials: CredentialStore["credentials"] = {
    async set(provider, credential) {
      for (let index = rows.length - 1; index >= 0; index--) {
        if (rows[index]!.provider === provider) rows.splice(index, 1);
      }
      for (const value of Array.isArray(credential) ? credential : [credential]) {
        rows.push({ id: ++id, provider, credential: value, disabledCause: null });
      }
    },
    list(provider) {
      const filtered = rows.filter(row => !provider || row.provider === provider);
      return filtered;
    },
    async removeById(provider, id) { const index = rows.findIndex(row => row.provider === provider && row.id === id); if (index < 0) return false; rows.splice(index, 1); return true; },
  };
  const store: CredentialStore = { credentials };
  return { rows, store };
}
const binding = { endpoint: "https://gateway.example", generation: 1 };
const key = { kind: "apiKey" as const, value: "fixture-optional-secret" };
const RUNTIME_KEY = "fixture-runtime-key";
const METADATA_KEY = "fixture-metadata-key";

interface IntegrationFixture {
  server: { stop(closeActiveConnections?: boolean): void };
  requests: Array<{ path: string; authorization: string | null }>;
  metadataRequest: Promise<{ path: string; authorization: string | null }>;
  endpoint: string;
  setModels(status: number, empty?: boolean): void;
  setCapabilities(value: Record<string, unknown>): void;
}

interface IntegrationGate {
  promise: Promise<void>;
  resolve(): void;
}

type IntegrationFixtureOptions = {
  authStatus?: number;
  rejectedKeys?: readonly string[];
  modelCatalog?: unknown;
  catalogPage?: (url: URL) => Response;
  runtime?: (request: Request) => Response | Promise<Response>;
  modelStatus?: number;
  authGate?: {
    started: IntegrationGate;
    release: IntegrationGate;
  };
  authGateAfterRequests?: number;
  modelGate?: {
    started: IntegrationGate;
    release: IntegrationGate;
  };
  modelGateAfterRequests?: number;
};

function integrationFixture(options: IntegrationFixtureOptions | boolean = {}): IntegrationFixture {
  const failDiscoveryAfterValidation = options === true;
  const settings = typeof options === "boolean" ? {} : options;
  const requests: Array<{ path: string; authorization: string | null }> = [];
  let modelRequests = 0;
  let modelsStatus = 200;
  let emptyModels = false;
  let capabilities: Record<string, unknown> | undefined;
  const metadataRequest = Promise.withResolvers<{ path: string; authorization: string | null }>();
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      const observed = { path: url.pathname, authorization: request.headers.get("authorization") };
      requests.push(observed);
      if (url.pathname === "/api/cloud/auth") {
        const authRequestCount = requests.filter(item => item.path === "/api/cloud/auth").length;
        if (settings.authGate && authRequestCount > (settings.authGateAfterRequests ?? 0)) {
          settings.authGate.started.resolve();
          await settings.authGate.release.promise;
        }
        if (settings.authStatus && settings.authStatus !== 200) return new Response("unauthorized", { status: settings.authStatus });
        if (settings.rejectedKeys?.some(key => observed.authorization === `Bearer ${key}`)) return new Response("unauthorized", { status: 401 });
        return Response.json({ connections: [], modelAliases: {} });
      }
      if (url.pathname === "/v1/models") {
        if (settings.catalogPage) return settings.catalogPage(url);
        const modelRequestCount = requests.filter(item => item.path === "/v1/models").length;
        if (settings.modelGate && modelRequestCount > (settings.modelGateAfterRequests ?? 0)) {
          settings.modelGate.started.resolve();
          await settings.modelGate.release.promise;
        }
        modelRequests++;
        if (failDiscoveryAfterValidation && modelRequests > 1) return new Response("unavailable", { status: 503 });
        if (settings.modelStatus && settings.modelStatus !== 200) return new Response("catalog unavailable", { status: settings.modelStatus });
        if (modelsStatus !== 200) return new Response("unavailable", { status: modelsStatus });
        return Response.json(settings.modelCatalog ?? { data: emptyModels ? [] : [{ id: "fixture-model", owned_by: capabilities ? "combo" : "fixture-owner", capabilities }] });
      }
      if (settings.runtime && url.pathname.startsWith("/v1/")) return settings.runtime(request);
      if (url.pathname === "/v1/chat/completions" || url.pathname === "/v1/responses") return new Response("data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
      if (url.pathname === "/api/models/catalog") {
        metadataRequest.resolve(observed);
        return Response.json({ catalog: { "fixture-owner": { models: [{ id: "fixture-model", context_length: 64000 }] } } });
      }
      if (url.pathname === "/api/fallback/chains") return Response.json({});
      return new Response("not found", { status: 404 });
    },
  });
  return {
    server,
    requests,
    metadataRequest: metadataRequest.promise,
    endpoint: `http://127.0.0.1:${server.port}`,
    setModels(status, empty = false) { modelsStatus = status; emptyModels = empty; },
    setCapabilities(value) { capabilities = value; },
  };
}

test("cancelled config updates do not persist an invitation", async () => {
  await isolated();
  const controller = new AbortController();
  const before = await loadConfig();
  await expect(updateConfig(current => {
    controller.abort();
    return { ...current, invitationDismissed: true };
  }, { signal: controller.signal })).rejects.toBeDefined();
  expect(await loadConfig()).toEqual(before);
});

test("a pending invitation write cannot block startup or shutdown", async () => {
  await isolated();
  const environment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<PluginConfig>();
  let signal: AbortSignal | undefined;
  let restore = () => {};
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    const initial = await loadConfig();
    const write = spyOn(configModule, "updateConfig").mockImplementation((_change, options) => {
      signal = options?.signal;
      entered.resolve();
      return release.promise;
    });
    restore = () => write.mockRestore();
    const messages: string[] = [];
    const ctx = host.context({ notify(message: string) { messages.push(message); } });
    const startup = host.events.get("session_start")!(undefined as never, ctx);
    await entered.promise;
    await startup;
    expect(messages.join(" ")).toContain("/omniroute setup");
    await host.events.get("session_shutdown")!(undefined as never, ctx);
    expect(signal?.aborted).toBe(true);
    expect(host.activeProviders()).not.toContain("omniroute");
    release.resolve({ ...initial, invitationDismissed: true });
    await release.promise;
    expect((await loadConfig()).invitationDismissed).toBeUndefined();
    expect(host.activeProviders()).not.toContain("omniroute");
  } finally {
    release.resolve({ version: 2, allowInsecureHttp: false, adminEnabled: false });
    restore();
    nativeStorage?.close();
    process.env = environment;
  }
});

test("setup waits for the cancelled invitation transaction to release its real lock", async () => {
  await isolated();
  const environment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let signal: AbortSignal | undefined;
  let restore = () => {};
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    const lock = join(directory!, "omniroute", ".config.lock");
    const write = spyOn(configModule, "updateConfig").mockImplementation(async (_change, options) => {
      signal = options?.signal;
      await mkdir(join(directory!, "omniroute"), { recursive: true, mode: 0o700 });
      await writeFile(lock, "pending", { mode: 0o600 });
      entered.resolve();
      await release.promise;
      await unlink(lock);
      signal?.throwIfAborted();
      return loadConfig();
    });
    restore = () => write.mockRestore();
    let menus = 0;
    const ctx = host.context({ select() { menus++; return Promise.resolve("Finish"); } });
    await host.events.get("session_start")!(undefined as never, ctx);
    await entered.promise;
    await expect(loadConfig()).rejects.toMatchObject({ code: "config-conflict" });
    const setup = host.commands.get("omniroute")!.handler("setup", ctx);
    expect(signal?.aborted).toBe(true);
    expect(menus).toBe(0);
    release.resolve();
    await setup;
    expect(menus).toBe(1);
    expect((await loadConfig()).invitationDismissed).toBeUndefined();
    await host.events.get("session_shutdown")!(undefined as never, ctx);
  } finally {
    release.resolve();
    restore();
    nativeStorage?.close();
    process.env = environment;
  }
});

test("setup reports a stuck invitation transaction without bypassing its lock", async () => {
  await isolated();
  const environment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let restore = () => {};
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    const lock = join(directory!, "omniroute", ".config.lock");
    const write = spyOn(configModule, "updateConfig").mockImplementation(async (_change, options) => {
      await mkdir(join(directory!, "omniroute"), { recursive: true, mode: 0o700 });
      await writeFile(lock, "pending", { mode: 0o600 });
      entered.resolve();
      await release.promise;
      await unlink(lock);
      options?.signal?.throwIfAborted();
      return loadConfig();
    });
    restore = () => write.mockRestore();
    const messages: string[] = [];
    let menus = 0;
    const ctx = host.context({ notify(message: string) { messages.push(message); }, select() { menus++; return Promise.resolve("Finish"); } });
    await host.events.get("session_start")!(undefined as never, ctx);
    await entered.promise;
    await host.commands.get("omniroute")!.handler("setup", ctx);
    expect(menus).toBe(0);
    expect(messages.join(" ")).toContain("configuration unavailable");
    await expect(loadConfig()).rejects.toMatchObject({ code: "config-conflict" });
    release.resolve();
    await host.commands.get("omniroute")!.handler("setup", ctx);
    expect(menus).toBe(1);
    await host.events.get("session_shutdown")!(undefined as never, ctx);
  } finally {
    release.resolve();
    restore();
    nativeStorage?.close();
    process.env = environment;
  }
}, 5_000);

test("startup reports partial environment and credential lookup errors without exposing values", async () => {
  await isolated();
  const environment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    process.env.OMP_OMNIROUTE_BASE_URL = "https://private-endpoint.example";
    await updateConfig(current => ({ ...current, active: { endpoint: "https://old-private.example", generation: 1 } }));
    const partial = extensionHost(nativeStorage);
    await register(partial.api as never);
    expect(stderr.mock.calls.map(call => String(call[0])).join("")).toContain("requires both base URL and API key");
    expect(stderr.mock.calls.map(call => String(call[0])).join("")).not.toContain("private-endpoint");
    await partial.events.get("session_shutdown")?.();
    stderr.mockClear();
    delete process.env.OMP_OMNIROUTE_BASE_URL;
    await updateConfig(current => ({ ...current, runtimeSource: "native" }));
    const failing = extensionHost(nativeStorage);
    failing.api.pi.discoverAuthStorage = async () => { throw new Error("sensitive-lookup-failure"); };
    await register(failing.api as never);
    const output = stderr.mock.calls.map(call => String(call[0])).join("");
    expect(output).toContain("credential lookup failed");
    expect(output).not.toContain("sensitive-lookup-failure");
    await failing.events.get("session_shutdown")?.();
  } finally {
    stderr.mockRestore();
    nativeStorage?.close();
    process.env = environment;
  }
});

test("slow successful config reads do not consume credential or live discovery budgets", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => Promise<void>) | undefined;
  let restore: (() => void) | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, active: { endpoint: fixture.endpoint, generation: 1 } }));
    const originalLoad = configModule.loadConfig;
    let reads = 0;
    const load = spyOn(configModule, "loadConfig").mockImplementation(async (...args) => {
      reads++;
      // Exercise the real startup deadline; mocked clocks do not control AbortSignal.timeout.
      if (reads === 2 || reads === 3) {
        const delay = Promise.withResolvers<void>();
        setTimeout(delay.resolve, 10_100);
        await delay.promise;
      }
      return originalLoad(...args);
    });
    restore = () => load.mockRestore();
    const host = extensionHost(nativeStorage);
    shutdown = async () => { await host.events.get("session_shutdown")?.(); };
    let lookups = 0;
    const discover = host.api.pi.discoverAuthStorage;
    host.api.pi.discoverAuthStorage = async () => { lookups++; return discover(); };
    let published: ProviderConfig | undefined;
    host.api.registerProvider = (_id, config) => { published = config as ProviderConfig; };
    await register(host.api as never);
    expect(reads).toBeGreaterThanOrEqual(3);
    expect(lookups).toBe(1);
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` });
    expect(published?.models?.map(model => model.id)).toContain("fixture-model");
  } finally {
    restore?.();
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
}, 45_000);

test("refresh reports offline stale, unauthorized, and a valid empty catalog distinctly", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const messages: string[] = [];
    const notices: Array<{ message: string; kind: string }> = [];
    const ctx = host.context({ notify(message: string, kind: string) { messages.push(message); notices.push({ message, kind }); } });
    await host.events.get("session_start")!(undefined as never, ctx);
    const command = host.commands.get("omniroute")!;
    process.env.OMP_OMNIROUTE_API_KEY = `${RUNTIME_KEY}-replacement`;
    await command.handler("refresh", ctx);
    expect(notices.find(notice => notice.message.includes("checking live model catalog"))?.kind).toBe("info");
    fixture.setModels(503);
    await command.handler("refresh", ctx);
    expect(messages.join(" ")).toContain("stale same-connection models=1");
    expect(notices.filter(notice => notice.message.includes("stale same-connection")).map(notice => notice.kind)).toEqual(["warning"]);
    messages.length = 0;
    fixture.setModels(401);
    await command.handler("refresh", ctx);
    expect(messages.filter(message => message.includes("catalog request unauthorized"))).toHaveLength(1);
    messages.length = 0;
    fixture.setModels(200, true);
    await command.handler("refresh", ctx);
    expect(messages.join(" ")).toContain("catalog valid; no chat-compatible models");
    expect(messages.join(" ")).toContain("does not independently verify the runtime key");
    expect(messages.join(" ")).not.toContain(RUNTIME_KEY);
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("idle native catalog checks coalesce brief outages but report persistent failures and revoked access", async () => {
  const fixture = integrationFixture();
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey: RUNTIME_KEY });
  const notices: Array<{ message: string; kind: string }> = [];
  const ctx = host.context({ notify(message: string, kind: string) { notices.push({ message, kind }); } });
  let idle = false;
  Object.assign(ctx, { isIdle: () => idle });
  const intervals = spyOn(globalThis, "setInterval");
  let now = Date.now();
  const clock = spyOn(Date, "now").mockImplementation(() => now);
  try {
    process.env.OMP_OMNIROUTE_API_KEY = "ignored-environment-key";
    await host.events.get("session_start")!(undefined as never, ctx);
    const tick = intervals.mock.calls.find(([, ms]) => ms === 30_000)?.[0];
    if (typeof tick !== "function") throw new Error("missing idle catalog check");
    const nextCheck = async () => { now += 30_001; await tick(); };
    const models = () => host.providerConfigs.get("omniroute")?.models;
    const command = host.commands.get("omniroute")!;
    const initialRequests = fixture.requests.length;
    now += 60 * 60 * 1000;
    await tick();
    expect(fixture.requests).toHaveLength(initialRequests);
    idle = true;
    fixture.setModels(503);
    await tick();
    expect(models()?.[0]?.name).toEndWith(" (stale)");
    expect(notices).toEqual([]);
    await command.handler("status", ctx);
    const status = notices.pop()!.message;
    expect(status).toContain("HTTP 503");
    expect(status).toContain("stale same-connection models=1");
    expect(status).toContain("native source never falls back");
    fixture.setModels(200);
    await nextCheck();
    expect(models()?.[0]?.name).not.toEndWith(" (stale)");
    expect(notices).toEqual([]);
    const recoveredRequests = fixture.requests.length;
    await tick();
    expect(fixture.requests).toHaveLength(recoveredRequests);

    fixture.setModels(503);
    await nextCheck();
    expect(notices).toEqual([]);
    await nextCheck();
    await nextCheck();
    expect(notices.map(n => n.kind)).toEqual(["warning"]);
    expect(notices[0]?.message).toContain("HTTP 503");
    fixture.setModels(200);
    await nextCheck();
    expect(notices.map(n => n.kind)).toEqual(["warning", "info"]);
    expect(notices[1]?.message).toContain("catalog refreshed");
    expect(notices.some(n => n.message.includes("credential"))).toBe(false);
    fixture.setModels(401);
    await nextCheck();
    expect(models()).toEqual([]);
    expect(notices.at(-1)?.message).toContain("catalog request unauthorized");
    expect(fixture.requests.every(request => request.authorization === `Bearer ${RUNTIME_KEY}`)).toBe(true);
  } finally {
    clock.mockRestore();
    intervals.mockRestore();
    await cleanupIntegration?.();
  }
});

test("pending startup writes one safe diagnostic to stderr and leaves stdout untouched", async () => {
  await isolated();
  const environment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  const stderr = spyOn(process.stderr, "write").mockImplementation(() => true);
  const stdout = spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: "fixture-private-key", source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", pending: { endpoint: "https://private-gateway.example", generation: 1 } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const text = stderr.mock.calls.map(call => String(call[0])).join("");
    expect(text).toContain("activation pending");
    expect(text).toContain("/omniroute recover");
    expect(text).not.toContain("private-gateway");
    expect(text).not.toContain("fixture-private-key");
    expect(stderr.mock.calls).toHaveLength(1);
    expect(stdout.mock.calls).toHaveLength(0);
  } finally {
    await host?.events.get("session_shutdown")?.();
    stderr.mockRestore();
    stdout.mockRestore();
    nativeStorage?.close();
    process.env = environment;
  }
});

test("headless pending startup leaves the host JSON channel parseable", async () => {
  await isolated();
  await updateConfig(current => ({ ...current, runtimeSource: "native", pending: { endpoint: "https://private-gateway.example", generation: 1 } }));
  const childEnv: NodeJS.ProcessEnv = { ...process.env, READINESS_FIXTURE_DIR: directory! };
  for (const name of Object.keys(childEnv)) if (name.startsWith("OMP_OMNIROUTE_")) delete childEnv[name];
  const script = `
    import register from './src/index.ts';
    import { setAgentDirResolverForTests } from './src/config.ts';
    setAgentDirResolverForTests(() => process.env.READINESS_FIXTURE_DIR);
    await register({ registerProvider() {}, unregisterProvider() {}, registerCommand() {}, on() {}, pi: { discoverAuthStorage() { throw new Error('unexpected credential lookup'); } } });
    process.stdout.write(JSON.stringify({ models: [] }));
  `;
  const child = Bun.spawn([process.execPath, "-e", script], { cwd: process.cwd(), env: childEnv, stdout: "pipe", stderr: "pipe" });
  const [output, errors, code] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  expect(code).toBe(0);
  expect(JSON.parse(output)).toEqual({ models: [] });
  expect(errors).toContain("activation pending");
  expect(errors).not.toContain("private-gateway");
});

test("status and setup summary report native precedence and multiple credentials without secrets", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = "https://private-environment.example";
    process.env.OMP_OMNIROUTE_API_KEY = "private-environment-key";
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", [{ type: "api_key", key: "private-native-one", source: "login" }, { type: "api_key", key: "private-native-two", source: "login" }]);
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, active: { endpoint: fixture.endpoint, generation: 1 } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const messages: string[] = [];
    const selections = ["Summary", "Finish"];
    const ctx = host.context({ notify(message: string) { messages.push(message); }, async select() { return selections.shift(); } });
    await host.events.get("session_start")!(undefined as never, ctx);
    await host.commands.get("omniroute")!.handler("status", ctx);
    await host.commands.get("omniroute")!.handler("setup", ctx);
    const text = messages.join(" ");
    expect(text).toContain("source=native profile");
    expect(text).toContain("native source never falls back");
    expect(text).toContain("multiple native credential rows");
    expect(text).toContain("does not independently verify the runtime key");
    for (const secret of ["private-environment", "private-native", fixture.endpoint]) expect(text).not.toContain(secret);
    const credentials = nativeStorage.credentials;
    const originalList = credentials.list.bind(credentials);
    credentials.list = provider => originalList(provider).map((row, index) => index === 0 ? { ...row, disabledCause: "disabled" } : row);
    try {
      messages.length = 0;
      await host.commands.get("omniroute")!.handler("status", ctx);
      expect(messages.join(" ")).toContain("multiple native credential rows");
    } finally { credentials.list = originalList; }
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("native provider refresh replaces the live combo roster without restarting the session", async () => {
  await isolated();
  const environment = { ...process.env };
  const catalog = { data: [{ id: "Agent-Old", owned_by: "combo" }] };
  const fixture = integrationFixture({ modelCatalog: catalog });
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => Promise<void>) | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, active: { endpoint: fixture.endpoint, generation: 1 } }));
    const host = extensionHost(nativeStorage);
    shutdown = async () => { await host.events.get("session_shutdown")?.(); };
    let published: ProviderConfig | undefined;
    host.api.registerProvider = (_id, config) => { published = config as ProviderConfig; };
    fixture.setModels(503);
    await register(host.api as never);
    const ctx = host.context();
    await host.events.get("session_start")!(undefined as never, ctx);
    expect(published?.models).toEqual([]);
    expect(published?.fetchDynamicModels).toBeUndefined();
    fixture.setModels(200);
    await host.commands.get("omniroute")!.handler("refresh", ctx);
    expect(published?.models?.map(model => model.id)).toEqual(["Agent-Old"]);

    const nativeRefresh = published!.fetchDynamicModels!;
    catalog.data = [{ id: "Agent-New", owned_by: "combo" }];
    expect(await nativeRefresh(RUNTIME_KEY)).toEqual([]);
    expect(published?.models?.map(model => model.id)).toEqual(["Agent-New"]);

    fixture.setModels(503);
    await nativeRefresh(RUNTIME_KEY);
    expect(published?.models?.map(model => model.id)).toEqual(["Agent-New"]);
    expect(published?.fetchDynamicModels).toBeDefined();
    fixture.setModels(200);
    catalog.data = [];
    expect(await nativeRefresh(RUNTIME_KEY)).toEqual([]);
    expect(published?.models).toEqual([]);
    expect(published?.fetchDynamicModels).toBeUndefined();
  } finally {
    await shutdown?.();
    nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
  }
});

test("validated pending restart verifies exactly one native credential before activation", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, pending: { endpoint: fixture.endpoint, generation: 2, status: "validated" } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect((await loadConfig()).active).toEqual({ endpoint: fixture.endpoint, generation: 2 });
    expect((await loadConfig()).pending).toBeUndefined();
    expect(fixture.requests.slice(0, 2)).toEqual([
      { path: "/api/cloud/auth", authorization: `Bearer ${RUNTIME_KEY}` },
      { path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` },
    ]);
    expect(await readFile(getConfigPath(), "utf8")).not.toContain(RUNTIME_KEY);
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
  }
});

test("restart keeps rejected and ambiguous credentials pending without catalog access", async () => {
  for (const ambiguous of [false, true]) {
    await isolated();
    const environment = { ...process.env };
    const fixture = integrationFixture({ authStatus: 401 });
    let nativeStorage: AuthStorage | undefined;
    let host: ReturnType<typeof extensionHost> | undefined;
    try {
      for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
      nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
      await nativeStorage.credentials.set("omniroute", ambiguous
        ? [{ type: "api_key", key: RUNTIME_KEY, source: "login" }, { type: "api_key", key: "fixture-other", source: "login" }]
        : { type: "api_key", key: RUNTIME_KEY, source: "login" });
      await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, pending: { endpoint: fixture.endpoint, generation: 2, status: "validated" } }));
      host = extensionHost(nativeStorage);
      await register(host.api as never);
      const messages: string[] = [];
      await host.events.get("session_start")!(undefined as never, host.context({ notify(message: string) { messages.push(message); } }) as never);
      expect((await loadConfig()).pending?.generation).toBe(2);
      expect(fixture.requests.map(request => request.path)).toEqual(ambiguous ? [] : ["/api/cloud/auth"]);
      expect(messages.join(" ")).toContain(ambiguous ? "multiple native credential rows" : "rejected");
    } finally {
      await host?.events.get("session_shutdown")?.();
      nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
      await rm(directory!, { recursive: true, force: true }); directory = undefined;
    }
  }
});

test("restart does not activate when pending generation changes during verification", async () => {
  await isolated();
  const environment = { ...process.env };
  const authGate = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
  const fixture = integrationFixture({ authGate });
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, pending: { endpoint: fixture.endpoint, generation: 2, status: "validated" } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const starting = host.events.get("session_start")!(undefined as never, host.context() as never);
    await authGate.started.promise;
    await updateConfig(current => ({ ...current, pending: { endpoint: fixture.endpoint, generation: 3, status: "validated" } }));
    authGate.release.resolve();
    await starting;
    expect((await loadConfig()).pending?.generation).toBe(3);
    expect(fixture.requests.map(request => request.path)).toEqual(["/api/cloud/auth"]);
    expect((await loadConfig()).active).toBeUndefined();
  } finally {
    authGate.release.resolve(); await host?.events.get("session_shutdown")?.();
    nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
  }
});
test("restart accepts an empty catalog but never commits a failed catalog", async () => {
  for (const status of [200, 503]) {
    await isolated();
    const environment = { ...process.env };
    const fixture = integrationFixture();
    fixture.setModels(status, true);
    let nativeStorage: AuthStorage | undefined;
    let host: ReturnType<typeof extensionHost> | undefined;
    try {
      for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
      nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
      await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
      await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, pending: { endpoint: fixture.endpoint, generation: 2, status: "validated" } }));
      host = extensionHost(nativeStorage);
      await register(host.api as never);
      await host.events.get("session_start")!(undefined as never, host.context() as never);
      const config = await loadConfig();
      if (status === 200) {
        expect(config.pending).toBeUndefined();
        expect(config.active?.generation).toBe(2);
        const messages: string[] = [];
        await host.commands.get("omniroute")!.handler("status", host.context({ notify(message: string) { messages.push(message); } }));
        expect(messages.join(" ")).toContain("no chat-compatible models");
      } else {
        expect(config.pending?.generation).toBe(2);
        expect(config.active).toBeUndefined();
      }
    } finally {
      await host?.events.get("session_shutdown")?.();
      nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
      await rm(directory!, { recursive: true, force: true }); directory = undefined;
    }
  }
});


test("interactive recovery verifies a persisted native key while headless recovery does nothing", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = "https://ignored.example";
    process.env.OMP_OMNIROUTE_API_KEY = "ignored-environment-key";
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, active: { endpoint: "https://old.example", generation: 1 }, pending: { endpoint: fixture.endpoint, generation: 2, status: "unverified" } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const messages: string[] = [];
    const prompts: string[] = [];
    const interactive = host.context({ notify(message: string) { messages.push(message); }, async confirm(title: string, detail: string) { prompts.push(`${title} ${detail}`); return true; } });
    await host.events.get("session_start")!(undefined as never, interactive);
    const command = host.commands.get("omniroute")!;
    const headless = { ...(interactive as object), mode: "json" } as never;
    await command.handler("recover", headless);
    expect(fixture.requests).toEqual([]);
    expect((await loadConfig()).pending).toBeDefined();
    expect(prompts).toEqual([]);
    expect(messages.join(" ")).toContain("interactive OMP terminal");
    const confirming = Promise.withResolvers<void>();
    const decision = Promise.withResolvers<boolean>();
    const interrupted = host.context({ notify(message: string) { messages.push(message); }, async confirm() { confirming.resolve(); return decision.promise; } });
    const recovery = command.handler("recover", interrupted);
    await confirming.promise;
    await host.events.get("session_shutdown")!(undefined as never, interactive);
    decision.resolve(true);
    await recovery;
    expect(fixture.requests).toEqual([]);
    expect((await loadConfig()).pending).toBeDefined();
    await host.events.get("session_start")!(undefined as never, interactive);
    await command.handler("recover", interactive);
    expect(prompts[0]).toContain(fixture.endpoint);
    expect(prompts[0]).toContain("generation 2");
    expect(prompts[0]).toContain("cannot prove it was the original candidate");
    expect(fixture.requests.slice(0, 2)).toEqual([
      { path: "/api/cloud/auth", authorization: `Bearer ${RUNTIME_KEY}` },
      { path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` },
    ]);
    expect((await loadConfig()).active).toEqual({ endpoint: fixture.endpoint, generation: 2 });
    expect((await loadConfig()).pending).toBeUndefined();
    expect(messages.join(" ")).toContain("pending connection recovered");
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("recovery distinguishes activation from failed subsequent discovery", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture(true);
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, pending: { endpoint: fixture.endpoint, generation: 1 } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const messages: string[] = [];
    const ctx = host.context({ notify(message: string) { messages.push(message); }, async confirm() { return true; } });
    await host.events.get("session_start")!(undefined as never, ctx);
    await host.commands.get("omniroute")!.handler("recover", ctx);
    expect((await loadConfig()).active?.endpoint).toBe(fixture.endpoint);
    expect(messages.join(" ")).toContain("activation saved, but current discovery");
    expect(messages.join(" ")).not.toContain("pending connection recovered");
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("uncertain recovery blocks administration commands and tools until verified recovery", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, adminEnabled: true, active: { endpoint: fixture.endpoint, generation: 1 } }));
    host = extensionHost(nativeStorage);
    await register(host.api as never);
    const messages: string[] = [];
    const ctx = host.context({ notify(message: string) { messages.push(message); }, async confirm() { return true; } });
    await host.events.get("session_start")!(undefined as never, ctx);
    const readTool = host.tools.get("omniroute_admin_read");
    expect(readTool).toBeDefined();
    await updateConfig(current => ({ ...current, pending: { endpoint: fixture.endpoint, generation: 2 } }));
    await host.commands.get("omniroute")!.handler("refresh", ctx);
    const credentials = nativeStorage.credentials;
    const originalList = credentials.list.bind(credentials);
    let triggered = false;
    credentials.list = provider => {
      const rows = originalList(provider);
      const config = JSON.parse(readFileSync(getConfigPath(), "utf8"));
      if (provider === "omniroute" && config.active?.endpoint === fixture.endpoint && config.active?.generation === 2 && !config.pending) {
        triggered = true;
        appendFileSync(getConfigPath(), "\n");
        return rows.map(row => ({ ...row, credential: { type: "api_key" as const, key: "replaced-key" } }));
      }
      return rows;
    };
    try { await host.commands.get("omniroute")!.handler("recover", ctx); }
    finally { credentials.list = originalList; }
    expect(triggered).toBe(true);
    expect(messages.join(" ")).toContain("activation was saved, but its current binding could not be confirmed");
    const count = fixture.requests.length;
    await host.commands.get("omniroute-admin")!.handler("enable", ctx);
    await host.commands.get("omniroute-admin")!.handler("GET /api/fallback/chains", ctx);
    await host.commands.get("omniroute")!.handler("refresh", ctx);
    const result = await readTool!.execute("fixture", { operationId: "GET /api/fallback/chains", input: {} });
    expect(JSON.stringify(result)).toContain("credential-disabled");
    expect(fixture.requests).toHaveLength(count);
    expect(messages.join(" ")).toContain("connection activation is unconfirmed");
    await updateConfig(current => ({ ...current, pending: { endpoint: fixture.endpoint, generation: 3 } }));
    await host.commands.get("omniroute")!.handler("recover", ctx);
    expect((await loadConfig()).pending).toBeUndefined();
    messages.length = 0;
    await host.commands.get("omniroute-admin")!.handler("status", ctx);
    expect(messages.join(" ")).not.toContain("connection activation is unconfirmed");
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("automatic recovery latches uncertainty after credential rotation and a conflicting post-commit write", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  const committed = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => Promise<void>) | undefined;
  let restoreCommit = () => {};
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: RUNTIME_KEY, source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true, invitationDismissed: true, adminEnabled: true, active: { endpoint: fixture.endpoint, generation: 1 } }));
    const host = extensionHost(nativeStorage);
    shutdown = async () => { await host.events.get("session_shutdown")?.(); };
    let provider: ProviderConfig | undefined;
    const registerProvider = host.api.registerProvider;
    host.api.registerProvider = (id, config) => { registerProvider(id, config); provider = config as ProviderConfig; };
    await register(host.api as never);
    const messages: string[] = [];
    const ctx = host.context({ notify(message: string) { messages.push(message); }, async confirm() { return true; } });
    await host.events.get("session_start")!(undefined as never, ctx);
    const oldProvider = provider!;
    const oldModel = oldProvider.models![0]!;
    const readTool = host.tools.get("omniroute_admin_read")!;
    const planTool = host.tools.get("omniroute_admin_plan")!;
    expect(readTool).toBeDefined();
    expect(planTool).toBeDefined();
    await updateConfig(current => ({ ...current, pending: { endpoint: fixture.endpoint, generation: 2, status: "validated" } }));
    const originalCommit = configModule.commitPendingConfig;
    const commit = spyOn(configModule, "commitPendingConfig").mockImplementation(async (...args) => {
      const result = await originalCommit(...args);
      committed.resolve();
      await release.promise;
      return result;
    });
    restoreCommit = () => commit.mockRestore();
    const refreshing = host.commands.get("omniroute")!.handler("refresh", ctx);
    await committed.promise;
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: "replacement-key", source: "login" });
    appendFileSync(getConfigPath(), "\n");
    release.resolve();
    await refreshing;
    await Promise.resolve();
    await host.commands.get("omniroute")!.handler("refresh", ctx);
    expect((await loadConfig()).active?.generation).toBe(2);
    expect((await loadConfig()).pending).toBeUndefined();
    const count = fixture.requests.length;
    await host.commands.get("omniroute-admin")!.handler("enable", ctx);
    await host.commands.get("omniroute-admin")!.handler("GET /api/fallback/chains", ctx);
    expect(JSON.stringify(await readTool.execute("read", { operationId: "GET /api/fallback/chains", input: {} }))).toContain("credential-disabled");
    expect(JSON.stringify(await planTool.execute("plan", { operationId: "POST /api/fallback/chains", input: {} }))).toContain("credential-disabled");
    expect(() => oldProvider.streamSimple!({ ...oldModel, provider: "omniroute", baseUrl: `${fixture.endpoint}/v1` } as never, { messages: [], tools: [] } as never)).toThrow("binding is no longer active");
    expect((provider as ProviderConfig | undefined)?.models?.length ?? 0).toBe(0);
    expect(messages.join(" ")).toContain("connection activation is unconfirmed");
    expect(fixture.requests).toHaveLength(count);
    expect(fixture.requests.some(request => request.authorization === "Bearer replacement-key")).toBe(false);
  } finally {
    release.resolve();
    restoreCommit();
    await shutdown?.();
    nativeStorage?.close(); fixture.server.stop(true); process.env = environment;
  }
});

test("shared registry restores the surviving provider and keeps instance callbacks isolated", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let parent: ReturnType<typeof extensionHost> | undefined;
  let child: ReturnType<typeof extensionHost> | undefined;
  let isolatedHost: ReturnType<typeof extensionHost> | undefined;
  let cancelledHost: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    parent = extensionHost(nativeStorage);
    child = extensionHost(nativeStorage);
    const sharedContext = parent.context() as unknown as { modelRegistry: object };
    let current: ProviderConfig | undefined;
    const attach = (host: ReturnType<typeof extensionHost>) => {
      host.api.registerProvider = (_id, config) => {
        current = config as ProviderConfig;
        if (current.api && current.streamSimple) registerCustomApi(current.api, current.streamSimple, "fixture-extension-path");
      };
      host.api.unregisterProvider = () => { current = undefined; };
    };
    attach(parent);
    attach(child);
    await register(parent.api as never);
    await parent.events.get("session_start")!(undefined as never, sharedContext as never);
    const parentConfig = current!;
    const parentModel = parentConfig.models![0]!;
    expect(parentConfig.streamSimple).toBeDefined();
    unregisterCustomApis("fixture-extension-path");
    expect(getCustomApi(parentConfig.api!)).toBeDefined();
    isolatedHost = extensionHost(nativeStorage);
    await register(isolatedHost.api as never);
    await isolatedHost.events.get("session_start")!(undefined as never, isolatedHost.context() as never);
    await isolatedHost.events.get("session_shutdown")!();
    expect(getCustomApi(parentConfig.api!)).toBeDefined();
    expect(current?.api).toBe(parentConfig.api);
    cancelledHost = extensionHost(nativeStorage);
    attach(cancelledHost);
    await register(cancelledHost.api as never);
    expect(current?.api).not.toBe(parentConfig.api);
    await cancelledHost.events.get("session_shutdown")!(undefined as never, sharedContext as never);
    expect(current?.api).toBe(parentConfig.api);
    expect(getCustomApi(parentConfig.api!)).toBeDefined();
    await register(child.api as never);
    await child.events.get("session_start")!(undefined as never, sharedContext as never);
    const childConfig = current!;
    const childModel = childConfig.models![0]!;
    expect(childConfig.api).not.toBe(parentConfig.api);
    const childCallback = getCustomApi(childConfig.api!)!.streamSimple;
    await child.events.get("session_shutdown")!();
    expect(current?.api).toBe(parentConfig.api);
    expect(current?.models?.[0]?.id).toBe(parentModel.id);
    expect(() => childCallback(childModel as never, { messages: [], tools: [] } as never)).toThrow("binding is no longer active");
    expect(() => childCallback(parentModel as never, { messages: [], tools: [] } as never)).toThrow("guarded OmniRoute API");
    const parentCallback = getCustomApi(parentConfig.api!)!.streamSimple;
    const requestSeen = Promise.withResolvers<string | null>();
    const caller = new AbortController();
    const capture: typeof fetch = Object.assign(async (_input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      requestSeen.resolve(new Headers(init?.headers).get("authorization"));
      return new Response("data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
    }, { preconnect: globalThis.fetch.preconnect });
    const stream = parentCallback({ ...parentModel, provider: "omniroute", baseUrl: `${fixture.endpoint}/v1` } as never, { messages: [{ role: "user", content: [{ type: "text", text: "hello" }], timestamp: Date.now() }], tools: [] } as never, { fetch: capture, signal: caller.signal });
    expect(await requestSeen.promise).toBe(`Bearer ${RUNTIME_KEY}`);
    caller.abort();
    await stream.result();
  } finally {
    await cancelledHost?.events.get("session_shutdown")?.();
    await isolatedHost?.events.get("session_shutdown")?.();
    await child?.events.get("session_shutdown")?.();
    await parent?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});


test("resumed worker rebinds its retired API before inference without changing model identity", async () => {
  await isolated();
  const environment = { ...process.env };
  const row = { id: "fixture-model", reasoning: true, tool_calling: false, max_output_tokens: 512 };
  const fixture = integrationFixture({modelCatalog:{data:[row]}});
  let nativeStorage: AuthStorage | undefined;
  let host: ReturnType<typeof extensionHost> | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    host = extensionHost(nativeStorage);
    let config: ProviderConfig | undefined;
    host.api.registerProvider = (_id, next) => { config = next as ProviderConfig; };
    let selected: Model<Api> | undefined;
    let thinking: "high" | "medium" = "high";
    const api = { ...host.api,
      getThinkingLevel: () => thinking,
      setThinkingLevel: (level: "high" | "medium") => { thinking = level; },
      async setModel(model: Model<Api>) { selected = model; thinking = "medium"; return true; },
    };
    await register(api as never);
    await host.events.get("session_start")!(undefined as never, host.context());
    const live = { ...config!.models![0]!, provider: "omniroute", baseUrl: `${fixture.endpoint}/v1` } as Model<Api>;
    const retiredApi = "omniroute-native-guard-retired-worker" as Api;
    const retired = { ...live, api: retiredApi, maxTokens: 2048, supportsTools: true, headers: { "x-old": "discard" } };
    expect(getCustomApi(retiredApi)).toBeUndefined();
    const resumed = { ...host.context() as unknown as object, model: retired };
    await host.events.get("before_agent_start")!(undefined as never, resumed as never);
    expect(selected?.id).toBe(retired.id);
    expect(selected?.provider).toBe("omniroute");
    expect(selected?.api).toBe(config!.api);
    expect(thinking).toBe("high");
    expect(selected).toMatchObject({maxTokens:512,supportsTools:false});
    expect(selected?.headers).toBeUndefined();
    row.max_output_tokens = 256; row.tool_calling = true;
    await host.commands.get("omniroute")!.handler("refresh", host.context());
    await host.events.get("before_agent_start")!(undefined as never, { ...resumed, model: selected } as never);
    expect(selected).toMatchObject({maxTokens:256,supportsTools:true});
    const requests: string[] = [];
    const capture: typeof fetch = Object.assign(async (input: Parameters<typeof fetch>[0]) => {
      requests.push(String(input));
      const item = { id: "msg-rebound", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: "rebound", annotations: [] }] };
      const events = [
        { type: "response.created", response: { id: "resp-rebound", status: "in_progress" } },
        { type: "response.output_item.added", output_index: 0, item: { ...item, content: [] } },
        { type: "response.content_part.added", item_id: item.id, output_index: 0, content_index: 0, part: { type: "output_text", text: "", annotations: [] } },
        { type: "response.output_text.delta", item_id: item.id, output_index: 0, content_index: 0, delta: "rebound" },
        { type: "response.output_item.done", output_index: 0, item },
        { type: "response.completed", response: { id: "resp-rebound", status: "completed", output: [item], usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 } } },
      ];
      return new Response(events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
    }, { preconnect: globalThis.fetch.preconnect });
    const response = await streamSimple(selected!, { messages: [{ role: "user", content: "hello", timestamp: 1 }], tools: [] }, { fetch: capture, signal: AbortSignal.timeout(2000), maxHttpAttempts: 1 }).result();
    expect(response.stopReason).toBe("stop");
    expect(response.content).toEqual([expect.objectContaining({ type: "text", text: "rebound" })]);
    expect(requests).toEqual([`${fixture.endpoint}/v1/responses`]);
    selected = undefined;
    await host.events.get("before_agent_start")!(undefined as never, { ...resumed, model: { ...retired, provider: "another-provider" } } as never);
    expect(selected).toBeUndefined();
    await expect(Promise.resolve().then(() => host!.events.get("before_agent_start")!(undefined as never, { ...resumed, model: { ...retired, id: "not-in-live-catalog" } } as never))).rejects.toThrow("not in the active live catalog");
  } finally {
    await host?.events.get("session_shutdown")?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

function extensionHost(storage: AuthStorage, onSetActiveTools?: (names: string[]) => Promise<void>, onGetActiveTools?: () => void) {
  const commands = new Map<string, { handler: (args: string, context: never) => Promise<void> }>();
  const events = new Map<string, (...args: never[]) => unknown>();
  const toolNames = new Set<string>();
  const tools = new Map<string, { execute: (toolCallId: string, params: unknown, signal?: AbortSignal) => Promise<unknown> }>();
  const providerIds = new Set<string>();
  const providerConfigs = new Map<string, ProviderConfig>();
  let activeTools: string[] = [];
  const api = {
    zod: z,
    pi: { discoverAuthStorage: () => discoverAuthStorage(directory!, { cwd: directory! }) },
    registerCommand(name: string, command: { handler: (args: string, context: never) => Promise<void> }) { commands.set(name, command); },
    registerTool(tool: { name: string }) {
      toolNames.add(tool.name);
      const execute = (tool as unknown as { execute?: unknown }).execute;
      if (typeof execute === "function") {
        tools.set(tool.name, { execute: execute as (toolCallId: string, params: unknown, signal?: AbortSignal) => Promise<unknown> });
      }
    },
    getAllTools() { return [...toolNames].map(name => ({ name })); },
    getActiveTools() { onGetActiveTools?.(); return [...activeTools]; },
    async setActiveTools(names: string[]) { await onSetActiveTools?.(names); activeTools = [...names]; },
    registerProvider(id: string, config?: ProviderConfig) { providerIds.add(id); if (config) providerConfigs.set(id, config); },
    unregisterProvider(id: string) { providerIds.delete(id); providerConfigs.delete(id); },
    on(name: string, callback: (...args: never[]) => unknown) { events.set(name, callback); },
  };
  const context = (ui: Record<string, unknown> = {}) => ({
    mode: "tui",
    hasUI: true,
    cwd: directory,
    ui: { notify() {}, ...ui },
    modelRegistry: {
      authStorage: storage,
      getApiKeyForProvider: (provider: string) => storage.keys.get(provider),
    },
  }) as never;
  return { api, commands, events, context, activeTools: () => [...activeTools], activeProviders: () => [...providerIds], providerConfigs, tools };
}

async function startPendingNativeRestart(
  fixture: IntegrationFixture,
  options: { status?: "validated" | "unverified"; runtimeKey?: string } = {},
) {
  await isolated();
  const originalEnvironment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  cleanupIntegration = async () => {
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
    cleanupIntegration = undefined;
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    const storage = await discoverAuthStorage(directory!, { cwd: directory! });
    nativeStorage = storage;
    if (options.runtimeKey) {
      await storage.credentials.set("omniroute", { type: "api_key", key: options.runtimeKey, source: "login" });
    }
    await updateConfig(current => ({
      ...current,
      runtimeSource: "native",
      allowInsecureHttp: true,
      active: { endpoint: fixture.endpoint, generation: 2 },
      pending: { endpoint: fixture.endpoint, generation: 3, status: options.status ?? "validated" },
      invitationDismissed: true,
    }));

    const host = extensionHost(storage);
    await register(host.api as never);
    shutdown = host.events.get("session_shutdown");
    return { host, nativeStorage };
  } catch (error) {
    await cleanupIntegration?.();
    throw error;
  }
}

test("startup revalidates a persisted native credential for a validated pending binding", async () => {
  const fixture = integrationFixture();
  const runtimeKey = "fixture-restart-runtime-key";
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey });
  try {
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect(await loadConfig()).toMatchObject({ active: { endpoint: fixture.endpoint, generation: 3 } });
    expect((await loadConfig()).pending).toBeUndefined();
    expect(fixture.requests).toContainEqual({ path: "/api/cloud/auth", authorization: `Bearer ${runtimeKey}` });
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${runtimeKey}` });
    expect(host.providerConfigs.get("omniroute")?.models).toHaveLength(1);
  } finally {
    await cleanupIntegration?.();
  }
});

test("native sign-in persisted by OMP recovers after the extension restarts", async () => {
  const modelGate = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
  const fixture = integrationFixture({ modelGate, modelGateAfterRequests: 1 });
  const runtimeKey = "fixture-native-login-restart-key";
  await isolated();
  const originalEnvironment = { ...process.env };
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  cleanupIntegration = async () => {
    modelGate.release.resolve();
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
    cleanupIntegration = undefined;
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const initialHost = extensionHost(nativeStorage);
    await register(initialHost.api as never);
    shutdown = initialHost.events.get("session_shutdown");
    await initialHost.events.get("session_start")!(undefined as never, initialHost.context() as never);

    const login = initialHost.providerConfigs.get("omniroute")?.oauth?.login;
    if (!login) throw new Error("native provider login was not registered");
    const returnedKey = await login({
      onAuth() {},
      onPrompt: async options => options.secret
        ? runtimeKey
        : options.message.startsWith("Allow insecure remote HTTP") ? "yes" : fixture.endpoint,
      onProgress() {},
    });
    if (typeof returnedKey !== "string") throw new Error("native login returned structured credentials");
    expect(returnedKey).toBe(runtimeKey);
    expect(await loadConfig()).toMatchObject({
      runtimeSource: "native",
      pending: { endpoint: fixture.endpoint, generation: 1, status: "validated" },
    });

    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: returnedKey, source: "login" });
    await modelGate.started.promise;
    await shutdown?.();
    modelGate.release.resolve();

    const restartedHost = extensionHost(nativeStorage);
    await register(restartedHost.api as never);
    shutdown = restartedHost.events.get("session_shutdown");
    await restartedHost.events.get("session_start")!(undefined as never, restartedHost.context() as never);

    const restored = await loadConfig();
    expect(restored).toMatchObject({ active: { endpoint: fixture.endpoint, generation: 1 } });
    expect(restored.pending).toBeUndefined();
    expect(fixture.requests).toContainEqual({ path: "/api/cloud/auth", authorization: `Bearer ${runtimeKey}` });
    expect(restartedHost.providerConfigs.get("omniroute")?.models).toHaveLength(1);
    expect(await readFile(getConfigPath(), "utf8")).not.toContain(runtimeKey);
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup leaves missing pending native credentials inactive", async () => {
  const fixture = integrationFixture();
  const { host } = await startPendingNativeRestart(fixture);
  try {
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect((await loadConfig()).pending).toMatchObject({ generation: 3, status: "validated" });
    expect(fixture.requests).toEqual([]);
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup does not recover an unverified pending native credential", async () => {
  const fixture = integrationFixture();
  const { host } = await startPendingNativeRestart(fixture, {
    status: "unverified",
    runtimeKey: "fixture-unverified-runtime-key",
  });
  try {
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect((await loadConfig()).pending).toMatchObject({ generation: 3, status: "unverified" });
    expect(fixture.requests).toEqual([]);
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup keeps rejected persisted native credentials pending", async () => {
  const fixture = integrationFixture({ authStatus: 401 });
  const runtimeKey = "fixture-rejected-runtime-key";
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey });
  try {
    const notices: string[] = [];
    await host.events.get("session_start")!(undefined as never, host.context({ notify(message: string) { notices.push(message); } }) as never);
    expect((await loadConfig()).pending).toMatchObject({ generation: 3, status: "validated" });
    expect(fixture.requests).toEqual([{ path: "/api/cloud/auth", authorization: `Bearer ${runtimeKey}` }]);
    expect(host.providerConfigs.get("omniroute")?.models ?? []).toEqual([]);
    expect(notices.join(" ")).toContain("rejected");
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup does not activate a pending credential when live catalog discovery fails", async () => {
  const fixture = integrationFixture({ modelStatus: 503 });
  const runtimeKey = "fixture-catalog-failure-runtime-key";
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey });
  try {
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect((await loadConfig()).pending).toMatchObject({ generation: 3, status: "validated" });
    expect(fixture.requests.some(request => request.path === "/api/cloud/auth" && request.authorization === `Bearer ${runtimeKey}`)).toBe(true);
    expect(fixture.requests.some(request => request.path === "/v1/models" && request.authorization === `Bearer ${runtimeKey}`)).toBe(true);
    expect(host.providerConfigs.get("omniroute")?.models ?? []).toEqual([]);
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup rejects a native credential replacement during protected verification", async () => {
  const authGate = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
  const previousKey = "fixture-previous-runtime-key";
  const replacementKey = "fixture-replacement-runtime-key";
  const fixture = integrationFixture({ authGate, rejectedKeys: [replacementKey] });
  const { host, nativeStorage } = await startPendingNativeRestart(fixture, { runtimeKey: previousKey });
  try {
    const starting = host.events.get("session_start")!(undefined as never, host.context() as never);
    await authGate.started.promise;
    await nativeStorage!.credentials.set("omniroute", { type: "api_key", key: replacementKey, source: "login" });
    authGate.release.resolve();
    await starting;
    await host.commands.get("omniroute")!.handler("refresh", host.context());

    expect((await loadConfig()).pending).toMatchObject({ generation: 3, status: "validated" });
    expect(fixture.requests.some(request => request.path === "/api/cloud/auth" && request.authorization === `Bearer ${previousKey}`)).toBe(true);
    expect(fixture.requests.some(request => request.path === "/api/cloud/auth" && request.authorization === `Bearer ${replacementKey}`)).toBe(true);
    expect(host.providerConfigs.get("omniroute")?.models ?? []).toEqual([]);
  } finally {
    authGate.release.resolve();
    await cleanupIntegration?.();
  }
});

test("startup activates a verified credential with an empty live catalog as no-models", async () => {
  const fixture = integrationFixture({ modelCatalog: { data: [] } });
  const runtimeKey = "fixture-empty-catalog-runtime-key";
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey });
  try {
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect(await loadConfig()).toMatchObject({ active: { endpoint: fixture.endpoint, generation: 3 } });
    expect((await loadConfig()).pending).toBeUndefined();
    expect(host.providerConfigs.get("omniroute")?.models).toHaveLength(0);
    const notices: string[] = [];
    await host.commands.get("omniroute")!.handler("status", host.context({ notify(message: string) { notices.push(message); } }));
    expect(notices.join(" ")).toContain("no chat-compatible models");
  } finally {
    await cleanupIntegration?.();
  }
});

test("startup abandons pending recovery when the binding changes during credential verification", async () => {
  const authGate = { started: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
  const fixture = integrationFixture({ authGate });
  const runtimeKey = "fixture-racing-runtime-key";
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey });
  try {
    const starting = host.events.get("session_start")!(undefined as never, host.context() as never);
    await authGate.started.promise;
    await updateConfig(current => ({
      ...current,
      pending: { endpoint: "https://replacement.example", generation: 4, status: "validated" },
    }));
    authGate.release.resolve();
    await starting;
    expect(await loadConfig()).toMatchObject({
      active: { endpoint: fixture.endpoint, generation: 2 },
      pending: { endpoint: "https://replacement.example", generation: 4, status: "validated" },
    });
    expect(fixture.requests).toEqual([{ path: "/api/cloud/auth", authorization: `Bearer ${runtimeKey}` }]);
    expect(host.providerConfigs.get("omniroute")?.models ?? []).toEqual([]);
  } finally {
    authGate.release.resolve();
    await cleanupIntegration?.();
  }
});

test("an idle selected combo follows membership changes before a prompt without changing model IDs", async () => {
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  const nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
  const host = extensionHost(nativeStorage);
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    fixture.setCapabilities({ reasoning: true, effort_tiers: ["low", "medium", "high", "xhigh", "max"], vision: true });
    const messages: string[] = [];
    const ctx = host.context({ notify(message: string) { messages.push(message); } }) as { modelRegistry: object };
    const find = () => ({ ...host.providerConfigs.get("omniroute")?.models?.[0], api: host.providerConfigs.get("omniroute")?.api, provider: "omniroute", baseUrl: `${fixture.endpoint}/v1` });
    let selected = find();
    let changes = 0;
    Object.assign(host.api, { async setModel(next: typeof selected) { selected = next; changes++; return true; } });
    Object.assign(ctx.modelRegistry, { find });
    Object.assign(ctx, { isIdle: () => true, models: { current: () => selected } });
    Object.defineProperty(ctx, "model", { get: () => selected });
    await register(host.api as never);
    selected = find();
    await host.events.get("session_start")!(undefined as never, ctx as never);
    expect(selected.thinking?.efforts.join(",")).toBe("low,medium,high,xhigh,max");
    fixture.setCapabilities({ thinking: true, effort_tiers: ["low", "high"], tool_calling: false, vision: false, structured_output: true });
    await host.events.get("before_agent_start")!(undefined as never, ctx as never);
    expect(selected).toMatchObject({ id: "fixture-model", input: ["text"], supportsTools: false, thinking: { efforts: ["low", "high"] } });
    await host.commands.get("omniroute")!.handler("capabilities fixture-model", ctx as never);
    expect(messages.at(-1)).toContain("Efforts: low, high");
    expect(messages.at(-1)).toContain("tool_calling: no");
    expect(messages.at(-1)).toContain("structured_output: yes");
    expect(changes).toBe(1);
    fixture.setCapabilities({ reasoning: true, effort_tiers: [] });
    await host.commands.get("omniroute")!.handler("refresh", ctx as never);
    expect(selected.reasoning).toBe(false);
    expect(selected.thinking).toBeUndefined();
    fixture.setModels(200, true);
    await expect(Promise.resolve(host.events.get("before_agent_start")!(undefined as never, ctx as never)))
      .rejects.toThrow("not in the active live catalog");
    expect(find().id).toBeUndefined();
    expect(changes).toBe(2);
  } finally {
    await host.events.get("session_shutdown")?.();
    nativeStorage.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("overlapping shutdowns retire owners before delayed or rejected administration cleanup", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const environment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  try {
    for (const name of Object.keys(process.env)) if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, adminEnabled: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    for (const reject of [false, true]) {
      const entered = Promise.withResolvers<void>();
      const release = Promise.withResolvers<void>();
      const parent = extensionHost(nativeStorage);
      const middle = extensionHost(nativeStorage, async names => {
        if (names.length) { entered.resolve(); await release.promise; }
      });
      const child = extensionHost(nativeStorage);
      const sharedContext = parent.context();
      let current: ProviderConfig | undefined;
      for (const host of [parent, middle, child]) {
        host.api.registerProvider = (_id, config) => { current = config as ProviderConfig; };
        host.api.unregisterProvider = () => { current = undefined; };
      }
      await register(parent.api as never);
      await parent.events.get("session_start")!(undefined as never, sharedContext);
      const parentConfig = current!;
      await register(middle.api as never);
      const middleStart = Promise.resolve(middle.events.get("session_start")!(undefined as never, sharedContext));
      await entered.promise;
      const middleConfig = current!;
      await register(child.api as never);
      await child.events.get("session_start")!(undefined as never, sharedContext);
      const middleShutdown = Promise.resolve(middle.events.get("session_shutdown")!(undefined as never, sharedContext));
      await child.events.get("session_shutdown")!(undefined as never, sharedContext);
      expect(current?.api).toBe(parentConfig.api);
      expect(getCustomApi(parentConfig.api!)).toBeDefined();
      expect(getCustomApi(middleConfig.api!)).toBeUndefined();
      await child.events.get("session_shutdown")!(undefined as never, sharedContext);
      expect(current?.api).toBe(parentConfig.api);
      if (reject) release.reject(new Error("fixture cleanup failure"));
      else release.resolve();
      await middleStart;
      await middleShutdown;
      expect(current?.api).toBe(parentConfig.api);
      await parent.events.get("session_shutdown")!(undefined as never, sharedContext);
      expect(current).toBeUndefined();
    }
  } finally {
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = environment;
  }
});

test("pre-enabled administration defers host action methods until session start and rebinds on restart", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    }
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    process.env.OMP_OMNIROUTE_ADMIN_API_KEY = "fixture-admin-key";
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, adminEnabled: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    let hostReady = false;
    const host = extensionHost(nativeStorage, undefined, () => {
      if (!hostReady) throw new Error("Extension runtime not initialized. Action methods cannot be called during extension loading.");
    });
    await register(host.api as never);
    expect(host.commands.get("omniroute")).toBe(host.commands.get("cruxomni"));
    expect(host.commands.get("omniroute-admin")).toBe(host.commands.get("cruxomni-admin"));
    expect(host.commands.get("omniroute-pricing")).toBe(host.commands.get("cruxomni-pricing"));
    hostReady = true;
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    shutdown = host.events.get("session_shutdown");
    const notices: string[] = [];
    const readContext = host.context({
      notify(message: string) { notices.push(message); },
      async custom(factory: (...args: never[]) => { onSubmit(value: string): void }) {
        const { promise, resolve } = Promise.withResolvers<string | undefined>();
        const input = factory(undefined as never, undefined as never, undefined as never, resolve as never);
        input.onSubmit("{}");
        return promise;
      },
    });
    const read = async () => host.commands.get("cruxomni-admin")!.handler("GET /api/fallback/chains", readContext);
    await read();
    expect(fixture.requests.filter(request => request.path === "/api/fallback/chains")).toEqual([
      { path: "/api/fallback/chains", authorization: "Bearer fixture-admin-key" },
    ]);

    await shutdown?.();
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    await read();
    expect(fixture.requests.filter(request => request.path === "/api/fallback/chains")).toEqual([
      { path: "/api/fallback/chains", authorization: "Bearer fixture-admin-key" },
      { path: "/api/fallback/chains", authorization: "Bearer fixture-admin-key" },
    ]);
    expect(notices.filter(message => message.startsWith("read result for GET /api/fallback/chains"))).toHaveLength(2);
    expect(notices.some(message => message.includes("requires a source-qualified management credential"))).toBe(false);
    expect(new Set(host.activeTools()).size).toBe(host.activeTools().length);
    expect(host.activeProviders()).toEqual(["omniroute"]);
  } finally {
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
  }
});

test("failed administration initialization and cleanup cannot poison the next command", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  let failHostActions = true;
  let hostActionCalls = 0;
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    }
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    process.env.OMP_OMNIROUTE_ADMIN_API_KEY = "fixture-admin-key";
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const host = extensionHost(nativeStorage, undefined, () => {
      if (failHostActions) {
        hostActionCalls++;
        throw Object.assign(new Error("host actions unavailable"), {
          code: hostActionCalls === 1 ? "initialization_failed" : "cleanup_failed",
        });
      }
    });
    await register(host.api as never);
    shutdown = host.events.get("session_shutdown");
    const notices: string[] = [];
    const context = host.context({
      notify(message: string) { notices.push(message); },
      async confirm() { return true; },
      async custom(factory: (...args: never[]) => { onSubmit(value: string): void }) {
        const { promise, resolve } = Promise.withResolvers<string | undefined>();
        const input = factory(undefined as never, undefined as never, undefined as never, resolve as never);
        input.onSubmit("{}");
        return promise;
      },
    });
    const admin = host.commands.get("cruxomni-admin")!;
    await admin.handler("enable", context);
    expect(notices).toContain("omniroute operations unavailable (initialization_failed); no request was sent");
    expect(hostActionCalls).toBeGreaterThan(1);
    expect((await loadConfig()).adminEnabled).toBe(false);

    failHostActions = false;
    await admin.handler("enable", context);
    expect((await loadConfig()).adminEnabled).toBe(true);
    await admin.handler("GET /api/fallback/chains", context);
    expect(fixture.requests.filter(request => request.path === "/api/fallback/chains")).toEqual([
      { path: "/api/fallback/chains", authorization: "Bearer fixture-admin-key" },
    ]);
    expect(notices.some(message => message.includes("requires a source-qualified management credential"))).toBe(false);
  } finally {
    failHostActions = false;
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
  }
});

test("an in-flight administration creator cannot replace the runtime after restart", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let firstActivation = true;
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_")) delete process.env[name];
    }
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    process.env.OMP_OMNIROUTE_ADMIN_API_KEY = "fixture-admin-key";
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, adminEnabled: true, invitationDismissed: true }));
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    const host = extensionHost(nativeStorage, async () => {
      if (!firstActivation) return;
      firstActivation = false;
      entered.resolve();
      await release.promise;
    });
    await register(host.api as never);
    const starting = Promise.resolve(host.events.get("session_start")!(undefined as never, host.context() as never));
    await Promise.race([
      entered.promise,
      Bun.sleep(3_000).then(() => { throw new Error("administration activation did not begin"); }),
    ]);
    shutdown = host.events.get("session_shutdown");
    const retiring = Promise.resolve(shutdown?.());
    const restarting = Promise.resolve(host.events.get("session_start")!(undefined as never, host.context() as never));
    release.resolve();
    await Promise.all([starting, retiring, restarting]);

    const notices: string[] = [];
    const readContext = host.context({
      notify(message: string) { notices.push(message); },
      async custom(factory: (...args: never[]) => { onSubmit(value: string): void }) {
        const { promise, resolve } = Promise.withResolvers<string | undefined>();
        const input = factory(undefined as never, undefined as never, undefined as never, resolve as never);
        input.onSubmit("{}");
        return promise;
      },
    });
    await host.commands.get("cruxomni-admin")!.handler("GET /api/fallback/chains", readContext);
    expect(fixture.requests.filter(request => request.path === "/api/fallback/chains")).toEqual([
      { path: "/api/fallback/chains", authorization: "Bearer fixture-admin-key" },
    ]);
    expect(notices.some(message => message.includes("requires a source-qualified management credential"))).toBe(false);
    expect(new Set(host.activeTools()).size).toBe(host.activeTools().length);
    expect(host.activeProviders()).toEqual(["omniroute"]);
  } finally {
    release.resolve();
    await shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
  }
});

test("session-only secrets vanish on restart and never enter profile files", async () => {
  await isolated(); const { store, rows } = storage(); const credentials = new OptionalCredentials();
  await credentials.save("metadata", key, binding, false, store);
  expect(await credentials.resolve("metadata", binding, store)).toEqual(key);
  expect(await new OptionalCredentials().resolve("metadata", binding, store)).toBeUndefined();
  expect(rows).toHaveLength(0);
  expect(JSON.stringify(await loadConfig())).not.toContain(key.value);
});

test("remembered credentials survive restart but reject endpoint or generation drift", async () => {
  await isolated(); const { store } = storage();
  await new OptionalCredentials().save("metadata", key, binding, true, store);
  expect(await new OptionalCredentials().resolve("metadata", binding, store)).toEqual(key);
  expect(await new OptionalCredentials().resolve("metadata", { ...binding, generation: 2 }, store)).toBeUndefined();
  expect(await new OptionalCredentials().resolve("metadata", { ...binding, endpoint: "https://other.example" }, store)).toBeUndefined();
  expect(await readFile(getConfigPath(), "utf8")).not.toContain(key.value);
});

test("forget removes only the selected owned record", async () => {
  await isolated(); const { store, rows } = storage(); const credentials = new OptionalCredentials();
  await store.credentials.set("unrelated", { type: "api_key", key: "fixture-unrelated" });
  await credentials.save("admin", key, binding, true, store);
  await credentials.forget("admin", store);
  expect(rows.map(row => row.provider)).toEqual(["unrelated"]);
  expect(await credentials.resolve("admin", binding, store)).toBeUndefined();
});

test("failed remembered persistence never silently downgrades to a session credential", async () => {
  await isolated(); const { store } = storage(); store.credentials.set = async () => { throw new Error("broker unavailable"); };
  const credentials = new OptionalCredentials();
  await expect(credentials.save("admin", key, binding, true, store)).rejects.toThrow("not activated");
  expect(await credentials.resolve("admin", binding, store)).toBeUndefined();
});

test("configuration conflict after secret persistence leaves no usable credential", async () => {
  await isolated(); const { store, rows } = storage(); const set = store.credentials.set;
  store.credentials.set = async (provider, credential) => { await set(provider, credential); await updateConfig(config => ({ ...config, invitationDismissed: true })); };
  const credentials = new OptionalCredentials();
  await expect(credentials.save("metadata", key, binding, true, store)).rejects.toThrow("not activated");
  expect(rows).toHaveLength(0);
  expect((await loadConfig()).optionalCredentials?.metadata?.state).toBe("pending");
  expect(await credentials.resolve("metadata", binding, store)).toBeUndefined();
  await credentials.forget("metadata", store);
  expect((await loadConfig()).optionalCredentials?.metadata).toBeUndefined();
});

test("an unreleased older config version is unsupported and remains untouched", async () => {
  await isolated(); await updateConfig(config => config);
  const original = (await readFile(getConfigPath(), "utf8")).replace('"version": 2', '"version": 1');
  await writeFile(getConfigPath(), original);
  await expect(loadConfig()).rejects.toMatchObject({ code: "corrupt-config" });
  expect(await readFile(getConfigPath(), "utf8")).toBe(original);
});

test("corrupt, unsupported and insecure configuration registers diagnostics only", async () => {
  await isolated(); await updateConfig(config => config);
  const baseline = await readFile(getConfigPath(), "utf8");
  for (const candidate of ["{invalid", baseline.replace('"version": 2', '"version": 99'), baseline]) {
    await writeFile(getConfigPath(), candidate); await chmod(getConfigPath(), candidate === baseline ? 0o644 : 0o600);
    let providers = 0; const commands = new Map<string, unknown>();
    await register({ registerCommand(name: string, command: unknown) { commands.set(name, command); }, registerProvider() { providers++; } } as never);
    expect(providers).toBe(0); expect(commands.has("cruxomni")).toBe(true);
    expect(commands.get("omniroute")).toBe(commands.get("cruxomni"));
    expect(await readFile(getConfigPath(), "utf8")).toBe(candidate);
  }
});

test("an interrupted transaction lock blocks reads and provider registration", async () => {
  await isolated();
  await updateConfig(config => ({ ...config, invitationDismissed: true }));
  const configDirectory = join(directory!, "omniroute");
  await writeFile(join(configDirectory, ".config.lock"), "interrupted\n", { mode: 0o600 });
  await expect(loadConfig()).rejects.toMatchObject({ code: "config-conflict" });
  let providers = 0;
  const commands: string[] = [];
  await register({ registerCommand(name: string) { commands.push(name); }, registerProvider() { providers++; } } as never,
    );
  expect(providers).toBe(0);
  expect(commands).toContain("cruxomni");
});

test("explicit absent-file expectation rejects a concurrent first writer", async () => {
  await isolated();
  const stale = await loadConfig();
  expect(stale.revision).toBeUndefined();
  await updateConfig(current => ({ ...current, invitationDismissed: true }), { expectedRevision: null });
  await expect(updateConfig(current => ({ ...current, adminEnabled: true }), { expectedRevision: null }))
    .rejects.toMatchObject({ code: "config-conflict" });
  const current = await loadConfig();
  expect(current.invitationDismissed).toBe(true);
  expect(current.adminEnabled).toBe(false);
});

test("remembered metadata enrichment uses the persisted source binding through the registered provider", async () => {
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  cleanupIntegration = () => {
    shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
    cleanupIntegration = undefined;
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;
    const sourceBinding = resolveEnvironmentBinding(await loadConfig());
    expect(sourceBinding).toBeDefined();
    await new OptionalCredentials().save("metadata", { kind: "apiKey", value: METADATA_KEY },
      { endpoint: sourceBinding!.endpoint, generation: sourceBinding!.generation }, true, nativeStorage);
    expect((await loadConfig()).optionalCredentials?.metadata?.generation).toBe(sourceBinding!.generation);
    expect(nativeStorage.credentials.list().some(row => row.credential.type === "api_key" && row.credential.key === METADATA_KEY)).toBe(true);

    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    expect(host.providerConfigs.get("omniroute")?.oauth?.name).toBe("Crux OmniRoute Provider");
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` });
    shutdown = host.events.get("session_shutdown");
    await host.commands.get("cruxomni")!.handler("status", host.context() as never);

    const metadata = await fixture.metadataRequest;
    expect(metadata).toEqual({ path: "/api/models/catalog", authorization: `Bearer ${METADATA_KEY}` });
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` });
    expect(fixture.requests.filter(request => request.path === "/api/models/catalog")).toHaveLength(1);
    expect(fixture.requests.some(request => request.authorization === `Bearer ${RUNTIME_KEY}` && request.path === "/api/models/catalog")).toBe(false);
    expect(fixture.requests.some(request => request.authorization === `Bearer ${METADATA_KEY}` && request.path === "/v1/models")).toBe(false);
  } finally {
    await cleanupIntegration?.();
  }
});

test("native endpoint switching blocks optional environment secrets bound to a different gateway", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  let adminRuntime: ReturnType<typeof createAdminRuntime> | undefined;
  cleanupIntegration = async () => {
    cleanupIntegration = undefined;
    try {
      try { await shutdown?.(); }
      finally { await adminRuntime?.shutdown(); }
    } finally {
      nativeStorage?.close();
      fixture.server.stop(true);
      process.env = originalEnvironment;
    }
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    process.env.OMP_OMNIROUTE_BASE_URL = "https://old-environment.example";
    process.env.OMP_OMNIROUTE_API_KEY = "fixture-old-runtime-key";
    process.env.OMP_OMNIROUTE_METADATA_API_KEY = "fixture-old-metadata-key";
    process.env.OMP_OMNIROUTE_ADMIN_API_KEY = "fixture-old-admin-key";
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: "fixture-native-runtime-key", source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true,
      active: { endpoint: fixture.endpoint, generation: 1 }, adminEnabled: true, invitationDismissed: true }));
    expect((await loadConfig()).adminEnabled).toBe(true);
    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    shutdown = host.events.get("session_shutdown");
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: "Bearer fixture-native-runtime-key" });
    expect(fixture.requests.some(request => request.path === "/api/models/catalog")).toBe(false);
    adminRuntime = createAdminRuntime({
      pi: host.api as never,
      credentials: new OptionalCredentials(),
      context: () => host.context(),
      binding: () => undefined,
      bindingSignal: () => undefined,
      stopped: () => false,
      onConfig() {},
    });
    await adminRuntime.synchronize(await loadConfig());
    await expect(adminRuntime.executor.read("GET /api/fallback/chains", {}, { profileId: "omniroute", endpoint: fixture.endpoint }))
      .resolves.toBeDefined();
    const localRead = fixture.requests.find(request => request.path === "/api/fallback/chains");
    expect(localRead).toBeDefined();
    expect(localRead?.authorization).toBeNull();
    expect(fixture.requests.some(request => request.authorization === "Bearer fixture-old-metadata-key" || request.authorization === "Bearer fixture-old-admin-key")).toBe(false);
    expect(process.env.OMP_OMNIROUTE_ADMIN_API_KEY).toBe("fixture-old-admin-key");
  } finally {
    await cleanupIntegration?.();
  }
});

test("native-only profiles retain optional metadata environment credentials when no runtime override exists", async () => {
  useFallbackFixtureRegistry();
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  let adminRuntime: ReturnType<typeof createAdminRuntime> | undefined;
  cleanupIntegration = async () => {
    cleanupIntegration = undefined;
    try {
      try { await shutdown?.(); }
      finally { await adminRuntime?.shutdown(); }
    } finally {
      nativeStorage?.close();
      fixture.server.stop(true);
      process.env = originalEnvironment;
    }
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    process.env.OMP_OMNIROUTE_METADATA_API_KEY = METADATA_KEY;
    process.env.OMP_OMNIROUTE_ADMIN_API_KEY = "fixture-native-admin-key";
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await nativeStorage.credentials.set("omniroute", { type: "api_key", key: "fixture-native-runtime-key", source: "login" });
    await updateConfig(current => ({ ...current, runtimeSource: "native", allowInsecureHttp: true,
      active: { endpoint: fixture.endpoint, generation: 1 }, adminEnabled: true, invitationDismissed: true }));
    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    shutdown = host.events.get("session_shutdown");
    await host.events.get("session_start")!(undefined as never, host.context() as never);
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: "Bearer fixture-native-runtime-key" });
    await fixture.metadataRequest;
    expect(fixture.requests).toContainEqual({ path: "/api/models/catalog", authorization: `Bearer ${METADATA_KEY}` });
    adminRuntime = createAdminRuntime({
      pi: host.api as never,
      credentials: new OptionalCredentials(),
      context: () => host.context(),
      binding: () => undefined,
      bindingSignal: () => undefined,
      stopped: () => false,
      onConfig() {},
    });
    await adminRuntime.synchronize(await loadConfig());
    await adminRuntime.executor.read("GET /api/fallback/chains", {}, { profileId: "omniroute", endpoint: fixture.endpoint });
    expect(fixture.requests).toContainEqual({ path: "/api/fallback/chains", authorization: "Bearer fixture-native-admin-key" });
  } finally {
    await cleanupIntegration?.();
  }
});

test("session-only metadata saved through the registered wizard authorizes explicit refresh without persistence", async () => {
  await isolated();
  const originalEnvironment = { ...process.env };
  const fixture = integrationFixture();
  let nativeStorage: AuthStorage | undefined;
  let shutdown: (() => unknown) | undefined;
  cleanupIntegration = () => {
    shutdown?.();
    nativeStorage?.close();
    fixture.server.stop(true);
    process.env = originalEnvironment;
    cleanupIntegration = undefined;
  };
  try {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("OMP_OMNIROUTE_") || name.startsWith("OMP_AUTH_BROKER_")) delete process.env[name];
    }
    nativeStorage = await discoverAuthStorage(directory!, { cwd: directory! });
    await updateConfig(current => ({ ...current, allowInsecureHttp: true, invitationDismissed: true }));
    process.env.OMP_OMNIROUTE_BASE_URL = fixture.endpoint;
    process.env.OMP_OMNIROUTE_API_KEY = RUNTIME_KEY;

    const host = extensionHost(nativeStorage);
    await register(host.api as never);
    shutdown = host.events.get("session_shutdown");
    const choices = ["Metadata (optional)", "Set credential", "This session only", "Finish"];
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` });
    const ui = {
      async select() { return choices.shift(); },
      async confirm() { return true; },
      async custom(factory: (...args: never[]) => { onSubmit(value: string): void }) {
        const { promise, resolve } = Promise.withResolvers<string | undefined>();
        const input = factory(undefined as never, undefined as never, undefined as never, resolve as never);
        input.onSubmit(METADATA_KEY);
        return promise;
      },
    };
    await host.commands.get("cruxomni")!.handler("setup", host.context(ui) as never);

    const metadata = await fixture.metadataRequest;
    expect(metadata).toEqual({ path: "/api/models/catalog", authorization: `Bearer ${METADATA_KEY}` });
    expect(fixture.requests).toContainEqual({ path: "/v1/models", authorization: `Bearer ${RUNTIME_KEY}` });
    expect(fixture.requests.filter(request => request.path === "/api/models/catalog")).toHaveLength(1);
    expect(fixture.requests.some(request => request.authorization === `Bearer ${RUNTIME_KEY}` && request.path === "/api/models/catalog")).toBe(false);
    expect(fixture.requests.some(request => request.authorization === `Bearer ${METADATA_KEY}` && request.path === "/v1/models")).toBe(false);

    const current = await loadConfig();
    expect(current.optionalCredentials?.metadata).toBeUndefined();
    expect(await readFile(getConfigPath(), "utf8")).not.toContain(METADATA_KEY);
    expect(nativeStorage.credentials.list().some(row =>
      row.credential.type === "api_key" && row.credential.key === METADATA_KEY,
    )).toBe(false);
  } finally {
    cleanupIntegration?.();
  }
});

test("pending activation and published roster use complete pages with opaque cursors", async () => {
  const seen: (string|null)[] = [];
  const fixture = integrationFixture({ catalogPage(url) {
    const after = url.searchParams.get("after"); seen.push(after);
    if (!after) return Response.json({data:[{id:"auto/a+b", supported_endpoints:["chat"],api_format:"responses",capabilities:{tool_calling:false,vision:true,reasoning:true,effort_tiers:["high","none","low"]},max_input_tokens:8192,max_output_tokens:1024}],has_more:true,last_id:"auto/a+b"});
    return Response.json({data:[{id:"p/e",type:"embedding"}, ...["speech","transcription"].map(subtype => ({id:"p/a",type:"audio",owned_by:"p",subtype}))],has_more:false});
  }});
  const { host } = await startPendingNativeRestart(fixture, { runtimeKey: RUNTIME_KEY });
  await host.events.get("session_start")!(undefined as never, host.context());
  const models = host.providerConfigs.get("omniroute")?.models;
  expect(models?.map(m => m.id)).toEqual(["auto/a+b"]);
  expect(models?.[0]).toMatchObject({input:["text","image"],supportsTools:false,thinking:{efforts:["low","high"]},contextWindow:8192,maxTokens:1024});
  expect(seen).toEqual([null,"auto/a+b",null,"auto/a+b"]);
});

function runtimeUI(notices: string[], confirm: () => Promise<boolean>) {
  return {
    notify(message: string) { notices.push(message); },
    input: async () => "hello",
    select: async (title: string, options: string[], {signal}: {signal: AbortSignal}) => {
      if (title === "OmniRoute request in progress") {
        await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), {once:true}));
        return undefined;
      }
      return options[0];
    },
    confirm,
  };
}

test("guided runtime aliases: capability report is offline, specialty dispatch private, usage isolated", async () => {
  const notices: string[] = [];
  const posts: unknown[] = [];
  let deny = false;
  const fixture = integrationFixture({modelCatalog:{data:[{id:"fixture/embed",type:"embedding"}]}, async runtime(req) {
    const url = new URL(req.url);
    if (url.pathname === "/v1/me/usage" && url.search === "?range=7d") return deny ? new Response(null,{status:403}) : Response.json({range:"7d",summary:{requests:3,promptTokens:3,completionTokens:1,totalTokens:4,costUsd:0.2,listPriceUsd:0.4},coverage:{truncatedByRetention:true}});
    posts.push([url.pathname, req.method, req.headers.get("authorization"), await req.json()]);
    return Response.json({data:[{index:0,embedding:[0.25,-0.5]}],headers:{secret:"unsafe"}});
  }});
  const {host} = await startPendingNativeRestart(fixture,{runtimeKey:RUNTIME_KEY});
  let yes = false;
  const ctx = host.context(runtimeUI(notices,async()=>yes));
  await host.events.get("session_start")!(undefined as never,ctx);
  expect(host.providerConfigs.get("omniroute")?.models).toEqual([]);
  const primary = host.commands.get("omniroute")!, alias = host.commands.get("cruxomni")!;
  const start = fixture.requests.length;
  await primary.handler("capabilities fixture/embed",ctx);
  expect(notices.join(" ")).toContain("Commands: embed");
  await primary.handler("run embed hello",ctx);
  await alias.handler("run --help",ctx);
  await alias.handler("run embed",{...ctx as object,hasUI:false,mode:"rpc"} as never);
  expect(fixture.requests).toHaveLength(start);
  await alias.handler("run embed",ctx);
  expect(posts).toEqual([]);
  yes = true;
  await primary.handler("run embed",ctx);
  expect(posts).toEqual([["/v1/embeddings","POST","Bearer " + RUNTIME_KEY,{model:"fixture/embed",input:"hello",encoding_format:"float"}]]);
  const results = join(dirname(getConfigPath()),"results");
  const paths = await readdir(results);
  expect(paths).toHaveLength(1);
  expect(JSON.parse(await readFile(join(results, paths[0]!,"result.json"),"utf8"))).toEqual([{index:0,embedding:[0.25,-0.5]}]);
  await alias.handler("usage 7d",ctx);
  deny = true;
  await primary.handler("usage 7d",ctx);
  const output = notices.join(" ");
  expect(output).toContain("Embedding saved: dimensions=2");
  expect(output).toContain("Cost: "); expect(output).toContain("List price: "); expect(output).toContain("Truncated by retention: yes");
  expect(output).toContain("usage unavailable for this key");
  for (const secret of [RUNTIME_KEY,"unsafe",results,"hello","0.25"]) expect(output).not.toContain(secret);
});

for (const stop of ["cancel","refresh","rotation","pending","shutdown"] as const) test("runtime confirmation cannot outlive " + stop,async()=>{
  const fixture = integrationFixture({modelCatalog:{data:[{id:"fixture/embed",type:"embedding"}]}});
  const {host,nativeStorage} = await startPendingNativeRestart(fixture,{runtimeKey:RUNTIME_KEY});
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<boolean>();
  const notices: string[] = [];
  const ctx = host.context(runtimeUI(notices,async()=>{entered.resolve();return release.promise;}));
  await host.events.get("session_start")!(undefined as never,ctx);
  const command = host.commands.get("omniroute")!;
  const run = command.handler("run embed",ctx);
  await entered.promise;
  await command.handler("usage",ctx);
  expect(notices).toContain("runtime_busy");
  if (stop === "shutdown") await host.events.get("session_shutdown")!();
  else if (stop === "rotation") await nativeStorage!.credentials.set("omniroute",{type:"api_key",key:"fixture-other-key",source:"login"});
  else if (stop === "pending") {
    await updateConfig(current => ({ ...current, pending: { endpoint: fixture.endpoint, generation: 4, status: "unverified" } }));
    await command.handler("refresh", ctx);
  }
  else await command.handler(stop,ctx);
  release.resolve(true); await run;
  expect(fixture.requests.some(req=>req.path === "/v1/embeddings")).toBe(false);
});

test("Escape during upload transfer aborts one request without saving or retrying",async()=>{
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<Response>();
  const fixture = integrationFixture({modelCatalog:{data:[{id:"fixture/embed",type:"embedding"}]}, runtime:async()=>{started.resolve();return release.promise;}});
  const {host} = await startPendingNativeRestart(fixture,{runtimeKey:RUNTIME_KEY});
  const notices: string[] = [];
  const ctx = host.context({...runtimeUI(notices,async()=>true), select: async(title:string, choices:string[])=>{
    if (title === "OmniRoute request in progress") { await started.promise; return undefined; }
    return choices[0];
  }});
  await host.events.get("session_start")!(undefined as never,ctx);
  try {
    await host.commands.get("omniroute")!.handler("run embed",ctx);
    expect(notices.join(" ")).toContain("cancelled. Outcome unknown; not retried");
    expect(fixture.requests.filter(r=>r.path === "/v1/embeddings")).toHaveLength(1);
    await expect(readdir(join(dirname(getConfigPath()),"results"))).rejects.toMatchObject({code:"ENOENT"});
  } finally { release.resolve(Response.json({data:[]})); }
});
