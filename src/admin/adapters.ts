import {isPinnedVscodeView,vscodeViewIdentity,VSCODE_VIEW_SLUG} from './source-vscode-views.ts';
import {managementProxyIdentity} from './source-management-proxy-contracts.ts';
import {ompMutationIdentity} from './source-omp-mutations.ts';
import {assertOmpMutationBody} from './omp-mutation-transport.ts';
import { settingsClusterIdentity, projectSettingsCluster, assertSettingsClusterRequest } from './source-settings-cluster.ts';
import { compressionComboIdentity, projectCompressionCombos, safeCompressionComboRequestId } from './source-compression-combos.ts';
import { serviceStatusIdentity, projectServiceStatus } from './source-service-status.ts';
import { serviceToggleIdentity } from './source-service-toggles.ts';
import {cliExtraIdentity} from './source-cli-settings-extra.ts';
import {validateEndpoint} from '../config.ts';
import { cliMutationIdentity, projectCliMutation } from './source-cli-settings-mutations.ts';
import { isPinnedVscodeCatalog, vscodeCatalogIdentity, VSCODE_PATH_PLACEHOLDER } from './source-vscode-catalog.ts';
import type { OperationPathParameterDescriptor, OperationRequest } from "./registry.ts";
import type { AdminQueryParameter } from "./types.ts";
import { constants } from "node:fs";
import { lstat, mkdir, open, type FileHandle } from "node:fs/promises";
import { dirname, isAbsolute, resolve } from "node:path";

/** Limits are deliberately small enough for an interactive administration session. */
export const ADMIN_ADAPTER_LIMITS = {

timeoutMs: 30_000,
maxResponseBytes: 8 * 1024 * 1024,
maxRequestBytes: 8 * 1024 * 1024,
maxFileBytes: 64 * 1024 * 1024,
maxSseEvents: 1_000,
maxSseBytes: 8 * 1024 * 1024,
maxJobPolls: 120,
maxJobDurationMs: 10 * 60 * 1_000,
maxWebSocketMessages: 1_000,
maxWebSocketBytes: 8 * 1024 * 1024,
} as const;

export type ProgressUpdate = {
  phase: "request" | "upload" | "download" | "stream" | "poll" | "cancel";
  completed?: number;
  total?: number;
  message?: string;
};

export type AdapterErrorCode =
  | "invalid_endpoint"
  | "remote_endpoint_not_allowed"
  | "invalid_route"
  | "invalid_path"
  | "invalid_payload"
  | "body_too_large"
  | "timeout"
  | "cancelled"
  | "redirect_not_allowed"
  | "unsupported_protocol"
  | "file_not_allowed"
  | "file_too_large"
  | "symlink_not_allowed"
  | "destination_exists"
  | "operator_required"
  | "job_timeout"
  | "local_process_not_allowed"
  | "adapter_unavailable"
  | "request_failed";

export class AdminAdapterError extends Error {
  readonly name = "AdminAdapterError";
  constructor(readonly code: AdapterErrorCode, message: string, readonly status?: number, options?: ErrorOptions) {
    super(message, options);
  }
}

export type AdminCredential =
  | { kind: "apiKey"; value: string }
  | { kind: "cookie"; value: string };

/** A descriptor is supplied by the closed registry; callers cannot choose an arbitrary route. */
export interface RegisteredOperation {
  readonly operationId: string;
  readonly source?: { readonly sha256: string; readonly gitBlobSha: string };
  readonly adapterId: string | null;
  readonly method: string;
  readonly pathTemplate: string;
  readonly mediaType?: { request?: string | null; response: string | null };
  readonly request?: Pick<OperationRequest, "pathParameters" | "body">;
  readonly response?: { readonly variants: readonly { readonly statusCode: string; readonly body?: "empty" }[] };
  readonly streaming?: { mode: "json" | "text" | "sse" | "websocket" | "binary" | "unknown"; framing: string };
  readonly auth?: { domain: string };
  readonly coverage?: { status: "invokable" | "unqualified" | "non-invokable" | "operator-required" };
}

export interface AdapterInvocation {
  readonly descriptor: RegisteredOperation;
  readonly endpoint: string;
  readonly credential?: AdminCredential;
  /** Closed-registry serialization; no adapter-side route or query fallback exists. */
  readonly resolvedPath: string;
  readonly queryParameters: readonly AdminQueryParameter[];
  readonly body?: unknown;
  readonly signal?: AbortSignal;
  /** Internal active inference key, never part of a model-visible plan. */
  readonly ompInferenceCredential?: string;
  /** Revalidate the operation's own authority after asynchronous body preparation. */
  readonly authorize?: () => Promise<void>;
  readonly onProgress?: (update: ProgressUpdate) => void;
  /** Only explicitly registered loopback operations may set this. */
  readonly requireLoopback?: boolean;
}

export type AdapterResponse = {
  status: number;
  headers: Record<string, string>;
  data?: unknown;
};

export type ExternalConsentStatus = {
  status: "operator-required";
  reason: "external-consent" | "browser-auth" | "device-auth";
  authorizationUrl?: string;
  message: string;
};

export type AdapterResult<T = AdapterResponse> = T | ExternalConsentStatus;

/** A selected stored key may only be paired with the current trusted gateway. */
function assertCliMutationDestination(endpoint:string,body:unknown):void{
 try{
  if(!body||typeof body!=='object'||Array.isArray(body))throw Error();
  const b=body as Record<string,unknown>;if(Object.keys(b).some(k=>!['baseUrl','model','keyId'].includes(k))||typeof b.baseUrl!=='string'||typeof b.model!=='string'||!b.model.trim()||typeof b.keyId!=='string'||!b.keyId.trim())throw Error();
  const trusted=validateEndpoint(endpoint),selected=validateEndpoint(b.baseUrl);if(trusted!==selected)throw Error();
  const active=new URL(endpoint),candidate=new URL(b.baseUrl),canonical=new URL(trusted);const prefix=canonical.pathname.replace(/\/$/,'');
  if(active.pathname.replace(/\/$/,'')!==prefix||![prefix||'/',`${prefix}/v1`].includes(candidate.pathname.replace(/\/$/,'')||'/'))throw Error();
 }catch{throw Error('CLI configuration destination is not the active trusted gateway');}
}
function safeString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.length === 0 || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new AdminAdapterError("invalid_payload", `${field} is invalid`);
  }
  return value;
}

export function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/[\[\]]/g, "");
  if (normalized === "localhost" || normalized === "localhost.localdomain" || normalized === "::1") return true;
  const octets = normalized.split(".");
  return octets.length === 4
    && octets.every(part => /^(?:0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
    && Number(octets[0]) === 127;
}

export function validateAdminEndpoint(input: string, requireLoopback = false): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch (error) {
    throw new AdminAdapterError("invalid_endpoint", "administration endpoint is not a URL", undefined, { cause: error });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new AdminAdapterError("invalid_endpoint", "administration endpoint must use HTTP or HTTPS");
  if (url.username || url.password || url.search || url.hash) throw new AdminAdapterError("invalid_endpoint", "administration endpoint must not contain credentials, query, or fragment");
  if (requireLoopback && !isLoopbackHostname(url.hostname)) throw new AdminAdapterError("remote_endpoint_not_allowed", "this operation is available only on a loopback endpoint");
  return url;
}

function ensureDescriptor(descriptor: RegisteredOperation): void {
  if (!descriptor || typeof descriptor.operationId !== "string" || !descriptor.operationId) {
    throw new AdminAdapterError("invalid_route", "operation is not a closed descriptor");
  }
  if (!/^(GET|HEAD|OPTIONS|POST|PUT|PATCH|DELETE)$/.test(descriptor.method)) throw new AdminAdapterError("invalid_route", "operation method is not allowed");
  if (!/^\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z0-9._~-]+\})(?:\/(?:[A-Za-z0-9._~-]+|\{[A-Za-z0-9._~-]+\}))*$/.test(descriptor.pathTemplate)) throw new AdminAdapterError("invalid_route", "operation path template is not valid");
  if (descriptor.adapterId !== null && !descriptor.adapterId.startsWith("typed.")) throw new AdminAdapterError("adapter_unavailable", "operation has no typed adapter");
}

function buildUrl(invocation: AdapterInvocation): URL {
  ensureDescriptor(invocation.descriptor);
  if (typeof invocation.descriptor.adapterId !== "string") throw new AdminAdapterError("adapter_unavailable", "operation has no executable adapter");
  const endpoint = validateAdminEndpoint(invocation.endpoint, invocation.requireLoopback ?? invocation.descriptor.auth?.domain === "local");
  const path = invocation.resolvedPath;
  const omp=ompMutationIdentity(invocation.descriptor.operationId);
  if(omp){const source=invocation.descriptor.source;if(!source||source.sha256!==omp[0]||source.gitBlobSha!==omp[1]||invocation.descriptor.operationId!==`${invocation.descriptor.method} ${path}`||invocation.queryParameters.length)throw new AdminAdapterError('invalid_path','invalid OMP mutation request');
    if(invocation.descriptor.method==='POST'){try{assertOmpMutationBody(invocation.endpoint,invocation.body);}catch{throw new AdminAdapterError('invalid_payload','invalid OMP configuration request');}}else if(invocation.descriptor.method!=='DELETE'||invocation.body!==undefined)throw new AdminAdapterError('invalid_payload','invalid OMP mutation request');}
  const mutation=cliMutationIdentity(invocation.descriptor.operationId)??cliExtraIdentity(invocation.descriptor.operationId);
  if(mutation){const source=invocation.descriptor.source;if(!source||source.sha256!==mutation[0]||source.gitBlobSha!==mutation[1]||invocation.descriptor.operationId!==`${invocation.descriptor.method} ${path}`||invocation.queryParameters.length)throw new AdminAdapterError('invalid_path','invalid CLI mutation request');
    if(invocation.descriptor.method==='POST'){try{assertCliMutationDestination(invocation.endpoint,invocation.body);}catch{throw new AdminAdapterError('invalid_payload','invalid CLI configuration destination');}}else if(invocation.descriptor.method!=='DELETE'||invocation.body!==undefined)throw new AdminAdapterError('invalid_payload','invalid CLI mutation request');}
  const knownView=vscodeViewIdentity(invocation.descriptor.operationId);
  if(knownView){const source=invocation.descriptor.source,slug=invocation.descriptor.operationId===VSCODE_VIEW_SLUG,prefix='/api/v1/vscode/combos/'+VSCODE_PATH_PLACEHOLDER;if(!source||!isPinnedVscodeView({operationId:invocation.descriptor.operationId,...source})||invocation.descriptor.method!=='GET'||(slug?!(path===prefix||path.startsWith(prefix+'/')):path!==invocation.descriptor.operationId.slice(4).replace('{token}',VSCODE_PATH_PLACEHOLDER))||invocation.credential?.kind!=='apiKey'||invocation.queryParameters.length!==0||invocation.body!==undefined)throw new AdminAdapterError('invalid_path','invalid VS Code view request');}
  const knownVscode=vscodeCatalogIdentity(invocation.descriptor.operationId);
  if(knownVscode){const source=invocation.descriptor.source;if(!source||!isPinnedVscodeCatalog({operationId:invocation.descriptor.operationId,...source})||invocation.descriptor.method!=='GET'||path!==invocation.descriptor.operationId.slice(4).replace('{token}',VSCODE_PATH_PLACEHOLDER)||invocation.credential?.kind!=='apiKey'||invocation.queryParameters.length!==0||invocation.body!==undefined)throw new AdminAdapterError('invalid_path','invalid vscode catalog request');}

  if (/\{[^}]+\}/.test(path) || !path.startsWith("/") || /[?#\u0000-\u001f\u007f]/.test(path)) {
    throw new AdminAdapterError("invalid_path", "unresolved or unsafe operation path");
  }
  const templateSegments = invocation.descriptor.pathTemplate.split("/").slice(1);
  const pathSegments = path.split("/").slice(1);
  const pathParameters = new Map((invocation.descriptor.request?.pathParameters ?? []).map(parameter => [parameter.name, parameter]));
  let pathIndex = 0;
  for (let templateIndex = 0; templateIndex < templateSegments.length; templateIndex++) {
    const template = templateSegments[templateIndex]!;
    if (!/^\{[^}]+\}$/.test(template)) {
      if (pathSegments[pathIndex] !== template) throw new AdminAdapterError("invalid_path", "resolved path changed an approved literal segment");
      pathIndex++;
      continue;
    }
    const name = template.slice(1, -1);
    const parameter = pathParameters.get(name);
    if (parameter?.serialization === "catch-all-segments") {
      if (templateIndex !== templateSegments.length - 1) throw new AdminAdapterError("invalid_route", "catch-all path parameter must be final");
      if (pathIndex === pathSegments.length && !parameter.required) continue;
      if (pathIndex === pathSegments.length) throw new AdminAdapterError("invalid_path", `missing path parameter ${name}`);
      for (; pathIndex < pathSegments.length; pathIndex++) {
        const segment = pathSegments[pathIndex]!;
        if (!segment) throw new AdminAdapterError("invalid_path", "resolved catch-all path contains an empty segment");
        let decoded = segment;
        for (let boundary = 0; boundary < 2; boundary++) {
          if (decoded === "." || decoded === ".." || /[\\/]/.test(decoded)) throw new AdminAdapterError("invalid_path", "resolved catch-all path contains traversal");
          try { decoded = decodeURIComponent(decoded); } catch { throw new AdminAdapterError("invalid_path", "resolved catch-all path encoding is invalid"); }
        }
        if (decoded === "." || decoded === ".." || /[\\/]/.test(decoded)) throw new AdminAdapterError("invalid_path", "resolved catch-all path is ambiguous");
      }
      continue;
    }
    const segment = pathSegments[pathIndex++];
    if (segment === undefined || segment.length === 0) throw new AdminAdapterError("invalid_path", `missing path parameter ${name}`);
    let decoded = segment;
    for (let boundary = 0; boundary < 2; boundary++) {
      if (decoded === "." || decoded === ".." || /[\\/]/.test(decoded)) throw new AdminAdapterError("invalid_path", "resolved path contains traversal");
      try { decoded = decodeURIComponent(decoded); } catch { throw new AdminAdapterError("invalid_path", "resolved path encoding is invalid"); }
    }
    if (decoded === "." || decoded === ".." || /[\\/]/.test(decoded)) throw new AdminAdapterError("invalid_path", "resolved path is ambiguous");
  }
  if (pathIndex !== pathSegments.length) throw new AdminAdapterError("invalid_path", "resolved path has unapproved segments");
  const endpointPrefix = endpoint.pathname.replace(/\/$/, "");
  const expectedPath = `${endpointPrefix}${path}`;
  endpoint.pathname = expectedPath;
  if (endpoint.pathname !== expectedPath) throw new AdminAdapterError("invalid_path", "resolved path normalized away from the approved operation");
  const queryParameters = invocation.queryParameters;
  const encodedNamePattern = /^(?:[A-Za-z0-9._~!*'()\-]|%[0-9A-Fa-f]{2})+$/;
  const encodedValuePattern = /^(?:[A-Za-z0-9._~!*'():\/?$;,|\[\]\-]|%[0-9A-Fa-f]{2})*$/;
  for (const { encodedName, encodedValue } of queryParameters) {
    if (!encodedNamePattern.test(encodedName) || !encodedValuePattern.test(encodedValue)) {
      throw new AdminAdapterError("invalid_payload", "serialized query parameter is invalid");
    }
  }
  const queryString = queryParameters.map(({ encodedName, encodedValue }) => `${encodedName}=${encodedValue}`).join("&");
  endpoint.search = queryString ? `?${queryString}` : "";
  return endpoint;
}

function combinedSignal(signal: AbortSignal | undefined, timeoutMs: number): { signal: AbortSignal; dispose: () => void } {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new AdminAdapterError("timeout", "administration request timed out")), timeoutMs);
  const abort = () => controller.abort(signal?.reason ?? new AdminAdapterError("cancelled", "administration request cancelled"));
  if (signal?.aborted) abort();
  else signal?.addEventListener("abort", abort, { once: true });
  return { signal: controller.signal, dispose: () => { clearTimeout(timeout); signal?.removeEventListener("abort", abort); } };
}

function headersFor(credential: AdminCredential | undefined): Headers {
  const headers = new Headers({ accept: "application/json" });
  if (credential?.kind === "apiKey") headers.set("authorization", `Bearer ${credential.value}`);
  if (credential?.kind === "cookie") headers.set("cookie", credential.value);
  return headers;
}

async function readBounded(
  response: Response,
  maxBytes: number,
  onProgress?: (update: ProgressUpdate) => void,
  signal?: AbortSignal,
  callerSignal?: AbortSignal,
): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new AdminAdapterError("body_too_large", "response exceeds the bounded size limit", response.status);
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  const cancelReader = () => {
    void reader.cancel(signal?.reason).catch(() => undefined);
  };
  if (signal?.aborted) cancelReader();
  else signal?.addEventListener("abort", cancelReader, { once: true });
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      bytes += next.value.byteLength;
      if (bytes > maxBytes) throw new AdminAdapterError("body_too_large", "response exceeds the bounded size limit", response.status);
      chunks.push(next.value);
      onProgress?.({ phase: "download", completed: bytes, ...(declared > 0 ? { total: declared } : {}) });
    }
  } catch (error) {
    if (signal?.aborted) {
      throw new AdminAdapterError(
        callerSignal?.aborted ? "cancelled" : "timeout",
        callerSignal?.aborted ? "administration request cancelled" : "administration request timed out",
        undefined,
        { cause: error },
      );
    }
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancelReader);
    reader.releaseLock();
  }
  if (signal?.aborted) {
    throw new AdminAdapterError(
      callerSignal?.aborted ? "cancelled" : "timeout",
      callerSignal?.aborted ? "administration request cancelled" : "administration request timed out",
    );
  }
  const result = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
  return result;
}

type FetchLifetime = {
  readonly response: Response;
  readonly signal: AbortSignal;
  readonly dispose: () => void;
};

async function fetchTyped(invocation: AdapterInvocation, requestBody?: BodyInit, requestHeaders?: Headers): Promise<FetchLifetime> {
  const url = buildUrl(invocation);
  const headers = requestHeaders ?? headersFor(invocation.credential);
  const lifetime = combinedSignal(invocation.signal, ADMIN_ADAPTER_LIMITS.timeoutMs);
  invocation.onProgress?.({ phase: "request", message: `${invocation.descriptor.method} ${invocation.descriptor.pathTemplate}` });
  try {
    await invocation.authorize?.();
    if (lifetime.signal.aborted) throw new AdminAdapterError("cancelled", "administration request cancelled");
    const init: RequestInit = { method: invocation.descriptor.method, headers, redirect: "error", signal: lifetime.signal };
    if (invocation.descriptor.method === "OPTIONS") init.credentials = "omit";
    if (requestBody !== undefined) init.body = requestBody;
    const response = await fetch(url, init);
    if (response.type === "opaqueredirect") throw new AdminAdapterError("redirect_not_allowed", "redirects are not allowed for administration requests", response.status);
    return { response, signal: lifetime.signal, dispose: lifetime.dispose };
  } catch (error) {
    lifetime.dispose();
    if (lifetime.signal.aborted) {
      if (invocation.signal?.aborted) throw new AdminAdapterError("cancelled", "administration request cancelled", undefined, ((vscodeCatalogIdentity(invocation.descriptor.operationId)||managementProxyIdentity(invocation.descriptor.operationId)||vscodeViewIdentity(invocation.descriptor.operationId))||cliMutationIdentity(invocation.descriptor.operationId)||cliExtraIdentity(invocation.descriptor.operationId)||ompMutationIdentity(invocation.descriptor.operationId)) ? undefined : { cause: error });
      throw new AdminAdapterError("timeout", "administration request timed out", undefined, ((vscodeCatalogIdentity(invocation.descriptor.operationId)||managementProxyIdentity(invocation.descriptor.operationId)||vscodeViewIdentity(invocation.descriptor.operationId))||cliMutationIdentity(invocation.descriptor.operationId)||cliExtraIdentity(invocation.descriptor.operationId)||ompMutationIdentity(invocation.descriptor.operationId)) ? undefined : { cause: error });
    }
    if ((vscodeCatalogIdentity(invocation.descriptor.operationId)||managementProxyIdentity(invocation.descriptor.operationId)||vscodeViewIdentity(invocation.descriptor.operationId))||cliMutationIdentity(invocation.descriptor.operationId)||cliExtraIdentity(invocation.descriptor.operationId)||ompMutationIdentity(invocation.descriptor.operationId)) throw new AdminAdapterError("request_failed", "administration request failed");
    if (error instanceof AdminAdapterError) throw error;
    throw new AdminAdapterError("request_failed", "administration request failed", undefined, { cause: error });
  }
}

async function readValidatedFile(path: string, maxBytes: number): Promise<Uint8Array> {
  let handle: FileHandle | undefined;
  try {
    handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW);
    const info = await handle.stat();
    if (!info.isFile()) throw new AdminAdapterError("file_not_allowed", "input is not a regular file");
    if (info.size > maxBytes) throw new AdminAdapterError("file_too_large", "input exceeds the bounded file size");
    const bytes = new Uint8Array(info.size);
    let offset = 0;
    while (offset < bytes.byteLength) {
      const { bytesRead } = await handle.read(bytes, offset, bytes.byteLength - offset, null);
      if (bytesRead === 0) throw new AdminAdapterError("file_not_allowed", "input changed while it was being read");
      offset += bytesRead;
    }
    const after = await handle.stat();
    if (!after.isFile()) throw new AdminAdapterError("file_not_allowed", "input is not a regular file");
    if (after.size > maxBytes || after.size !== info.size) throw new AdminAdapterError("file_not_allowed", "input changed while it was being read");
    return bytes;
  } catch (error) {
    if (error instanceof AdminAdapterError) throw error;
    throw new AdminAdapterError("file_not_allowed", "file cannot be read", undefined, { cause: error });
  } finally {
    if (handle) await handle.close().catch(() => undefined);
  }
}

function multipartFilename(value: string | undefined, path: string): string {
  const filename = value ?? path.split("/").pop() ?? "upload.bin";
  if (filename.length === 0 || filename.length > 255 || /[\\/\u0000-\u001f\u007f]/.test(filename)) {
    throw new AdminAdapterError("invalid_payload", "multipart filename is invalid");
  }
  return filename;
}

function multipartContentType(value: string | undefined): string {
  const contentType = value ?? "application/octet-stream";
  if (contentType.length === 0 || contentType.length > 256 || /[\u0000-\u001f\u007f]/.test(contentType) || !/^[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]{0,126}\/[A-Za-z0-9][A-Za-z0-9!#$&^_.+-]{0,126}(?:\s*;\s*[A-Za-z0-9!#$&^_.+-]+=[A-Za-z0-9!#$&^_.+-]+)*$/.test(contentType)) {
    throw new AdminAdapterError("invalid_payload", "multipart content type is invalid");
  }
  return contentType;
}

function parseJson(bytes: Uint8Array): unknown {
  if (bytes.byteLength === 0) return undefined;
  try {
    const text = new TextDecoder().decode(bytes);
    const value = JSON.parse(text);
    const visit = (node: unknown, depth: number): void => {
      if (depth > 24) throw new AdminAdapterError("invalid_payload", "response JSON is too deeply nested");
      if (Array.isArray(node)) for (const item of node) visit(item, depth + 1);
      else if (node && typeof node === "object") for (const item of Object.values(node)) visit(item, depth + 1);
    };
    visit(value, 0);
    return value;
  } catch (error) {
    if (error instanceof AdminAdapterError) throw error;
    throw new AdminAdapterError("request_failed", "response was not valid JSON", undefined, { cause: error });
  }
}


export async function invokeJsonAdapter(invocation: AdapterInvocation): Promise<AdapterResponse> {
  const omp=ompMutationIdentity(invocation.descriptor.operationId);
  let bodyValue=invocation.body;
  if(omp&&invocation.descriptor.method==='POST'){
    try{assertOmpMutationBody(invocation.endpoint,invocation.body);}catch{throw new AdminAdapterError('invalid_payload','invalid OMP configuration request');}
    if(typeof invocation.ompInferenceCredential!=='string'||!invocation.ompInferenceCredential.trim()||invocation.ompInferenceCredential.length>16384||/[\u0000-\u001f\u007f]/.test(invocation.ompInferenceCredential))throw new AdminAdapterError('invalid_payload','active inference credential is unavailable');
    bodyValue={...invocation.body,apiKey:invocation.ompInferenceCredential};
  }
  const body = bodyValue === undefined ? undefined : JSON.stringify(bodyValue);
  if (body && new TextEncoder().encode(body).byteLength > ADMIN_ADAPTER_LIMITS.maxRequestBytes) throw new AdminAdapterError("body_too_large", "request exceeds the bounded size limit");
  const headers = headersFor(invocation.credential);
  if (body) headers.set("content-type", "application/json");
  const settingsIdentity=settingsClusterIdentity(invocation.descriptor.operationId);
  if(settingsIdentity){if(!isSettingsClusterDescriptor(invocation.descriptor)||invocation.resolvedPath!==invocation.descriptor.pathTemplate||invocation.queryParameters.length!==0)throw new AdminAdapterError('adapter_unavailable','invalid settings request');try{assertSettingsClusterRequest(invocation.descriptor.operationId,invocation.body)}catch{throw new AdminAdapterError('invalid_payload','invalid settings request')}}
  const comboIdentity=compressionComboIdentity(invocation.descriptor.operationId);
  if(comboIdentity){const d=invocation.descriptor,part=invocation.resolvedPath.match(/^\/api\/context\/combos\/([^/]+)(?:\/assignments)?$/);if(!isCompressionComboDescriptor(d)||invocation.body!==undefined||invocation.queryParameters.length!==0||(d.pathTemplate.includes('{id}')?(!part||!safeCompressionComboRequestId(part[1])||invocation.resolvedPath!==d.pathTemplate.replace('{id}',part[1]!)):invocation.resolvedPath!==d.pathTemplate))throw new AdminAdapterError('invalid_path','invalid combo request');}
  const statusIdentity = serviceStatusIdentity(invocation.descriptor.operationId);
  if (statusIdentity && (!isServiceStatusDescriptor(invocation.descriptor) || invocation.body !== undefined || invocation.queryParameters.length !== 0)) throw new AdminAdapterError('adapter_unavailable','operation has no qualified service status adapter');
  const identity = serviceToggleIdentity(invocation.descriptor.operationId);
  if (identity && !isServiceToggleDescriptor(invocation.descriptor)) throw new AdminAdapterError("adapter_unavailable", "operation has no qualified service setting adapter");
  if (identity) {
    const value = invocation.body;
    if (invocation.queryParameters.length !== 0 || !value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 1 || typeof (value as Record<string, unknown>).enabled !== "boolean") throw new AdminAdapterError("invalid_payload", "service setting request is invalid");
  }
  let lifetime: FetchLifetime;
  try { lifetime = await fetchTyped(invocation, body, headers); }
  catch (error) {
    if (!identity && !statusIdentity && !comboIdentity && !settingsIdentity) throw error;
    if (error instanceof AdminAdapterError) throw new AdminAdapterError(error.code, settingsIdentity ? "settings request failed" : "service setting request failed", error.status);
    throw new AdminAdapterError("request_failed", settingsIdentity ? "settings request failed" : "service setting request failed");
  }
  try {
    if (identity) try {
      const response = lifetime.response;
      if (!response.ok) { if (response.body) void response.body.cancel().catch(() => undefined); return { status: response.status, headers: {} }; }
      if (response.status !== 204) throw new AdminAdapterError("invalid_payload", "service setting response status is invalid", response.status);
      let bytes: Uint8Array;
      try { bytes = await readBounded(response, ADMIN_ADAPTER_LIMITS.maxResponseBytes, invocation.onProgress, lifetime.signal, invocation.signal); }
      catch (error) {
        if (error instanceof AdminAdapterError) throw new AdminAdapterError(error.code, "service setting response failed", error.status);
        throw new AdminAdapterError("request_failed", "service setting response failed");
      }
      if (bytes.byteLength !== 0) throw new AdminAdapterError("invalid_payload", "service setting response was not empty", response.status);
      return { status: response.status, headers: {} };
    } catch (error) {
      if (error instanceof AdminAdapterError) throw new AdminAdapterError(error.code, "service setting response failed", error.status);
      throw new AdminAdapterError("request_failed", "service setting response failed");
    }
    if(settingsIdentity)try{
      const response=lifetime.response;if(!response.ok){if(response.body)void response.body.cancel().catch(()=>undefined);return {status:response.status,headers:{}};}
      if(response.status!==200||response.headers.get('content-type')?.split(';',1)[0]?.trim().toLowerCase()!=='application/json')throw new AdminAdapterError('invalid_payload','invalid settings response',response.status);
      const bytes=await readBounded(response,ADMIN_ADAPTER_LIMITS.maxResponseBytes,invocation.onProgress,lifetime.signal,invocation.signal),source=invocation.descriptor.source!;
      const data=projectSettingsCluster({operationId:invocation.descriptor.operationId,sha256:source.sha256,gitBlobSha:source.gitBlobSha},parseJson(bytes));return {status:response.status,headers:{},data};
    }catch(error){if(error instanceof AdminAdapterError)throw new AdminAdapterError(error.code,'settings response failed',error.status);throw new AdminAdapterError('request_failed','settings response failed');}
    if (comboIdentity) try {
      const response=lifetime.response;
      if(!response.ok){if(response.body)void response.body.cancel().catch(()=>undefined);return {status:response.status,headers:{}};}
      if(response.status!==200||response.headers.get('content-type')?.split(';',1)[0]?.trim().toLowerCase()!=='application/json')throw new AdminAdapterError('invalid_payload','invalid combo response',response.status);
      const bytes=await readBounded(response,ADMIN_ADAPTER_LIMITS.maxResponseBytes,invocation.onProgress,lifetime.signal,invocation.signal),source=invocation.descriptor.source!;
      const data=projectCompressionCombos({operationId:invocation.descriptor.operationId,sha256:source.sha256,gitBlobSha:source.gitBlobSha},parseJson(bytes));return {status:response.status,headers:{},data};
    }catch(error){if(error instanceof AdminAdapterError)throw new AdminAdapterError(error.code,'combo response failed',error.status);throw new AdminAdapterError('request_failed','combo response failed');}
    if (statusIdentity) try {
      const response=lifetime.response;
      if (!response.ok) { if(response.body) void response.body.cancel().catch(()=>undefined); return {status:response.status,headers:{}}; }
      if (response.status!==200 || response.headers.get('content-type')?.split(';',1)[0]?.trim().toLowerCase()!=='application/json') throw new AdminAdapterError('invalid_payload','invalid service status response',response.status);
      const bytes=await readBounded(response,ADMIN_ADAPTER_LIMITS.maxResponseBytes,invocation.onProgress,lifetime.signal,invocation.signal);
      const source=invocation.descriptor.source!;
      const data=projectServiceStatus({operationId:invocation.descriptor.operationId,sha256:source.sha256,gitBlobSha:source.gitBlobSha},parseJson(bytes));
      return {status:response.status,headers:{},data};
    } catch(error) {
      if(error instanceof AdminAdapterError) throw new AdminAdapterError(error.code,'service status response failed',error.status);
      throw new AdminAdapterError('request_failed','service status response failed');
    }
    const mutation=cliMutationIdentity(invocation.descriptor.operationId)??cliExtraIdentity(invocation.descriptor.operationId),protectedResponse=!!vscodeCatalogIdentity(invocation.descriptor.operationId)||!!managementProxyIdentity(invocation.descriptor.operationId)||!!vscodeViewIdentity(invocation.descriptor.operationId)||!!mutation||!!omp;
    if(protectedResponse&&!lifetime.response.ok){if(lifetime.response.body)void lifetime.response.body.cancel().catch(()=>undefined);return {status:lifetime.response.status,headers:{}};}
    const contentType = lifetime.response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
    const expected = invocation.descriptor.mediaType?.response?.split(";", 1)[0]?.trim().toLowerCase();
    if (lifetime.response.ok && (!expected || contentType !== expected)) {
      if (lifetime.response.body) void lifetime.response.body.cancel().catch(() => undefined);
      throw new AdminAdapterError("invalid_payload", "response content type does not match the qualified JSON media type", lifetime.response.status);
    }
    let bytes: Uint8Array;
    try {
      bytes = await readBounded(lifetime.response, ADMIN_ADAPTER_LIMITS.maxResponseBytes, invocation.onProgress, lifetime.signal, invocation.signal);
    } catch (error) {
      if (!protectedResponse) throw error;
      if (lifetime.signal.aborted) {
        throw new AdminAdapterError(invocation.signal?.aborted ? "cancelled" : "timeout",
          invocation.signal?.aborted ? "administration request cancelled" : "administration request timed out");
      }
      if (error instanceof AdminAdapterError && error.code === "body_too_large") {
        throw new AdminAdapterError("body_too_large", "response exceeds the bounded size limit", lifetime.response.status);
      }
      throw new AdminAdapterError("request_failed", "administration request failed");
    }
    let data: unknown;
    try { data=parseJson(bytes); } catch(error) { if(protectedResponse)throw new AdminAdapterError('invalid_payload','invalid catalog response',lifetime.response.status); throw error; }
    if(omp){if(!data||typeof data!=='object'||Array.isArray(data)||(data as Record<string,unknown>).success!==true)throw new AdminAdapterError('invalid_payload','invalid OMP mutation response',lifetime.response.status);data={success:true};}
    if(mutation){const source=invocation.descriptor.source!;try{data=projectCliMutation({operationId:invocation.descriptor.operationId,...source},data);}catch{throw new AdminAdapterError('invalid_payload','invalid CLI mutation response',lifetime.response.status);}}
    return { status: lifetime.response.status, headers: protectedResponse ? {} : Object.fromEntries(lifetime.response.headers.entries()), data };
  } finally {
    lifetime.dispose();
  }
}

/** HEAD metadata never carries an entity, even when Content-Length describes a large GET. */
export async function invokeHeadAdapter(invocation: AdapterInvocation): Promise<AdapterResponse> {
  if (adapterFor(invocation.descriptor) !== "head" || invocation.body !== undefined) {
    throw new AdminAdapterError("adapter_unavailable", "operation has no qualified HEAD adapter");
  }
  const lifetime = await fetchTyped(invocation);
  try {
    const response = lifetime.response;
    // A non-conforming transport may supply a body; discard it without reading or waiting
    // on cancellation, which can itself stall or reject.
    if (response.body) void response.body.cancel().catch(() => undefined);
    if (lifetime.signal.aborted) {
      throw new AdminAdapterError(invocation.signal?.aborted ? "cancelled" : "timeout",
        invocation.signal?.aborted ? "administration request cancelled" : "administration request timed out");
    }
    const variants = invocation.descriptor.response!.variants;
    const variant = variants.find(item => item.statusCode === String(response.status))
      ?? variants.find(item => item.statusCode.toUpperCase() === `${Math.floor(response.status / 100)}XX`)
      ?? variants.find(item => item.statusCode === "default");
    if (response.status < 400 && variant?.body !== "empty") {
      throw new AdminAdapterError("invalid_payload", "HEAD response status has no explicit empty-body contract", response.status);
    }
    return { status: response.status, headers: Object.fromEntries(response.headers.entries()) };
  } finally {
    lifetime.dispose();
  }
}

/** OPTIONS success must match an explicitly qualified empty response. */
export async function invokeOptionsAdapter(invocation: AdapterInvocation): Promise<AdapterResponse> {
  if (adapterFor(invocation.descriptor) !== "options" || invocation.body !== undefined) {
    throw new AdminAdapterError("adapter_unavailable", "operation has no qualified OPTIONS adapter");
  }
  const lifetime = await fetchTyped(invocation, undefined, new Headers());
  try {
    const response = lifetime.response;
    const variants = invocation.descriptor.response!.variants;
    const variant = variants.find(item => item.statusCode === String(response.status))
      ?? variants.find(item => item.statusCode.toUpperCase() === `${Math.floor(response.status / 100)}XX`)
      ?? variants.find(item => item.statusCode === "default");
    if (response.ok) {
      if (variant?.body !== "empty") throw new AdminAdapterError("invalid_payload", "OPTIONS response status has no explicit empty-body contract", response.status);
      const bytes = await readBounded(response, ADMIN_ADAPTER_LIMITS.maxResponseBytes, invocation.onProgress, lifetime.signal, invocation.signal);
      if (bytes.byteLength !== 0) throw new AdminAdapterError("invalid_payload", "OPTIONS response was not empty", response.status);
    } else if (response.body) void response.body.cancel().catch(() => undefined);
    if (lifetime.signal.aborted) throw new AdminAdapterError(invocation.signal?.aborted ? "cancelled" : "timeout", "administration request cancelled or timed out");
    return { status: response.status, headers: Object.fromEntries(response.headers.entries()) };
  } finally { lifetime.dispose(); }
}

/** Text is accepted only for a closed, qualified bodyless read; projection happens in the registry. */
export async function invokeTextAdapter(invocation: AdapterInvocation): Promise<AdapterResponse> {
  if (adapterFor(invocation.descriptor) !== "text" || invocation.body !== undefined) {
    throw new AdminAdapterError("adapter_unavailable", "operation has no qualified text adapter");
  }
  const headers = headersFor(invocation.credential);
  headers.set("accept", "text/plain, application/json");
  const lifetime = await fetchTyped(invocation, undefined, headers);
  try {
    const response = lifetime.response;
    const bytes = await readBounded(response, ADMIN_ADAPTER_LIMITS.maxResponseBytes, invocation.onProgress, lifetime.signal, invocation.signal);
    if (!response.ok) return { status: response.status, headers: Object.fromEntries(response.headers.entries()) };
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "text/plain") throw new AdminAdapterError("invalid_payload", "response was not text/plain", response.status);
    let data: string;
    try { data = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch (error) { throw new AdminAdapterError("invalid_payload", "response was not valid UTF-8", response.status, { cause: error }); }
    return { status: response.status, headers: Object.fromEntries(response.headers.entries()), data };
  } finally {
    lifetime.dispose();
  }
}

export type MultipartFile = { field: string; path: string; filename?: string; contentType?: string };

export async function invokeMultipartAdapter(invocation: AdapterInvocation, files: readonly MultipartFile[], fields: Readonly<Record<string, string>> = {}): Promise<AdapterResponse> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(safeString(key, "multipart field"), safeString(value, key));
  for (const file of files) {
    const field = safeString(file.field, "multipart field");
    const path = await validateReadableFile(file.path, ADMIN_ADAPTER_LIMITS.maxFileBytes);
    const bytes = await readValidatedFile(path, ADMIN_ADAPTER_LIMITS.maxFileBytes);
    form.append(field, new Blob([bytes], { type: multipartContentType(file.contentType) }), multipartFilename(file.filename, path));
    invocation.onProgress?.({ phase: "upload", completed: bytes.byteLength, total: bytes.byteLength });
  }
  const lifetime = await fetchTyped(invocation, form, headersFor(invocation.credential));
  try {
    const bytes = await readBounded(lifetime.response, ADMIN_ADAPTER_LIMITS.maxResponseBytes, invocation.onProgress, lifetime.signal, invocation.signal);
    return { status: lifetime.response.status, headers: Object.fromEntries(lifetime.response.headers.entries()), data: parseJson(bytes) };
  } finally {
    lifetime.dispose();
  }
}

export async function invokeBinaryAdapter(invocation: AdapterInvocation, destination?: string): Promise<AdapterResponse> {
  const lifetime = await fetchTyped(invocation, undefined, headersFor(invocation.credential));
  try {
    const bytes = await readBounded(lifetime.response, ADMIN_ADAPTER_LIMITS.maxFileBytes, invocation.onProgress, lifetime.signal, invocation.signal);
    if (destination !== undefined) await writeProtectedFile(destination, bytes);
    return { status: lifetime.response.status, headers: Object.fromEntries(lifetime.response.headers.entries()), data: destination === undefined ? bytes : { destination, bytes: bytes.byteLength } };
  } finally {
    lifetime.dispose();
  }
}

export async function invokeSseAdapter(invocation: AdapterInvocation): Promise<AdapterResponse> {
  const lifetime = await fetchTyped(invocation, undefined, headersFor(invocation.credential));
  try {
    const bytes = await readBounded(lifetime.response, ADMIN_ADAPTER_LIMITS.maxSseBytes, invocation.onProgress, lifetime.signal, invocation.signal);
    const text = new TextDecoder().decode(bytes);
    const events: Array<{ event?: string; data: string; id?: string }> = [];
    let current: { event?: string; data: string[]; id?: string } = { data: [] };
    for (const line of text.split(/\r?\n/)) {
      if (line === "") {
        if (current.data.length > 0) {
          events.push({
            data: current.data.join("\n"),
            ...(current.event === undefined ? {} : { event: current.event }),
            ...(current.id === undefined ? {} : { id: current.id }),
          });
        }
        if (events.length > ADMIN_ADAPTER_LIMITS.maxSseEvents) throw new AdminAdapterError("body_too_large", "SSE event limit exceeded", lifetime.response.status);
        current = { data: [] };
        continue;
      }
      if (line.startsWith(":")) continue;
      const colon = line.indexOf(":");
      const field = colon < 0 ? line : line.slice(0, colon);
      const value = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
      if (field === "event") current.event = value.slice(0, 200);
      else if (field === "data") current.data.push(value.slice(0, ADMIN_ADAPTER_LIMITS.maxSseBytes));
      else if (field === "id") current.id = value.slice(0, 200);
    }
    return { status: lifetime.response.status, headers: Object.fromEntries(lifetime.response.headers.entries()), data: { events } };
  } finally {
    lifetime.dispose();
  }
}

export type WebSocketFactory = (url: string, options: { headers: Record<string, string> }) => WebSocket;

export async function invokeWebSocketAdapter(invocation: AdapterInvocation, factory: WebSocketFactory = (url, options) => {
  const HeaderWebSocket = WebSocket as unknown as new (target: string, init: { headers: Record<string, string> }) => WebSocket;
  return new HeaderWebSocket(url, options);
}): Promise<AdapterResponse> {
  const endpoint = validateAdminEndpoint(invocation.endpoint, invocation.requireLoopback ?? invocation.descriptor.auth?.domain === "local");
  const httpUrl = buildUrl({ ...invocation, endpoint: endpoint.toString() });
  httpUrl.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
  const url = httpUrl.toString();
  await invocation.authorize?.();
  if (invocation.signal?.aborted) throw new AdminAdapterError("cancelled", "WebSocket administration request cancelled");
  const socket = factory(url, { headers: Object.fromEntries(headersFor(invocation.credential).entries()) });
  const messages: unknown[] = [];
  let bytes = 0;
  return await new Promise((resolve, reject) => {
    const cleanup = () => { clearTimeout(timeout); invocation.signal?.removeEventListener("abort", cancel); };
    const timeout = setTimeout(() => { socket.close(); cleanup(); reject(new AdminAdapterError("timeout", "WebSocket administration request timed out")); }, ADMIN_ADAPTER_LIMITS.timeoutMs);
    const cancel = () => { socket.close(); cleanup(); reject(new AdminAdapterError("cancelled", "WebSocket administration request cancelled")); };
    if (invocation.signal?.aborted) cancel(); else invocation.signal?.addEventListener("abort", cancel, { once: true });
    socket.onopen = () => {
      if (invocation.body !== undefined) socket.send(JSON.stringify(invocation.body));
    };
    socket.onmessage = event => {
      const text = typeof event.data === "string" ? event.data : "";
      bytes += text.length;
      if (bytes > ADMIN_ADAPTER_LIMITS.maxWebSocketBytes || messages.length >= ADMIN_ADAPTER_LIMITS.maxWebSocketMessages) {
        socket.close(); cleanup(); reject(new AdminAdapterError("body_too_large", "WebSocket response exceeds the bounded limit")); return;
      }
      messages.push(text);
      invocation.onProgress?.({ phase: "stream", completed: messages.length, total: ADMIN_ADAPTER_LIMITS.maxWebSocketMessages });
    };
    socket.onerror = () => { socket.close(); cleanup(); reject(new AdminAdapterError("request_failed", "WebSocket administration request failed")); };
    socket.onclose = event => { cleanup(); if (event.code >= 4000) reject(new AdminAdapterError("request_failed", "WebSocket administration request closed")); else resolve({ status: 200, headers: {}, data: { messages } }); };
  });
}

export function requestExternalConsent(reason: ExternalConsentStatus["reason"], message: string, authorizationUrl?: string): ExternalConsentStatus {
  return { status: "operator-required", reason, message: message.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 500), ...(authorizationUrl ? { authorizationUrl: authorizationUrl.slice(0, 2_000) } : {}) };
}

export type JobHandle = { id: string; status: "queued" | "running" | "complete" | "failed" | "cancelled" };
export type JobPoller = (handle: JobHandle, signal: AbortSignal) => Promise<JobHandle & { result?: unknown; error?: string }>;

export async function runBoundedJob(start: () => Promise<JobHandle>, poll: JobPoller, signal?: AbortSignal, onProgress?: (update: ProgressUpdate) => void): Promise<JobHandle & { result?: unknown; error?: string }> {
  const started = Date.now();
  let handle = await start();
  if (!handle.id || !/^[A-Za-z0-9._:-]{1,200}$/.test(handle.id)) throw new AdminAdapterError("invalid_payload", "job returned an invalid identifier");
  for (let attempt = 0; attempt < ADMIN_ADAPTER_LIMITS.maxJobPolls; attempt++) {
    if (signal?.aborted) throw new AdminAdapterError("cancelled", "job polling cancelled");
    if (Date.now() - started > ADMIN_ADAPTER_LIMITS.maxJobDurationMs) throw new AdminAdapterError("job_timeout", "job exceeded its bounded duration");
    if (handle.status === "complete" || handle.status === "failed" || handle.status === "cancelled") return handle;
    onProgress?.({ phase: "poll", completed: attempt + 1, total: ADMIN_ADAPTER_LIMITS.maxJobPolls, message: `job ${handle.id}` });
    await new Promise(resolve => setTimeout(resolve, Math.min(1_000, 100 + attempt * 25)));
    handle = await poll(handle, signal ?? new AbortController().signal);
  }
  throw new AdminAdapterError("job_timeout", "job exceeded its bounded polling limit");
}

export type LocalProcessRunner = (programId: string, args: readonly string[], signal: AbortSignal, onProgress?: (update: ProgressUpdate) => void) => Promise<{ code: number; output?: string }>;

export async function invokeLocalProcessAdapter(programId: string, args: readonly string[], runner: LocalProcessRunner, signal?: AbortSignal, onProgress?: (update: ProgressUpdate) => void): Promise<AdapterResponse> {
  if (!/^[a-z][a-z0-9._-]{0,80}$/.test(programId) || args.some(arg => typeof arg !== "string" || /[\u0000\r\n]/.test(arg))) throw new AdminAdapterError("local_process_not_allowed", "local process is not an allowlisted program invocation");
  if (args.some(arg => /(?:^|\/)\.\.(?:\/|$)/.test(arg))) throw new AdminAdapterError("local_process_not_allowed", "local process arguments may not traverse paths");
  const result = await runner(programId, args, signal ?? new AbortController().signal, update => {
    update.message = "local process progress";
    onProgress?.(update);
  });
  return { status: result.code === 0 ? 200 : 502, headers: {}, data: { code: result.code, output: result.output?.slice(0, 8_000) } };
}

export async function validateReadableFile(input: string, maxBytes = ADMIN_ADAPTER_LIMITS.maxFileBytes): Promise<string> {
  if (!isAbsolute(input) || /[\u0000\r\n]/.test(input)) throw new AdminAdapterError("file_not_allowed", "file paths must be absolute and free of control characters");
  const path = resolve(input);
  const info = await lstat(path).catch((error: unknown) => { throw new AdminAdapterError("file_not_allowed", "file cannot be inspected", undefined, { cause: error }); });
  if (info.isSymbolicLink()) throw new AdminAdapterError("symlink_not_allowed", "symbolic-link input is not allowed");
  if (!info.isFile()) throw new AdminAdapterError("file_not_allowed", "input is not a regular file");
  if (info.size > maxBytes) throw new AdminAdapterError("file_too_large", "input exceeds the bounded file size");
  return path;
}

export async function writeProtectedFile(input: string, bytes: Uint8Array): Promise<string> {
  if (!isAbsolute(input) || /[\u0000\r\n]/.test(input)) throw new AdminAdapterError("file_not_allowed", "destination must be an absolute path");
  if (bytes.byteLength > ADMIN_ADAPTER_LIMITS.maxFileBytes) throw new AdminAdapterError("file_too_large", "destination payload exceeds the bounded file size");
  const path = resolve(input);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try {
    const info = await lstat(path);
    if (info.isSymbolicLink()) throw new AdminAdapterError("symlink_not_allowed", "symbolic-link destination is not allowed");
    throw new AdminAdapterError("destination_exists", "destination already exists; refusing overwrite");
  } catch (error) {
    if (error instanceof AdminAdapterError) throw error;
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw new AdminAdapterError("file_not_allowed", "destination cannot be inspected", undefined, { cause: error });
  }
  const handle = await open(path, "wx", 0o600).catch((error: unknown) => { throw new AdminAdapterError("destination_exists", "destination already exists; refusing overwrite", undefined, { cause: error }); });
  try {
    await handle.write(bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  return path;
}

/** Select only an explicitly qualified protocol adapter; unknown metadata is never guessed. */
function isServiceToggleDescriptor(descriptor: RegisteredOperation): boolean {
  const identity=serviceToggleIdentity(descriptor.operationId);
  return !!identity && typeof descriptor.adapterId === 'string' && descriptor.method === 'POST' && descriptor.operationId === `POST ${descriptor.pathTemplate}` && descriptor.source?.sha256 === identity[0] && descriptor.source.gitBlobSha === identity[1] && descriptor.coverage?.status === 'invokable' && descriptor.request?.body?.mediaType === 'application/json' && descriptor.mediaType?.response === null && descriptor.response?.variants.some(variant => variant.statusCode === '204' && variant.body === 'empty') === true;
}

function isServiceStatusDescriptor(descriptor: RegisteredOperation): boolean {
  const identity=serviceStatusIdentity(descriptor.operationId);
  return !!identity && typeof descriptor.adapterId === 'string' && descriptor.method === 'GET' && descriptor.operationId === `GET ${descriptor.pathTemplate}` && descriptor.source?.sha256 === identity[0] && descriptor.source.gitBlobSha === identity[1] && descriptor.coverage?.status === 'invokable' && descriptor.request?.body === null && descriptor.mediaType?.response === 'application/json';
}

function isCompressionComboDescriptor(descriptor: RegisteredOperation): boolean {
 const identity=compressionComboIdentity(descriptor.operationId);return !!identity&&typeof descriptor.adapterId==='string'&&descriptor.method==='GET'&&descriptor.operationId===`GET ${descriptor.pathTemplate}`&&descriptor.source?.sha256===identity[0]&&descriptor.source.gitBlobSha===identity[1]&&descriptor.coverage?.status==='invokable'&&descriptor.request?.body===null&&descriptor.mediaType?.response==='application/json';
}

function isSettingsClusterDescriptor(descriptor: RegisteredOperation): boolean {
 const identity=settingsClusterIdentity(descriptor.operationId),read=descriptor.method==='GET';return !!identity&&typeof descriptor.adapterId==='string'&&descriptor.operationId===`${descriptor.method} ${descriptor.pathTemplate}`&&descriptor.source?.sha256===identity[0]&&descriptor.source.gitBlobSha===identity[1]&&descriptor.coverage?.status==='invokable'&&descriptor.mediaType?.response==='application/json'&&(read?descriptor.request?.body===null:descriptor.request?.body?.mediaType==='application/json');
}

export function adapterFor(descriptor: RegisteredOperation): "json" | "text" | "head" | "options" | "multipart" | "binary" | "sse" | "websocket" | "operator-required" | "unavailable" {
  ensureDescriptor(descriptor);
  if (descriptor.coverage?.status === "operator-required") return "operator-required";
  if (typeof descriptor.adapterId !== "string") return "unavailable";
  if (descriptor.method === "HEAD") return descriptor.coverage?.status === "invokable"
    && descriptor.request?.body === null && (descriptor.mediaType?.request ?? null) === null
    && descriptor.response?.variants.some(variant => /^2(?:\d\d|XX)$/i.test(variant.statusCode) && variant.body === "empty") ? "head" : "unavailable";
  if (descriptor.method === "OPTIONS") return descriptor.coverage?.status === "invokable"
    && descriptor.request?.body === null && (descriptor.mediaType?.request ?? null) === null
    && descriptor.response?.variants.some(variant => /^2(?:\d\d|XX)$/i.test(variant.statusCode) && variant.body === "empty") ? "options" : "unavailable";
  if (serviceToggleIdentity(descriptor.operationId)) return isServiceToggleDescriptor(descriptor) ? 'json' : 'unavailable';
  if (serviceStatusIdentity(descriptor.operationId)) return isServiceStatusDescriptor(descriptor) ? 'json' : 'unavailable';
  if (compressionComboIdentity(descriptor.operationId)) return isCompressionComboDescriptor(descriptor) ? 'json' : 'unavailable';
  if (settingsClusterIdentity(descriptor.operationId)) return isSettingsClusterDescriptor(descriptor) ? 'json' : 'unavailable';
  const request = descriptor.request?.body?.mediaType ?? descriptor.mediaType?.request ?? null;
  const response = descriptor.mediaType?.response?.split(";", 1)[0]?.trim().toLowerCase();
  const mode = descriptor.streaming?.mode ?? "unknown";
  if (mode === "unknown") return "unavailable";
  if (mode === "websocket") return descriptor.streaming?.framing ? "websocket" : "unavailable";
  if (!response) return "unavailable";
  if (descriptor.request?.body !== null && descriptor.request?.body !== undefined && request === null) return "unavailable";
  if (mode === "sse") return response === "text/event-stream" ? "sse" : "unavailable";
  if (mode === "binary") return response === "application/octet-stream" ? "binary" : "unavailable";
  if (mode === "text") return response === "text/plain" && descriptor.coverage?.status === "invokable" && descriptor.method === "GET" && descriptor.request?.body === null && request === null ? "text" : "unavailable";
  if (request === "multipart/form-data") return "multipart";
  if (mode === "json" && (response === "application/json" || response.endsWith("+json"))) return "json";
  return "unavailable";
}
