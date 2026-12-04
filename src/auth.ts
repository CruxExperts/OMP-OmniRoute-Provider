import type { AuthStorage } from "@oh-my-pi/pi-ai";
import { projectCatalog } from "./catalog.ts";
import {
  ENDPOINT_EXAMPLE,
  ENDPOINT_INPUT_HELP,
  ConfigError,
  commitPendingConfig,
  type PendingBinding,
  type PluginConfig,
  isEnvironmentRuntimeSelected,
  loadConfig,
  normalizeEndpointInput,
  resolveEnvironmentEndpointPrefill,
  resolveEnvironmentBinding,
  savePendingConfig,
  updateConfig,
} from "./config.ts";
import { requestJson, TransportError } from "./transport.ts";
import { diagnosticElapsed, windowsDiagnostic } from "./private-path.ts";

export const PROVIDER_ID = "omniroute";

export type AuthErrorCode =
  | "cancelled"
  | "invalid-input"
  | "unauthorized"
  | "validation-failed"
  | "verification-unavailable"
  | "invalid-response"
  | "invalid-catalog"
  | "network-failure"
  /** @deprecated Environment-bound login errors are no longer emitted. */
  | "environment-bound"
  | "persistence-failed";

export class AuthError extends Error {
  readonly name = "AuthError";
  constructor(readonly code: AuthErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
  }
}

export interface OAuthPromptOptions {
  message: string;
  secret?: boolean;
  placeholder?: string;
  initialValue?: string;
}

export interface OAuthLoginCallbacks {
  signal?: AbortSignal;
  onPrompt(options: OAuthPromptOptions): Promise<string | undefined | null> | string | undefined | null;
  onConfirm?(options: { message: string; detail?: string }): Promise<boolean> | boolean;
  onMessage?(message: string, kind?: "info" | "warning" | "error"): Promise<void> | void;
}

export interface NativeLoginOptions {
  providerName?: string;
  onSetupComplete?: (endpoint: string, credential: string) => Promise<void> | void;
  load?: () => Promise<PluginConfig>;
  request?: typeof requestJson;
}

export interface NativeLoginProvider {
  name: string;
  login(callbacks: OAuthLoginCallbacks): Promise<string>;
}

export interface ModelRegistryCredentialReader {
  getApiKeyForProvider(name: string): Promise<string | undefined> | string | undefined;
  authStorage?: { credentials: Pick<AuthStorage["credentials"], "get"> };
}

type StartupAuthStorage = {
  credentials: Pick<AuthStorage["credentials"], "get">;
  keys: Pick<AuthStorage["keys"], "peek">;
  close(): void;
};

function readNativeApiKey(credentials: Pick<AuthStorage["credentials"], "get">): string | undefined {
  const stored = credentials.get(PROVIDER_ID);
  return stored?.type === "api_key" && stored.key.trim() !== "" ? stored.key : undefined;
}

function awaitWithSignal<T>(
  operation: Promise<T>,
  signal: AbortSignal,
  onLateValue?: (value: T) => void,
  cancellationMessage = "native credential lookup cancelled",
): Promise<T> {
  const { promise, resolve, reject } = Promise.withResolvers<T>();
  let settled = false;
  const cleanup = (): void => signal.removeEventListener("abort", onAbort);
  const onAbort = (): void => {
    if (settled) return;
    settled = true;
    cleanup();
    reject(new AuthError("cancelled", cancellationMessage));
  };
  signal.addEventListener("abort", onAbort, { once: true });
  if (signal.aborted) onAbort();
  operation.then(
    value => {
      if (settled) {
        onLateValue?.(value);
        return;
      }
      settled = true;
      cleanup();
      resolve(value);
    },
    error => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    },
  );
  return promise;
}

/** Resolve the startup key without rotating it, using the selected source. */
export async function resolveStartupRuntimeCredential(
  discover: () => Promise<StartupAuthStorage>,
  signal: AbortSignal,
  config: Pick<PluginConfig, "runtimeSource">,
): Promise<string | undefined> {
  const started = performance.now();
  const abortedAtEntry = signal.aborted;
  let outcome: "ok" | "error" | "aborted" = "error";
  if (abortedAtEntry) windowsDiagnostic({ kind: "credential", elapsedMs: diagnosticElapsed(started), outcome: "aborted", abortedAtEntry });
  if (signal.aborted) throw new AuthError("cancelled", "native credential lookup cancelled");

  let storage: StartupAuthStorage | undefined;
  let closed = false;
  const close = (opened: StartupAuthStorage): void => {
    if (closed) return;
    closed = true;
    opened.close();
  };

  try {
    storage = await awaitWithSignal(discover(), signal, lateStorage => {
      try {
        close(lateStorage);
      } catch {
        // The cancelled caller has already settled; late close failures are contained.
      }
    });
    if (signal.aborted) throw new AuthError("cancelled", "native credential lookup cancelled");
    const lookup = config.runtimeSource === "native"
      ? Promise.resolve(readNativeApiKey(storage.credentials))
      : storage.keys.peek(PROVIDER_ID);
    const value = await awaitWithSignal(lookup, signal);
    if (signal.aborted) throw new AuthError("cancelled", "native credential lookup cancelled");
    outcome = "ok";
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  } catch (error) {
    outcome = signal.aborted ? "aborted" : "error";
    if (error instanceof AuthError) throw error;
    if (signal.aborted) throw new AuthError("cancelled", "native credential lookup cancelled");
    throw new AuthError("persistence-failed", "unable to read native OmniRoute credentials");
  } finally {
    if (storage) {
      try {
        close(storage);
      } catch {
        if (!signal.aborted) {
          outcome = "error";
          windowsDiagnostic({ kind: "credential", elapsedMs: diagnosticElapsed(started), outcome, abortedAtEntry });
          throw new AuthError("persistence-failed", "unable to close native credential storage");
        }
      }
    }
    windowsDiagnostic({ kind: "credential", elapsedMs: diagnosticElapsed(started), outcome, abortedAtEntry });
  }
}

interface PendingCandidate {
  endpoint: string;
  generation: number;
  key: string;
}

let pendingCandidate: PendingCandidate | undefined;

/** Forget the in-memory candidate so it cannot be reused after cancellation or shutdown. */
export function clearPendingCandidate(): void {
  pendingCandidate = undefined;
}


function promptValue(value: string | undefined | null, label: string): string {
  if (value === undefined || value === null) throw new AuthError("cancelled", `${label} prompt cancelled`);
  const trimmed = value.trim();
  if (!trimmed) throw new AuthError("invalid-input", `${label} is required`);
  return trimmed;
}

function checkCancelled(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new AuthError("cancelled", "OmniRoute sign-in cancelled");
}

function loginStep<T>(value: Promise<T> | T, signal?: AbortSignal): Promise<T> {
  if (!signal) return Promise.resolve(value);
  return awaitWithSignal(Promise.resolve(value), signal, undefined, "OmniRoute sign-in cancelled");
}

function isRemoteHttp(endpoint: string): boolean {
  const url = new URL(endpoint);
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const octets = host.split(".");
  const loopbackV4 = octets.length === 4 && octets.every((part) => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255) && Number(octets[0]) === 127;
  const local = host === "localhost" || host === "localhost.localdomain" || host === "::1" || loopbackV4;
  return url.protocol === "http:" && !local;
}

async function confirmInsecure(callbacks: OAuthLoginCallbacks, endpoint: string): Promise<boolean> {
  if (!callbacks.onConfirm) return false;
  const result = await loginStep(callbacks.onConfirm({
    message: "Allow insecure remote HTTP for this OmniRoute endpoint?",
    detail: `${endpoint} sends the API key without TLS. The choice is saved for this profile.`,
  }), callbacks.signal);
  return result === true;
}


async function validateCandidate(endpoint: string, key: string, request: typeof requestJson, signal?: AbortSignal, beforeCatalog?: () => Promise<void>): Promise<{ raw: number; usable: number }> {
  checkCancelled(signal);
  // Persisted endpoints may include a /v1 suffix. Resolve protected and live
  // paths from the same gateway root used by runtime discovery.
  const root = endpoint.replace(/\/+$/, "").replace(/\/v1$/, "");
  try {
    // /v1/models can be public. This protected route validates every regular
    // and master API key in pinned OmniRoute 3.8.52 without an inference call.
    const proof = await request({ endpoint: root, path: "/api/cloud/auth", method: "POST" }, key,
      { totalBudgetMs: 10_000, maxBytes: 8 * 1024 * 1024, maxDepth: 24 }, signal);
    checkCancelled(signal);
    if (!proof || typeof proof !== "object" || Array.isArray(proof)
      || !Array.isArray((proof as { connections?: unknown }).connections)
      || !(proof as { modelAliases?: unknown }).modelAliases
      || typeof (proof as { modelAliases?: unknown }).modelAliases !== "object"
      || Array.isArray((proof as { modelAliases?: unknown }).modelAliases)) {
      throw new AuthError("invalid-response", "OmniRoute key verification returned an unexpected response");
    }
    // Do not retain or display the protected response: it may contain
    // connection metadata or masked credential fragments.
  } catch (error) {
    if (error instanceof AuthError) throw error;
    if (signal?.aborted || error instanceof TransportError && error.code === "aborted") throw new AuthError("cancelled", "OmniRoute sign-in cancelled");
    if (error instanceof TransportError && (error.status === 401 || error.status === 403)) throw new AuthError("unauthorized", "OmniRoute rejected this API key");
    if (error instanceof TransportError && (error.status === 404 || error.status === 405 || error.code === "redirect")) throw new AuthError("verification-unavailable", "OmniRoute key verification route is unavailable");
    if (error instanceof TransportError && ["timeout", "budget-exhausted"].includes(error.code)) throw new AuthError("network-failure", "OmniRoute key verification timed out");
    if (error instanceof TransportError && error.code === "tls") throw new AuthError("network-failure", "OmniRoute key verification TLS connection failed");
    if (error instanceof TransportError && ["network", "body-read"].includes(error.code)) throw new AuthError("network-failure", "OmniRoute key verification network connection failed");
    throw new AuthError("invalid-response", "OmniRoute key verification failed");
  }
  checkCancelled(signal);
  await beforeCatalog?.();
  try {
    const catalog = await request({ endpoint: root, path: "/v1/models" }, key,
      { totalBudgetMs: 10_000, maxBytes: 8 * 1024 * 1024, maxDepth: 24 }, signal,
      { safeRead: true, maxRetries: 1 });
    checkCancelled(signal);
    const projection = projectCatalog(catalog);
    return { raw: projection.rows.size, usable: projection.models.length };
  } catch (error) {
    if (signal?.aborted || error instanceof TransportError && error.code === "aborted") throw new AuthError("cancelled", "OmniRoute sign-in cancelled");
    if (error instanceof TransportError && (error.status === 401 || error.status === 403)) throw new AuthError("unauthorized", "OmniRoute rejected model access for this API key");
    if (error instanceof TransportError && ["timeout", "budget-exhausted"].includes(error.code)) throw new AuthError("network-failure", "OmniRoute model catalog timed out");
    if (error instanceof TransportError && error.code === "tls") throw new AuthError("network-failure", "OmniRoute model catalog TLS connection failed");
    if (error instanceof TransportError && ["network", "body-read"].includes(error.code)) throw new AuthError("network-failure", "OmniRoute model catalog network connection failed");
    throw new AuthError("invalid-catalog", "OmniRoute live model catalog could not be validated");
  }
}

/**
 * Create the native OMP login adapter. No credential is persisted here: OMP's
 * AuthStorage owns the returned API key. The profile only receives a pending
 * endpoint marker, allowing refresh to commit it after native persistence.
 */
export function registerNativeLogin(options: NativeLoginOptions = {}): NativeLoginProvider {
  const name = options.providerName ?? PROVIDER_ID;
  const request = options.request ?? requestJson;
  const load = options.load ?? loadConfig;
  return {
    name,
    async login(callbacks: OAuthLoginCallbacks): Promise<string> {
      // A new attempt invalidates any unresolved candidate from an earlier
      // attempt. The candidate is retained only until native AuthStorage has
      // persisted it and recovery either commits or fails closed.
      clearPendingCandidate();
      checkCancelled(callbacks.signal);
      let config: PluginConfig;
      try {
        config = await load();
      } catch (error) {
        if (error instanceof ConfigError) throw new AuthError("persistence-failed", "unable to load OmniRoute profile configuration", { cause: error });
        throw error;
      }
      const promptStarted = performance.now();
      if (isEnvironmentRuntimeSelected(config)) {
        const approved = await loginStep(callbacks.onConfirm?.({
          message: "Use a native OmniRoute profile connection instead of the environment connection?",
          detail: "This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.",
        }), callbacks.signal);
        checkCancelled(callbacks.signal);
        windowsDiagnostic({ kind: "login-prompt", elapsedMs: diagnosticElapsed(promptStarted), stage: approved === true ? "confirmed" : "declined" });
        if (approved !== true) throw new AuthError("cancelled", "native connection switch was not approved");
      }
      const environmentEndpoint = resolveEnvironmentEndpointPrefill(config);
      const existingEndpoint = config.runtimeSource === "native"
        ? config.pending?.endpoint ?? config.active?.endpoint ?? config.setupDraft
        : environmentEndpoint ?? config.pending?.endpoint ?? config.setupDraft ?? config.active?.endpoint;
      const endpointPromptOptions: OAuthPromptOptions = {
        message: `OmniRoute base URL (${ENDPOINT_INPUT_HELP})`,
        placeholder: ENDPOINT_EXAMPLE,
      };
      if (existingEndpoint !== undefined) endpointPromptOptions.initialValue = existingEndpoint;
      const endpointResponse = callbacks.onPrompt(endpointPromptOptions);
      windowsDiagnostic({ kind: "login-prompt", elapsedMs: diagnosticElapsed(promptStarted), stage: "endpoint-requested" });
      const endpointPrompt = await loginStep(endpointResponse, callbacks.signal);
      checkCancelled(callbacks.signal);
      const enteredEndpoint = promptValue(endpointPrompt, "base URL");
      let endpoint: string;
      try {
        // Parse with insecure HTTP enabled first so a remote-HTTP candidate can
        // receive the explicit interactive warning rather than failing silently.
        endpoint = normalizeEndpointInput(enteredEndpoint, true);
      } catch (error) {
        throw new AuthError("invalid-input", "invalid OmniRoute base URL", { cause: error });
      }
      let allowInsecureHttp = config.allowInsecureHttp;
      if (isRemoteHttp(endpoint) && !allowInsecureHttp) {
        if (!(await confirmInsecure(callbacks, endpoint))) throw new AuthError("cancelled", "insecure transport was not approved");
        checkCancelled(callbacks.signal);
        allowInsecureHttp = true;
      }
      const keyResponse = callbacks.onPrompt({ message: "OmniRoute API key", secret: true });
      windowsDiagnostic({ kind: "login-prompt", elapsedMs: diagnosticElapsed(promptStarted), stage: "credential-requested" });
      const keyPrompt = await loginStep(keyResponse, callbacks.signal);
      checkCancelled(callbacks.signal);
      const key = promptValue(keyPrompt, "API key");
      await loginStep(callbacks.onMessage?.("Checking OmniRoute API key and live models…", "info"), callbacks.signal);
      checkCancelled(callbacks.signal);
      const validation = await validateCandidate(endpoint, key, request, callbacks.signal);
      checkCancelled(callbacks.signal);
      const pending: PendingBinding = {
        endpoint,
        generation: (config.active?.generation ?? 0) + 1,
        status: "validated",
      };
      const stageStarted = performance.now();
      try {
        checkCancelled(callbacks.signal);
        await savePendingConfig(
          { ...config, runtimeSource: "native", allowInsecureHttp, pending },
          { expectedRevision: config.revision ?? null },
        );
        windowsDiagnostic({ kind: "staging", elapsedMs: diagnosticElapsed(stageStarted), outcome: "ok", error: "none" });
      } catch (error) {
        const code = error instanceof ConfigError && ["invalid-config", "corrupt-config", "insecure-permissions", "config-conflict", "pending-mismatch", "invalid-endpoint", "insecure-http"].includes(error.code) ? error.code : "other";
        windowsDiagnostic({ kind: "staging", elapsedMs: diagnosticElapsed(stageStarted), outcome: "error", error: code });
        throw new AuthError("persistence-failed", "unable to stage OmniRoute endpoint", { cause: error });
      }
      pendingCandidate = { endpoint: pending.endpoint, generation: pending.generation, key };
      try {
        await options.onSetupComplete?.(pending.endpoint, key);
        checkCancelled(callbacks.signal);
        try {
          await callbacks.onMessage?.(validation.usable === 0
            ? `API key verified; ${validation.raw} live model rows, no chat-compatible models. Connection staged for native persistence.`
            : `API key verified; ${validation.usable} chat-compatible models from ${validation.raw} live rows. Connection staged for native persistence.`, "info");
        } catch {
          // A host progress-display failure cannot invalidate a staged,
          // verified candidate whose native persistence may already be underway.
        }
        checkCancelled(callbacks.signal);
        return key;
      } catch (error) {
        clearPendingCandidate();
        throw error;
      }
    },
  };
}

/** Resolve OMP credentials using the caller's source-selection snapshot. */
export async function resolveRuntimeCredential(
  modelRegistry: ModelRegistryCredentialReader,
  config: Pick<PluginConfig, "allowInsecureHttp" | "runtimeSource">,
): Promise<string | undefined> {
  const env = resolveEnvironmentBinding(config);
  if (env) return env.credential.value;
  if (config.runtimeSource === "native") {
    const credentials = modelRegistry.authStorage?.credentials;
    return credentials ? readNativeApiKey(credentials) : undefined;
  }
  const value = await modelRegistry.getApiKeyForProvider(PROVIDER_ID);
  if (typeof value !== "string" || value.trim() === "") return undefined;
  return value;
}

export async function recoverPendingAfterPersistence(
  modelRegistry: ModelRegistryCredentialReader,
  candidateKey?: string,
): Promise<PluginConfig | undefined> {
  const candidate = pendingCandidate;
  if (!candidate || (candidateKey !== undefined && candidate.key !== candidateKey)) {
    clearPendingCandidate();
    return undefined;
  }
  try {
    const config = await loadConfig();
    if (resolveEnvironmentBinding(config)) return undefined;
    const pending = config.pending;
    if (!pending || pending.endpoint !== candidate.endpoint || pending.generation !== candidate.generation) return undefined;
    const persisted = await resolveRuntimeCredential(modelRegistry, config);
    if (persisted !== candidate.key) return undefined;
    return await commitPendingConfig(
      pending,
      config.revision === undefined ? undefined : { expectedRevision: config.revision },
    );
  } finally {
    // A candidate is single-use. Failed or successful recovery must require a
    // fresh native login rather than allowing a later refresh to self-compare.
    clearPendingCandidate();
  }
}

/** Explicit recovery for a marker whose original in-memory key was lost. */
export async function recoverPendingInteractively(options: {
  credentials: Pick<AuthStorage["credentials"], "list">;
  confirm(pending: PendingBinding): Promise<boolean>;
  signal: AbortSignal;
  isCurrent(): boolean;
  expected?: { pending: PendingBinding; revision: string };
  onVerified?: (credential: string) => void;
  request?: typeof requestJson;
}): Promise<{ raw: number; usable: number }> {
  const invalid = (): never => { throw new AuthError("persistence-failed", "Pending connection or saved native credential changed; sign in again."); };
  const current = (): void => { checkCancelled(options.signal); if (!options.isCurrent()) invalid(); };
  const readRow = () => {
    const rows = options.credentials.list(PROVIDER_ID).filter(row => row.provider === PROVIDER_ID);
    const row = rows[0];
    if (rows.length !== 1 || !row || row.disabledCause !== null || row.credential.type !== "api_key" || !row.credential.key.trim()) {
      throw new AuthError("persistence-failed", "Exactly one saved native API key is required; sign in again.");
    }
    return { id: row.id, key: row.credential.key };
  };
  current();
  const initial = await loadConfig();
  current();
  if (initial.runtimeSource !== "native" || !initial.pending || initial.revision === undefined) invalid();
  if (options.expected && (initial.revision !== options.expected.revision
    || initial.pending?.status !== "validated"
    || initial.pending.endpoint !== options.expected.pending.endpoint
    || initial.pending.generation !== options.expected.pending.generation)) invalid();
  const pending = initial.pending!;
  const row = readRow();
  if (!(await loginStep(options.confirm(pending), options.signal))) throw new AuthError("cancelled", "Pending connection recovery cancelled.");
  const recheck = async (): Promise<void> => {
    current();
    const latest = await loadConfig();
    current();
    if (latest.revision !== initial.revision || latest.runtimeSource !== "native" || latest.pending?.endpoint !== pending.endpoint || latest.pending.generation !== pending.generation || latest.pending.status !== pending.status) invalid();
    const next = readRow();
    if (next.id !== row.id || next.key !== row.key) invalid();
    current();
  };
  await recheck();
  const validation = await validateCandidate(pending.endpoint, row.key, options.request ?? requestJson, options.signal, recheck);
  await recheck();
  const committed = await commitPendingConfig(pending, { expectedRevision: initial.revision! });
  try {
    current();
    const latest = await loadConfig();
    current();
    const finalRow = readRow();
    if (latest.revision !== committed.revision || latest.pending || latest.runtimeSource !== "native" || latest.active?.endpoint !== pending.endpoint || latest.active.generation !== pending.generation || finalRow.id !== row.id || finalRow.key !== row.key) invalid();
    current();
  } catch (error) {
    try {
      await updateConfig(current => {
        const restored = { ...current, pending };
        if (initial.active) restored.active = initial.active;
        else delete restored.active;
        return restored;
      }, { expectedRevision: committed.revision! });
      throw Object.assign(new Error("Activation was reverted to pending because its binding changed", { cause: error }), { code: "activation-restored" });
    } catch (restoreError) {
      if (restoreError instanceof Error && "code" in restoreError && restoreError.code === "activation-restored") throw restoreError;
      throw Object.assign(new Error("Activation was saved but its current binding could not be confirmed", { cause: error }), { code: "activation-uncertain" });
    }
  }
  options.onVerified?.(row.key);
  return validation;
}

export function nativeLoginConfig(options: NativeLoginOptions = {}): { oauth: NativeLoginProvider } {
  return { oauth: registerNativeLogin(options) };
}
