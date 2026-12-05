import { createHash, randomUUID } from "node:crypto";
import { closeSync, openSync, writeSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createConnection } from "node:net";
import { lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, isAbsolute, join, parse, relative, resolve, sep, win32 } from "node:path";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import ts from "typescript";
import { isDeepStrictEqual, stripVTControlCharacters } from "node:util";
import { DISPLAY_NAME, PROVIDER_LIST_NAME } from "../src/identity.ts";
import { verifyPackage, type PackageVerificationResult } from "./verify-package.ts";
import { ResearchTraceClient } from "./windows-research-trace-client.ts";
import { reviewedOmpHostRelease } from "./omp-host-release.ts";
import { removeOwnedTree } from "./owned-cleanup.ts";
import { stopOwnedSmokeDaemon } from "./smoke-owned-daemon.ts";
export { removeOwnedTree as removeOwnedSmokeTree } from "./owned-cleanup.ts";

type JsonObject = Record<string, unknown>;
type CommandResult = { code: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string; dialogueCompleted: number };
type FixtureRequest = {
  method: string;
  path: string;
  authorization: string | undefined;
  startedAt: number;
  body?: JsonObject;
  responseBody?: JsonObject;
  status?: number;
  completedAt?: number;
  closedAt?: number;
  firstTokenAt?: number;
  stalled?: boolean;
  acknowledgementLostAfterMutation?: true;
  incompleteAcknowledgementBody?: true;
  failure?: string;
};
type FixtureServer = {
  url: string;
  requests: FixtureRequest[];
  setModelsStatus(status: 200 | 503): void;
  stallMetadata(): void;
  releaseMetadata(): void;
  setToolRead(path: string | undefined): void;
  setMappingAcknowledgementLoss(enabled: boolean): void;
  close(): Promise<void>;
};
type InferenceProtocol = "responses" | "chat-completions";
type NativePlatformEvidence = { targetId: string; os: "linux" | "darwin" | "windows"; architecture: "x64" | "arm64"; libc: "glibc" | "musl" | null };
type InferenceEvidence = {
  modelId: string;
  api: "openai-responses" | "openai-completions";
  path: string;
  postCount: 1;
  streamedText: true;
  usageObserved: true;
  metadataStalledThroughFirstToken?: true;
};
type LegacyCacheEvidence = { seeded: true; seederUninstalled: true; modelId: string; api: "openai-responses"; liveDiscoveryStatus: 503; selectable: false; inferencePosts: 0 };
type ToolContinuationEvidence = {
  modelId: string;
  api: "openai-completions";
  postCount: 2;
  tool: "read";
  fileResultObserved: true;
  streamedContinuation: true;
};

const packageRoot = resolve(import.meta.dir, "..");
const packageName = "@cruxexperts/cruxomni-omp-client";
const runtimeKey = "fixture-only-runtime-key";
const adminKey = "fixture-only-admin-key";
const metadataKey = "fixture-only-metadata-key";
const oldEnvKey = "fixture-only-old-environment-key";
const providerId = "omniroute";
const responsesModelId = "fixture-responses-model";
const chatModelId = "fixture-chat-model";
const legacyNativeModelId = "fixture-legacy-native-model";
const responsesReplyText = "Fixture streamed Responses reply.";
const chatReplyText = "Fixture streamed Chat Completions reply.";
const toolReplyText = "Fixture tool result received; continuation complete.";
const toolFileText = "Native tool continuation fixture file content.";
const toolReadCallId = "call_fixture_native_read";
const legacyCacheSeederName = "@fixture/omp-legacy-dynamic-cache-seeder";
const adminMappingPath = "/api/model-combo-mappings";
const adminMappingBody = { pattern: "fixture-native-admin-model", comboId: "fixture-native-combo", priority: 1, enabled: true, description: "Native administration smoke" };
const adminMappingRow = { id: "fixture-native-mapping", ...adminMappingBody, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
const commandTimeoutMs = 45_000;
const sensitiveEnvironment = /(api[_-]?key|access[_-]?token|secret|password|credential|authorization|private[_-]?key|openai|anthropic|gemini|aws_|azure_)/i;
const installedCliMode = "installed-cli";
let nativeCaptureFd: number | undefined;

function objectValue(value: unknown, label: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as JsonObject;
}

function stringValue(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function expectedOmpRecord(provenance: JsonObject): JsonObject {
  const values = provenance.upstreams;
  if (!Array.isArray(values)) throw new Error("provenance upstreams must be an array");
  const entry = values.map(value => objectValue(value, "upstream")).find(value => value.id === "omp");
  if (!entry) throw new Error("provenance has no OMP upstream");
  return entry;
}

type ExpectedHost = { version: string; commit: string; url: string; digest: string; checksumsUrl: string; checksumsDigest: string };
type HostCompatibility = { range: string; tested: string[] };

async function nativePlatformEvidence(): Promise<NativePlatformEvidence> {
  if (!["x64", "arm64"].includes(process.arch)) throw new Error("Unsupported smoke architecture");
  const architecture: "x64" | "arm64" = process.arch === "arm64" ? "arm64" : "x64";
  if (process.platform === "darwin") return { targetId: `darwin-${architecture}`, os: "darwin", architecture, libc: null };
  if (process.platform === "win32") return { targetId: `windows-${architecture}`, os: "windows", architecture, libc: null };
  if (process.platform !== "linux") throw new Error("Unsupported smoke platform");
  const report = process.report?.getReport();
  const header = report && typeof report === "object" && "header" in report ? objectValue(report.header, "native report header") : {};
  if (typeof header.glibcVersionRuntime === "string") return { targetId: `linux-${architecture}-glibc`, os: "linux", architecture, libc: "glibc" };
  const maps = await readFile("/proc/self/maps", "utf8").catch(() => "");
  if (maps.includes("ld-musl-")) return { targetId: `linux-${architecture}-musl`, os: "linux", architecture, libc: "musl" };
  throw new Error("Cannot establish the native Linux libc; no platform qualification assumed");
}

async function nativeAssetName(): Promise<string> {
  const platform = await nativePlatformEvidence();
  if (platform.os === "linux") return platform.libc === "musl" ? `omp-linux-musl-${platform.architecture}` : `omp-linux-${platform.architecture}`;
  if (platform.os === "darwin") return `omp-darwin-${platform.architecture}`;
  return `omp-windows-${platform.architecture}.exe`;
}

function expectedAssets(provenance: JsonObject, testedVersions: string[], assetName: string): ExpectedHost[] {
  const artifacts = provenance.artifacts;
  if (!Array.isArray(artifacts)) throw new Error("release artifact manifest has no artifacts array");
  const candidates = artifacts.map(value => objectValue(value, "release artifact"))
    .filter(value => value.upstream === "omp" && value.kind === "release_asset" && typeof value.url === "string" && new URL(value.url).pathname.endsWith(`/${assetName}`))
    .map(value => {
      const tag = stringValue(value.release_tag, "OMP release tag");
      const digest = stringValue(value.sha256, "OMP binary digest");
      const checksumsDigest = stringValue(value.checksums_sha256, "OMP checksums digest");
      if (!/^v\d+\.\d+\.\d+$/.test(tag) || !/^[0-9a-f]{64}$/.test(digest) || !/^[0-9a-f]{64}$/.test(checksumsDigest)) throw new Error("OMP release artifact has invalid immutable identity");
      return { version: tag.slice(1), commit: stringValue(value.peeled_commit, "OMP release commit"), url: stringValue(value.url, "OMP asset URL"), digest, checksumsUrl: stringValue(value.checksums_url, "OMP checksums URL"), checksumsDigest };
    })
    .filter(value => testedVersions.includes(value.version));
  for (const version of testedVersions) {
    if (candidates.filter(value => value.version === version).length > 1) throw new Error(`tested OMP ${version} has ambiguous native release artifacts`);
  }
  if (candidates.length === 0) throw new Error("No immutable OMP artifact is recorded for this native target");
  return candidates;
}

function isWithin(root: string, candidate: string): boolean {
  const path = relative(resolve(root), resolve(candidate));
  return path === "" || (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path));
}

async function sha256File(path: string): Promise<string> {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

type VerifiedHost = { path: string; mode: "release-asset" | "installed-cli"; version: string; digest: string };

async function hostCompatibilityContract(): Promise<HostCompatibility> {
  const manifest = objectValue(JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8")), "package manifest");
  const omp = objectValue(manifest.omp, "package manifest omp");
  const compatibility = objectValue(omp.compatibility, "package manifest omp.compatibility");
  const range = stringValue(compatibility.host, "package manifest omp.compatibility.host");
  if (!Array.isArray(compatibility.tested) || compatibility.tested.length === 0) throw new Error("package compatibility must name at least one tested OMP release");
  const tested = compatibility.tested.map((value, index) => stringValue(value, `package compatibility tested[${index}]`));
  if (tested.some(value => !/^\d+\.\d+\.\d+$/.test(value)) || new Set(tested).size !== tested.length) throw new Error("package compatibility tested releases must be unique exact semantic versions");
  return { range, tested };
}

async function verifiedBinary(assets: ExpectedHost[], supportedRange: string): Promise<VerifiedHost & { expected: ExpectedHost }> {
  const configured = process.env.OMP_BINARY_PATH ?? process.env.OMP_VERIFIED_BINARY;
  if (!configured || !isAbsolute(configured)) throw new Error("smoke requires OMP_BINARY_PATH as an absolute verified release asset path");
  const info = await lstat(configured).catch(() => undefined);
  const mode = process.env.OMP_SMOKE_HOST_MODE === installedCliMode ? installedCliMode : "release-asset";
  if (!info || (mode === "release-asset" ? !info.isFile() : !info.isFile() && !info.isSymbolicLink())) throw new Error(`OMP_BINARY_PATH is not an accepted executable file: ${configured}`);
  const resolved = await realpath(configured);
  if (!(await stat(resolved)).isFile()) throw new Error(`OMP_BINARY_PATH does not resolve to a regular file: ${configured}`);
  const observed = await sha256File(resolved);
  const version = await runCommand(configured, ["--version"], { cwd: packageRoot, env: cleanEnvironment(process.env), timeoutMs: 15_000 });
  if (version.code !== 0) throw new Error("OMP host did not report a version");
  const match = /\b(\d+\.\d+\.\d+)\b/.exec(`${version.stdout}\n${version.stderr}`);
  if (!match) throw new Error("OMP host version output did not contain semantic version data");
  const observedVersion = match[1]!;
  const expected = assets.find(item => item.version === observedVersion);
  if (mode === "release-asset") {
    if (!expected) throw new Error(`OMP ${observedVersion} is not in the tested release-asset matrix`);
    if (observed !== expected.digest) throw new Error(`OMP binary SHA-256 drift: expected ${expected.digest}, observed ${observed}`);
  } else {
    const cliManifestPath = resolve(resolved, "..", "..", "package.json");
    const cliManifest = objectValue(JSON.parse(await readFile(cliManifestPath, "utf8")), "installed OMP package manifest");
    if (cliManifest.name !== "@oh-my-pi/pi-coding-agent" || cliManifest.version !== observedVersion) throw new Error("installed OMP CLI identity does not match its version output");
    if (!Bun.semver.satisfies(observedVersion, supportedRange)) throw new Error(`installed OMP ${observedVersion} is outside supported range ${supportedRange}`);
  }
  return { path: configured, mode, version: observedVersion, digest: observed, expected: expected ?? { version: observedVersion, commit: "installed-cli", url: "installed-cli", digest: observed, checksumsUrl: "installed-cli", checksumsDigest: "0".repeat(64) } };
}

export function cleanEnvironment(source: NodeJS.ProcessEnv, profileRoot?: string, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
  const environment: NodeJS.ProcessEnv = {};
  const windows = platform === "win32";
  const profilePath = windows ? win32 : undefined;
  const joinProfile = (...parts: string[]): string => profilePath ? profilePath.join(...parts) : join(...parts);
  const allowedWindowsVariables = new Set([
    "PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "PROGRAMFILES", "PROGRAMFILES(X86)", "PROGRAMW6432",
    "PROGRAMDATA", "PUBLIC", "OS", "NUMBER_OF_PROCESSORS", "PROCESSOR_ARCHITECTURE", "PROCESSOR_IDENTIFIER",
    "PROCESSOR_LEVEL", "PROCESSOR_REVISION", "ALLUSERSPROFILE", "DRIVERDATA", "PSMODULEPATH",
  ]);
  const assign = (name: string, value: string, force = false): void => {
    if (windows) {
      const existingMatch = Object.keys(environment).find(existing => existing.toUpperCase() === name.toUpperCase());
      if (existingMatch && !force) return;
      if (existingMatch) delete environment[existingMatch];
      environment[name.toUpperCase()] = value;
    } else environment[name] = value;
  };
  for (const [name, value] of Object.entries(source)) {
    if (value === undefined || sensitiveEnvironment.test(name)) continue;
    if (windows ? allowedWindowsVariables.has(name.toUpperCase()) : ["PATH", "LANG", "LC_ALL", "TERM", "NO_COLOR", "TZ"].includes(name)) assign(name, value);
  }
  if (profileRoot) {
    const home = joinProfile(profileRoot, windows ? "windows-user" : "home");
    assign("HOME", home, true);
    assign("OMP_PROFILE", "omniroute-smoke", true);
    if (windows) {
      assign("USERPROFILE", home, true);
      assign("APPDATA", joinProfile(profileRoot, "windows-appdata", "Roaming"), true);
      assign("LOCALAPPDATA", joinProfile(profileRoot, "windows-appdata", "Local"), true);
      assign("TEMP", joinProfile(profileRoot, "windows-temp"), true);
      assign("TMP", joinProfile(profileRoot, "windows-temp"), true);
      const driveRoot = profilePath?.parse(home).root ?? parse(home).root;
      if (driveRoot) {
        assign("HOMEDRIVE", driveRoot.replace(/[\\/]$/, ""), true);
        assign("HOMEPATH", home.slice(driveRoot.length - 1), true);
      }
    } else {
      assign("XDG_CONFIG_HOME", joinProfile(profileRoot, "config"), true);
      assign("XDG_DATA_HOME", joinProfile(profileRoot, "data"), true);
      assign("XDG_CACHE_HOME", joinProfile(profileRoot, "cache"), true);
      assign("OMP_AGENT_DIR", joinProfile(profileRoot, "agent"), true);

    }
  }
  return environment;
}

type NpmInstallationEvidence = {
  method: "npm";
  version: string;
  archiveSha256: string;
  metadataGets: number;
  tarballGets: 1;
  installedFiles: number;
  ordinaryDirectory: true;
  fileDigestsMatched: true;
  noInstalledHostSdk: true;
  credentialFreeRegistry: true;
};

async function installedPackageFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const visit = async (directory: string): Promise<void> => {
    for (const entry of await readdir(join(root, directory), { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`installed package contains a symbolic link: ${path}`);
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile()) files.push(path.split(sep).join("/"));
      else throw new Error(`installed package contains a non-regular entry: ${path}`);
    }
  };
  await visit("");
  return files.sort();
}

async function verifyNativeInstalledPackage(
  installedRoot: string,
  profile: string,
  evidence: PackageVerificationResult,
  manifest: JsonObject,
): Promise<number> {
  if (!isAbsolute(installedRoot) || !isWithin(profile, installedRoot) || resolve(installedRoot) === resolve(profile)) {
    throw new Error("native npm install returned a package path outside its isolated profile");
  }
  let directory = resolve(profile);
  for (const component of relative(directory, installedRoot).split(sep)) {
    directory = join(directory, component);
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("native npm package path is not an ordinary directory");
  }
  if (!isWithin(await realpath(profile), await realpath(installedRoot))) {
    throw new Error("native npm package escaped its isolated profile through a filesystem link");
  }
  const files = await installedPackageFiles(installedRoot);
  if (files.length !== evidence.entries.length || files.some((file, index) => file !== evidence.entries[index])) {
    throw new Error("native npm package file inventory differs from the verified archive");
  }
  for (const file of files) {
    const digest = createHash("sha256").update(await readFile(join(installedRoot, file))).digest("hex");
    if (digest !== evidence.fileSha256[file]) throw new Error(`native npm package file differs from the verified archive: ${file}`);
  }
  const installedManifest = objectValue(JSON.parse(await readFile(join(installedRoot, "package.json"), "utf8")), "native installed manifest");
  if (installedManifest.name !== packageName || installedManifest.version !== manifest.version) {
    throw new Error("native npm package identity differs from the verified archive");
  }
  const modulesRoot = packageName.startsWith("@") ? resolve(installedRoot, "../..") : resolve(installedRoot, "..");
  if (basename(modulesRoot).toLowerCase() !== "node_modules") throw new Error("native npm install did not use the managed node_modules tree");
  const hostSdk = new Set(Object.keys(objectValue(manifest.peerDependencies, "packed host SDK peers")));
  const inspectDependencies = async (root: string): Promise<void> => {
    if (resolve(root) === resolve(installedRoot)) return;
    for (const entry of await readdir(root, { withFileTypes: true })) {
      const path = join(root, entry.name);
      if (entry.isSymbolicLink()) throw new Error("native npm dependency tree contains an unverified filesystem link");
      if (entry.isDirectory()) await inspectDependencies(path);
      else if (entry.isFile() && entry.name === "package.json") {
        const dependency = objectValue(JSON.parse(await readFile(path, "utf8")), "native installed dependency");
        if (typeof dependency.name === "string" && hostSdk.has(dependency.name)) {
          throw new Error(`native npm installation duplicated host SDK ${dependency.name}`);
        }
      }
    }
  };
  await inspectDependencies(modulesRoot);
  return files.length;
}

export async function installPackedPackage(
  binary: string,
  workspace: string,
  environment: NodeJS.ProcessEnv,
  profile: string,
  evidence: PackageVerificationResult,
  afterVerifiedInstall?: (installedRoot: string) => Promise<void>,
): Promise<NpmInstallationEvidence> {
  const archive = await readFile(evidence.archive);
  const digest = createHash("sha256").update(archive).digest("hex");
  if (digest !== evidence.archiveSha256) throw new Error("candidate archive changed after package verification");
  const integrity = `sha512-${createHash("sha512").update(archive).digest("base64")}`;
  const manifest = objectValue(JSON.parse(await readFile(join(evidence.extractedRoot, "package.json"), "utf8")), "packed manifest");
  if (manifest.name !== packageName) throw new Error("packed package name is not the candidate");
  const version = stringValue(manifest.version, "packed version");
  let registryUrl = "";
  let metadataGets = 0;
  let tarballGets = 0;
  let unexpectedRequests = 0;
  let credentialHeaders = false;
  const server = createServer((request, response) => {
    if (request.headers.authorization !== undefined || request.headers.cookie !== undefined) {
      credentialHeaders = true;
      fixtureResponse(response, 403, { error: "registry credentials are not permitted" });
      return;
    }
    let path: string;
    try {
      path = decodeURIComponent(new URL(request.url ?? "/", registryUrl).pathname);
    } catch {
      unexpectedRequests++;
      fixtureResponse(response, 400, { error: "invalid registry request" });
      return;
    }
    if ((request.method === "GET" || request.method === "HEAD") && path === `/${packageName}`) {
      if (request.method === "GET") metadataGets++;
      const metadata = {
        name: packageName,
        "dist-tags": { latest: version },
        versions: { [version]: { ...manifest, dist: { tarball: `${registryUrl}/candidate.tgz`, integrity } } },
      };
      if (request.method === "HEAD") response.end();
      else fixtureResponse(response, 200, metadata);
    } else if ((request.method === "GET" || request.method === "HEAD") && path === "/candidate.tgz") {
      if (request.method === "GET") tarballGets++;
      response.writeHead(200, { "content-type": "application/octet-stream", "content-length": archive.byteLength });
      response.end(request.method === "HEAD" ? undefined : archive);
    } else {
      unexpectedRequests++;
      fixtureResponse(response, 404, { error: "only the verified candidate is available" });
    }
  });
  await new Promise<void>((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolvePromise);
  });
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("npm fixture did not expose a loopback address");
    registryUrl = `http://127.0.0.1:${address.port}`;
    const result = await runCommand(binary, ["install", `${packageName}@${version}`, "--json"], {
      cwd: workspace,
      env: {
        ...environment,
        npm_config_registry: registryUrl,
        BUN_CONFIG_REGISTRY: registryUrl,
        BUN_INSTALL_CACHE_DIR: join(profile, "bun-cache"),
      },
    });
    const installed = requireJsonText(requireSuccess(result, "native npm install"), "native npm install");
    if (credentialHeaders || unexpectedRequests !== 0 || metadataGets === 0 || tarballGets !== 1) {
      throw new Error("native npm install did not exclusively fetch the verified candidate without credentials");
    }
    const installedFiles = await verifyNativeInstalledPackage(
      stringValue(installed.path, "native install path"), profile, evidence, manifest,
    );
    if (afterVerifiedInstall) await afterVerifiedInstall(stringValue(installed.path, "native install path"));
    return {
      method: "npm",
      version,
      archiveSha256: digest,
      metadataGets,
      tarballGets: 1,
      installedFiles,
      ordinaryDirectory: true,
      fileDigestsMatched: true,
      noInstalledHostSdk: true,
      credentialFreeRegistry: true,
    };
  } finally {
    await new Promise<void>((resolvePromise, reject) => server.close(error => error ? reject(error) : resolvePromise()));
  }
}

function fixtureResponse(response: ServerResponse, status: number, payload: unknown): void {
  const bytes = Buffer.from(JSON.stringify(payload));
  response.statusCode = status;
  response.setHeader("content-type", "application/json");
  response.setHeader("content-length", bytes.byteLength);
  response.end(bytes);
}

async function requestBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.byteLength;
    if (size > 2 * 1024 * 1024) throw new Error("fixture request body exceeds limit");
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function fixtureSseHeaders(response: ServerResponse): void {
  response.statusCode = 200;
  response.setHeader("content-type", "text/event-stream; charset=utf-8");
  response.setHeader("cache-control", "no-cache");
  response.flushHeaders();
}

function fixtureSseData(response: ServerResponse, payload: unknown): void {
  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function fixtureSseEvent(response: ServerResponse, event: string, payload: JsonObject): void {
  response.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function fixtureResponsesStream(response: ServerResponse, record: FixtureRequest, modelId: string): void {
  const responseId = "resp_fixture_stream";
  const itemId = "msg_fixture_stream";
  const text = responsesReplyText;
  const contentPart = { type: "output_text", text, annotations: [] };
  const outputItem = { id: itemId, type: "message", role: "assistant", status: "completed", content: [contentPart] };
  fixtureSseHeaders(response);
  fixtureSseEvent(response, "response.created", {
    type: "response.created",
    response: { id: responseId, object: "response", status: "in_progress", model: modelId, output: [] },
  });
  fixtureSseEvent(response, "response.output_item.added", {
    type: "response.output_item.added",
    output_index: 0,
    item: { id: itemId, type: "message", role: "assistant", status: "in_progress", content: [] },
  });
  fixtureSseEvent(response, "response.content_part.added", {
    type: "response.content_part.added",
    item_id: itemId,
    output_index: 0,
    content_index: 0,
    part: { type: "output_text", text: "", annotations: [] },
  });
  record.firstTokenAt = Date.now();
  fixtureSseEvent(response, "response.output_text.delta", {
    type: "response.output_text.delta",
    item_id: itemId,
    output_index: 0,
    content_index: 0,
    delta: text,
  });
  fixtureSseEvent(response, "response.output_text.done", {
    type: "response.output_text.done",
    item_id: itemId,
    output_index: 0,
    content_index: 0,
    text,
  });
  fixtureSseEvent(response, "response.content_part.done", {
    type: "response.content_part.done",
    item_id: itemId,
    output_index: 0,
    content_index: 0,
    part: contentPart,
  });
  fixtureSseEvent(response, "response.output_item.done", { type: "response.output_item.done", output_index: 0, item: outputItem });
  fixtureSseEvent(response, "response.completed", {
    type: "response.completed",
    response: {
      id: responseId,
      object: "response",
      status: "completed",
      model: modelId,
      output: [outputItem],
      usage: { input_tokens: 3, output_tokens: 5, total_tokens: 8 },
    },
  });
  response.end();
}

function fixtureChatCompletionStream(response: ServerResponse, record: FixtureRequest, modelId: string, text = chatReplyText): void {
  const id = "chatcmpl_fixture_stream";
  const created = 1_760_000_000;
  fixtureSseHeaders(response);
  fixtureSseData(response, {
    id,
    object: "chat.completion.chunk",
    created,
    model: modelId,
    choices: [{ index: 0, delta: { role: "assistant" }, finish_reason: null }],
  });
  record.firstTokenAt = Date.now();
  fixtureSseData(response, {
    id,
    object: "chat.completion.chunk",
    created,
    model: modelId,
    choices: [{ index: 0, delta: { content: text }, finish_reason: null }],
  });
  fixtureSseData(response, {
    id,
    object: "chat.completion.chunk",
    created,
    model: modelId,
    choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
    usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8 },
  });
  response.end("data: [DONE]\n\n");
}

function fixtureReadToolStream(response: ServerResponse, modelId: string, input: JsonObject): void {
  fixtureSseHeaders(response);
  const chunk = { id: "chatcmpl_fixture_tool", object: "chat.completion.chunk", created: 1_760_000_000, model: modelId };
  fixtureSseData(response, { ...chunk, choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{
    index: 0, id: toolReadCallId, type: "function", function: { name: "read", arguments: JSON.stringify(input) },
  }] }, finish_reason: null }] });
  fixtureSseData(response, { ...chunk, choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 3, completion_tokens: 5, total_tokens: 8 } });
  response.write("data: [DONE]\n\n");
  response.end();
}

function hasNativeReadResult(body: JsonObject): boolean {
  return Array.isArray(body.messages) && body.messages.some(value => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
    const message = objectValue(value, "native tool result message");
    return message.role === "tool" && message.tool_call_id === toolReadCallId
      && (typeof message.content === "string" ? message.content : JSON.stringify(message.content ?? null)).includes(toolFileText);
  });
}
function nativeReadFailureSummary(body: JsonObject): string {
  const messages = Array.isArray(body.messages) ? body.messages : [];
  const results = messages.filter((value): value is JsonObject => value !== null && typeof value === "object" && !Array.isArray(value) && (value as JsonObject).role === "tool");
  const matching = results.filter(message => message.tool_call_id === toolReadCallId);
  const shapes = messages.map(value => {
    if (value === null || typeof value !== "object" || Array.isArray(value)) return "non-object";
    const message = value as JsonObject;
    const role = ["system", "developer", "user", "assistant", "tool"].includes(String(message.role)) ? String(message.role) : "other";
    return `${role}(tool_calls=${Array.isArray(message.tool_calls) ? message.tool_calls.length : 0},content=${Array.isArray(message.content) ? "array" : typeof message.content})`;
  });
  const contents = results.map(message => typeof message.content === "string" ? message.content : JSON.stringify(message.content ?? null));
  const category = contents.some(text => /no result provided|\baborted\b/i.test(text)) ? "synthetic-or-aborted"
    : contents.some(text => /validat|invalid|required|parse error/i.test(text)) ? "validation"
      : contents.some(text => /denied|permission|approval/i.test(text)) ? "permission"
        : contents.some(text => /not found|no such file/i.test(text)) ? "not-found"
          : contents.some(text => text.includes(toolFileText)) ? "result-under-different-id" : "other-or-absent";
  return `tool results: ${results.length}; matching call ID: ${matching.length}; category: ${category}; message shapes: ${shapes.join(",")}`;
}


export async function startFixtureServer(): Promise<FixtureServer> {
  const requests: FixtureRequest[] = [];
  let mapping: typeof adminMappingRow | undefined;
  let loseMappingAcknowledgements = false;
  const metadataWaiters = new Set<() => void>();
  let modelsStatus: 200 | 503 = 200;
  let metadataStalled = false;
  let toolRead: { path: string; callSent: boolean } | undefined;
  const releaseMetadata = (): void => {
    metadataStalled = false;
    for (const release of [...metadataWaiters]) release();
  };
  const server = createServer(async (request, response) => {
    const host = request.socket.remoteAddress?.replace(/^::ffff:/, "");
    if (host !== "127.0.0.1" && host !== "::1") {
      fixtureResponse(response, 403, { error: "loopback_only" });
      return;
    }
    const path = request.url?.split("?", 1)[0] ?? "/";
    const record: FixtureRequest = {
      method: request.method ?? "",
      path,
      authorization: request.headers.authorization,
      startedAt: Date.now(),
    };
    requests.push(record);
    response.once("finish", () => {
      record.status = response.statusCode;
      record.completedAt = Date.now();
    });
    response.once("close", () => {
      record.closedAt = Date.now();
    });
    try {
      const body = await requestBody(request);
      let requestJson: JsonObject | undefined;
      if (body.length > 0) {
        try {
          requestJson = objectValue(JSON.parse(body), "fixture request body");
          record.body = requestJson;
        } catch {
          fixtureResponse(response, 400, { error: "invalid_json" });
          return;
        }
      }
      if (path === "/health" || path === "/api/health") {
        fixtureResponse(response, 200, { status: "ok", server: "fixture-omniroute" });
        return;
      }
      if (path === "/api/cloud/auth") {
        if (request.method !== "POST" || body.length !== 0 || request.headers.authorization !== `Bearer ${runtimeKey}`) {
          fixtureResponse(response, 401, { error: "invalid_api_key" });
          return;
        }
        fixtureResponse(response, 200, { connections: [], modelAliases: {} });
        return;
      }
      if (path === "/v1/models") {
        if (modelsStatus !== 200) {
          fixtureResponse(response, modelsStatus, { error: "fixture_model_discovery_unavailable" });
          return;
        }
        fixtureResponse(response, 200, {
          object: "list",
          data: [
            { id: responsesModelId, object: "model", owned_by: "fixture", supported_endpoints: ["responses"] },
            { id: chatModelId, object: "model", owned_by: "fixture", supported_endpoints: ["chat-completions"], supportsTools: true },
          ],
        });
        return;
      }
      if (path === "/v1/responses" || path === "/v1/chat/completions") {
        const expectedModel = path === "/v1/responses" ? responsesModelId : chatModelId;
        if (request.method !== "POST" || requestJson?.stream !== true || requestJson.model !== expectedModel) {
          fixtureResponse(response, 400, { error: "unexpected_inference_request" });
          return;
        }
        if (path === "/v1/chat/completions" && toolRead) {
          if (!toolRead.callSent) {
            const tools = Array.isArray(requestJson.tools) ? requestJson.tools : [];
            const read = tools.map(value => objectValue(value, "advertised tool")).find(value => {
              const definition = value.function;
              return definition !== null && typeof definition === "object" && !Array.isArray(definition)
                && objectValue(definition, "tool function").name === "read";
            });
            if (!read) throw new Error("native read tool was not advertised");
            const parameters = objectValue(objectValue(read.function, "read function").parameters, "read parameters");
            const properties = objectValue(parameters.properties, "read parameter properties");
            const pathField = Object.hasOwn(properties, "path") ? "path" : Object.hasOwn(properties, "file_path") ? "file_path" : undefined;
            if (!pathField || !Array.isArray(parameters.required) || parameters.required.some(field => field !== pathField && field !== "i")) {
              throw new Error("native read tool has an unsupported required input contract");
            }
            toolRead.callSent = true;
            // OMP injects a required `i` intent field into tool wire schemas.
            // Send a real intent so its agent loop can strip it before validating ReadTool.
            const input = { [pathField]: toolRead.path, ...(Object.hasOwn(properties, "i") ? { i: "Read the disposable continuation fixture." } : {}) };
            fixtureReadToolStream(response, expectedModel, input);
          } else {
            if (!hasNativeReadResult(requestJson)) throw new Error(`native continuation omitted the actual file read result (${nativeReadFailureSummary(requestJson)})`);
            fixtureChatCompletionStream(response, record, expectedModel, toolReplyText);
          }
          return;
        }
        if (path === "/v1/responses") fixtureResponsesStream(response, record, expectedModel);
        else fixtureChatCompletionStream(response, record, expectedModel);
        return;
      }
      if (path === "/api/models/catalog") {
        if (request.headers.authorization !== `Bearer ${metadataKey}`) {
          fixtureResponse(response, 401, { error: "metadata_unauthorized" });
          return;
        }
        if (metadataStalled) {
          record.stalled = true;
          await new Promise<void>(resolvePromise => {
            let release!: () => void;
            release = () => {
              metadataWaiters.delete(release);
              resolvePromise();
            };
            metadataWaiters.add(release);
          });
        }
        if (response.destroyed) return;
        fixtureResponse(response, 200, {
          catalog: { fixture: { models: [{ id: responsesModelId, context_length: 4096 }, { id: chatModelId, context_length: 4096 }] } },
        });
        return;
      }
      if (path === adminMappingPath || path === `${adminMappingPath}/${adminMappingRow.id}`) {
        if (request.headers.authorization !== `Bearer ${adminKey}`) {
          fixtureResponse(response, 401, { error: "admin_unauthorized" });
          return;
        }
        if (request.method === "GET" && requestJson === undefined) {
          record.responseBody = path === adminMappingPath
            ? { mappings: mapping ? [mapping] : [], total: mapping ? 1 : 0 }
            : { mapping: mapping ?? null };
          fixtureResponse(response, mapping || path === adminMappingPath ? 200 : 404, record.responseBody);
          return;
        }
        if (path === adminMappingPath && request.method === "POST" && isDeepStrictEqual(requestJson, adminMappingBody) && !mapping) {
          mapping = { ...adminMappingRow };
          if (loseMappingAcknowledgements) {
            record.acknowledgementLostAfterMutation = true;
            record.incompleteAcknowledgementBody = true;
            response.writeHead(201, { "content-type": "application/json" });
            response.end('{"mapping":');
          } else fixtureResponse(response, 201, { mapping });
          return;
        }
        if (path === `${adminMappingPath}/${adminMappingRow.id}` && request.method === "DELETE" && requestJson === undefined && mapping) {
          mapping = undefined;
          if (loseMappingAcknowledgements) {
            record.acknowledgementLostAfterMutation = true;
            record.incompleteAcknowledgementBody = true;
            response.writeHead(200, { "content-type": "application/json" });
            response.end('{"success":');
          } else fixtureResponse(response, 200, { success: true });
          return;
        }
        fixtureResponse(response, 400, { error: "unexpected_mapping_request" });
        return;
      }
      if (path.startsWith("/api/")) {
        if (request.headers.authorization !== `Bearer ${adminKey}` && request.headers.authorization !== `Bearer ${runtimeKey}` && request.headers.authorization !== `Bearer ${metadataKey}`) {
          fixtureResponse(response, 401, { error: "unauthorized" });
          return;
        }
        fixtureResponse(response, 200, { ok: true, fixture: true, operation: path });
        return;
      }
      fixtureResponse(response, 404, { error: "not_found" });
    } catch (error) {
      record.failure = error instanceof Error ? error.message : String(error);
      fixtureResponse(response, 500, { error: record.failure });
    }
  });
  await new Promise<void>((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolvePromise());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("fixture server did not expose a loopback address");
  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    setModelsStatus: status => { modelsStatus = status; },
    setToolRead: path => { toolRead = path === undefined ? undefined : { path, callSent: false }; },
    setMappingAcknowledgementLoss: enabled => { loseMappingAcknowledgements = enabled; },
    stallMetadata: () => { metadataStalled = true; },
    releaseMetadata,
    close: async () => {
      releaseMetadata();
      await new Promise<void>((resolvePromise, reject) => server.close(error => error ? reject(error) : resolvePromise()));
    },
  };
}


type CommandOptions = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  argv?: string[];
  timeoutMs?: number;
  input?: string;
  inputSteps?: Array<{ afterMs: number; text: string }>;
  dialogue?: DialogueStep[];
  diagnosticDispatch?: (phase: "rendered" | "dispatched") => Promise<void>;
  onDialogueProgress?: (completed: number, timedOut: boolean) => void;
  beforeTimeoutTermination?: (elapsedMs: number) => Promise<void>;
  windowsDiagnostic?: (event: JsonObject) => void;
  beforeStagingTermination?: () => Promise<void>;
  beforeResearchStop?: () => Promise<void>;
  windowsSetupFrame?: { endpoint: string; switchBound: boolean; observe: (observation: NativeSetupFrameObservation) => void };
  windowsAdminFrame?: { endpoint: string; marker: string; expected: () => NativeAdminExpected; planId: () => string | undefined; acceptPreview: (plan: NonNullable<NativeAdminExpected["plan"]>) => void; observe: (observation: JsonObject) => void };
};

export type DialogueStep = { when: RegExp | (() => RegExp); text: string | ((match: RegExpExecArray) => string); afterMs?: number; captureDuringDispatch?: boolean };

export function normalizeTerminalOutput(text: string): string {
  return stripVTControlCharacters(text.replace(/(?:\x1b\[|\x9b)[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e]/g, "")).replace(/\r\n?/g, "\n");
}

export function nativeAdminIoTimeoutMs(platform: NodeJS.Platform): number {
  if (platform !== "win32") return 105_000;
  // Three registration checks and one session check precede the dialogue.
  // Budget three bounded ACL checks for each of its eight admin commands
  // and two for the initial status config read, plus interaction time.
  return (4 + 8 * 3 + 2) * 30_000 + 105_000;
}

/**
 * Drives prompt-based input without treating a prompt redraw as a new prompt
 * while the previous response is still waiting to be written.
 */
export function createDialogueScheduler(
  steps: readonly DialogueStep[],
  dispatch: (step: DialogueStep, index: number, text: string) => Promise<void>,
  onError: (error: unknown) => void = () => undefined,
): { observe(chunk: string): boolean; cancel(): void; readonly completed: number } {
  let completed = 0;
  let pending = false;
  let failed = false;
  let cancelled = false;
  let buffer = "";
  let pendingTimer: ReturnType<typeof setTimeout> | undefined;
  let dispatchStarted = false;
  let pendingOutput = "";
  let pendingIndex = 0;

  const observe = (chunk: string): boolean => {
    if (failed || cancelled || completed >= steps.length) return false;
    if (pending) {
      if (dispatchStarted && steps[pendingIndex]?.captureDuringDispatch) pendingOutput = `${pendingOutput}${chunk}`.slice(-32_768);
      return false;
    }
    buffer = `${buffer}${chunk}`.slice(-32_768);
    const step = steps[completed]!;
    const when = typeof step.when === "function" ? step.when() : step.when;
    when.lastIndex = 0;
    const match = when.exec(normalizeTerminalOutput(buffer));
    if (!match) return false;

    pending = true;
    buffer = "";
    const index = completed;
    pendingIndex = index;
    pendingTimer = setTimeout(() => {
      pendingTimer = undefined;
      dispatchStarted = true;
      void Promise.resolve().then(() => dispatch(step, index, typeof step.text === "string" ? step.text : step.text(match))).then(() => {
        if (!cancelled) completed = index + 1;
      }).catch(error => {
        if (cancelled) return;
        failed = true;
        onError(error);
      }).finally(() => {
        if (!cancelled) {
          pending = false;
          dispatchStarted = false;
          buffer = "";
          const output = pendingOutput;
          pendingOutput = "";
          if (!failed && output) observe(output);
        }
      });
    }, step.afterMs ?? 100);
    return true;
  };

  return {
    observe,
    cancel() {
      cancelled = true;
      if (pendingTimer !== undefined) clearTimeout(pendingTimer);
    },
    get completed() { return completed; },
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function availableOperationDescriptionPattern(operationId: string): RegExp {
  return new RegExp(`(?:^|[\\r\\n])[ \\t]*(?:│[ \\t]*)?${escapeRegExp(operationId)}[ \\t]*·[ \\t]*available[ \\t]*(?:│[ \\t]*)?(?=\\r*$)`, "im");
}

export function availableOperationMenuPattern(category: string, operationId: string): RegExp {
  const description = availableOperationDescriptionPattern(operationId);
  return new RegExp(`Operations in ${escapeRegExp(category)}[\\s\\S]{0,4000}${description.source}`, description.flags);
}

export function nativePtyDialogueText(text: string): string {
  return text === "__ESC__" ? "\u001b" : text;
}

export const nativeLoginCommandRenderedPattern = /\/login[^\n]*\n[^\n]*\blogin\s+Login: choose provider/i;
// ConPTY can render a selected provider row without repainting the footer hint.
export const nativeLoginSelectorReadyPattern = /Select provider to login[\s\S]{0,2400}?(?:Type to search|│[ \t]*❯[ \t]*[\p{L}\p{N}])/iu;
export const nativeLoginCommandCompletedPattern = /\/login[ \t]+\[provider\|redirect URL\]/i;

// Native readiness requires the committed binding and a live chat catalog.
export const nativeSetupActivatedPattern = /omniroute:[ \t]*source=native profile;\s*(?:runtime environment overrides ignored; native source never falls back;\s*)?catalog ready;\s*chat models=[1-9]\d*;\s*live rows=[1-9]\d*/i;
// The host status line uses provider-specific icons and may select a default model.
export const nativePromptPattern = /π-omniroute-smoke[ \t]*>[ \t]*[^>\r\n]{0,119}[^>\s][ \t]*>/u;
export const nativeAdminInitialStep: DialogueStep = {
  when: /omniroute operations: (?:disabled|enabled); \/omniroute-admin enable, disable, or search; mutations require an interactive human confirmation/,
  text: "/omniroute-admin enable\n",
  afterMs: 0,
  captureDuringDispatch: true,
};
// The Windows host can repaint only the question and its keyboard controls.
const switchQuestion = /Use a native OmniRoute profile connection instead of the environment connection\?/;
const compactSwitchControls = /[ \t]*│[ \t]*\n[ \t]*│[ \t]*\(⎋ to cancel, ⏎ to submit\)[ \t]*│/;
export const nativeSwitchFrameMarker = "Use a native OmniRoute profile connection instead of the environment connection? │\n│ (⎋ to cancel, ⏎ to submit) │";
const detailedSwitchPrompt = /[\s\S]{0,1500}This OMP profile will use the endpoint and runtime key you enter\.\s*Environment variables remain unchanged; a missing native credential will fail closed\.[\s\S]{0,500}\byes\/no(?:│|[ \t\r\n]|$)/;
export const nativeEnvironmentSwitchConfirmationPattern = new RegExp(
  switchQuestion.source + "(?:" + detailedSwitchPrompt.source + "|" + compactSwitchControls.source + ")", "i",
);
const nativeAdminLabelPattern = (label: "Yes" | "No") => `\\b${label}(?=│|[ \\t\\r\\n]|$)`;
const nativeAdminYesLabel = nativeAdminLabelPattern("Yes");
const nativeAdminNoLabel = nativeAdminLabelPattern("No");
export const nativeAdminEnableConfirmationPattern = new RegExp(`Enable OmniRoute administration[\\s\\S]{0,1000}${nativeAdminYesLabel}[\\s\\S]{0,1000}${nativeAdminNoLabel}`, "i");
export const nativeAdminApplyConfirmationPattern = new RegExp(`Confirm this exact target, side effect, and irreversible consequence\\?[\\s\\S]{0,1000}❯[ \\t]*${nativeAdminYesLabel}[\\s\\S]{0,1000}${nativeAdminNoLabel}`, "i");
export const nativeAdminUnknownOutcomePattern = /administration outcome is unknown; reconcile before retrying \(([a-z0-9-]+)\)/i;
export const nativeAdminEmptyMappingReadPattern = /read result for GET \/api\/model-combo-mappings:[\s\S]{0,200}?"mappings"\s*:\s*\[\s*\]\s*,\s*"total"\s*:\s*0\s*\}/i;
export const nativeAdminMappingReadPattern = /read result for GET \/api\/model-combo-mappings:[\s\S]{0,1500}?\{[^{}]*?"id"\s*:\s*"([a-z0-9-]+)"[^{}]*?"pattern"\s*:\s*"fixture-native-admin-model"[^{}]*?\}/i;

export function nativeAdminApplyOutcomeStep(currentPlanId: () => string | undefined, readId: string): DialogueStep {
  return {
    when: () => new RegExp(`administration outcome is unknown; reconcile before retrying \\(${escapeRegExp(currentPlanId() ?? "__missing__")}\\)|administration apply failed \\([^\\r\\n)]{1,100}\\); no retry was attempted|administration apply (?:cancelled|denied); no request was sent|administration plan (?:was not applied|applied:)`, "i"),
    text: match => nativeAdminUnknownOutcomePattern.test(match[0]) ? `/omniroute-admin ${readId}\n` : "__SIGTERM__",
    afterMs: 500,
  };
}

// Project only fixed notification categories; neither terminal text nor plan IDs leave memory.
export function nativeAdminApplyNotification(output: string, currentPlanId: string | undefined): string {
  const normalized = normalizeTerminalOutput(output);
  const start = normalized.lastIndexOf("Type APPLY to confirm plan");
  if (start < 0) return "not-observed";
  const text = normalized.slice(start);
  const unknown = [...text.matchAll(new RegExp(nativeAdminUnknownOutcomePattern.source, "gi"))];
  if (currentPlanId && unknown.some(match => match[1] === currentPlanId)) return "unknown-current-plan";
  if (/administration apply failed \(plan-expired\); no retry was attempted/i.test(text)) return "failed-plan-expired";
  if (/administration apply failed \([^\r\n)]{1,100}\); no retry was attempted/i.test(text)) return "failed-other";
  if (/administration apply cancelled; no request was sent/i.test(text)) return "cancelled";
  if (/administration apply denied; no request was sent/i.test(text)) return "denied";
  if (/administration plan was not applied/i.test(text)) return "not-applied";
  if (/administration plan applied:/i.test(text)) return "applied";
  return "not-observed";
}

export function nativeAdminFailureSnapshot(output: string, dialogueCompleted: number, currentPlanId: string | undefined, requests: readonly FixtureRequest[]): JsonObject {
  const relevant = requests.filter(request => request.path === adminMappingPath || request.path.startsWith(`${adminMappingPath}/`));
  const count = (method: string): number => Math.min(255, relevant.filter(request => request.method === method).length);
  return {
    ...nativeAdminSelectorSnapshot(output, dialogueCompleted),
    applyNotification: nativeAdminApplyNotification(output, currentPlanId),
    fixtureGetCount: count("GET"), fixturePostCount: count("POST"), fixtureDeleteCount: count("DELETE"),
    malformedAcknowledgementSent: relevant.some(request => request.incompleteAcknowledgementBody === true),
  };
}

// Terminal bytes stay in memory; only fixed confirmation markers are retained.
export function nativeAdminSelectorSnapshot(output: string, dialogueCompleted: number): JsonObject {
  const fullOutput = normalizeTerminalOutput(output);
  const visible = fullOutput.slice(-32_768);
  const title = "Enable OmniRoute administration";
  const titleIndex = visible.lastIndexOf(title);
  const selector = titleIndex < 0 ? visible.slice(-2_000) : visible.slice(titleIndex);
  const yes = new RegExp(nativeAdminYesLabel, "i").exec(selector);
  const no = yes ? new RegExp(nativeAdminNoLabel, "i").exec(selector.slice(yes.index + yes[0].length)) : null;
  return {
    phase: dialogueCompleted === 0 ? "before-enable" : dialogueCompleted === 1 ? "awaiting-enable-confirmation" : "after-enable-confirmation",
    title: titleIndex < 0 ? "not-observed" : title,
    yes: yes !== null,
    no: new RegExp(nativeAdminNoLabel, "i").test(selector),
    titleToYes: titleIndex >= 0 && yes ? yes.index - title.length : null,
    yesToNo: no?.index ?? null,
    enableRegexMatched: nativeAdminEnableConfirmationPattern.test(fullOutput),
    outputTruncated: fullOutput.length > visible.length,
  };
}

export function nativeLoginSelectorShowsProvider(output: string, observedSwitch = false): boolean {
  const visible = normalizeTerminalOutput(output);
  const switchPrompt = visible.indexOf("Use a native OmniRoute profile connection instead of the environment connection?");
  if (switchPrompt < 0) {
    if (!observedSwitch) return false;
    const selector = visible.lastIndexOf("Select provider to login");
    return selector >= 0 && visible.slice(selector, selector + 2400).includes(PROVIDER_LIST_NAME);
  }
  const selector = visible.lastIndexOf("Select provider to login", switchPrompt);
  return selector >= 0 && visible.slice(selector, switchPrompt).includes(PROVIDER_LIST_NAME);
}

export function nativeAdminNewPlanPattern(previousId: string): RegExp {
  return new RegExp(`plan ((?!${escapeRegExp(previousId)}\\b)[a-z0-9-]+) created`, "i");
}

export function hasNativeUnknownOutcomes(output: string, planIds: readonly string[]): boolean {
  if (planIds.length !== 2 || new Set(planIds).size !== 2) return false;
  const warnings = [...output.matchAll(new RegExp(nativeAdminUnknownOutcomePattern.source, "gi"))]
    .map(match => match[1]);
  return warnings.length >= 2 && new Set(warnings).size === 2
    && planIds.every(id => warnings.includes(id));
}

export function hasNativeAvailableOperationDescription(output: string, operationId: string): boolean {
  const visible = normalizeTerminalOutput(output);
  return availableOperationDescriptionPattern(operationId).test(visible);
}

async function runCommand(command: string, args: string[], options: CommandOptions): Promise<CommandResult> {
  const timeout = options.timeoutMs ?? commandTimeoutMs;
  return await new Promise<CommandResult>((resolvePromise, reject) => {
    const child = spawn(command, args, { cwd: options.cwd, env: options.env, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;
    let dialogueScheduler: ReturnType<typeof createDialogueScheduler> | undefined;
    const diagnostics = options.windowsDiagnostic ? createWindowsDiagnosticCollector(options.windowsDiagnostic) : undefined;
    const finish = (result: Omit<CommandResult, "dialogueCompleted">): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      dialogueScheduler?.cancel();
      resolvePromise({ ...result, dialogueCompleted: dialogueScheduler?.completed ?? 0 });
    };
    const advanceDialogue = (chunk: string): void => {
      const dialogue = options.dialogue;
      if (!dialogue || !dialogueScheduler) return;
      dialogueScheduler.observe(chunk);
    };
    if (options.dialogue) {
      dialogueScheduler = createDialogueScheduler(options.dialogue, async (_step, index, text) => {
        await new Promise<void>((resolveWrite, rejectWrite) => {
          if (child.stdin.destroyed || child.stdin.writableEnded) {
            rejectWrite(new Error("command input closed before dialogue input was written"));
            return;
          }
          child.stdin.write(text, error => error ? rejectWrite(error) : resolveWrite());
        });
        if (index === options.dialogue!.length - 1) {
          await new Promise<void>(resolveEnd => setTimeout(resolveEnd, 250));
          child.stdin.end();
        }
      }, () => child.kill("SIGTERM"));
    }
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      setTimeout(() => child.kill("SIGKILL"), 2_000).unref();
      diagnostics?.finish();
      finish({ code: null, signal: "SIGTERM", stdout, stderr: `${stderr}\ncommand timeout` });
    }, timeout);
    child.stdout.on("data", chunk => {
      const text = String(chunk);
      stdout += text;
      advanceDialogue(text);
    });
    child.stderr.on("data", chunk => {
      const text = String(chunk);
      diagnostics?.observe(text);
      stderr += text;
      advanceDialogue(text);
    });
    child.once("error", error => {
      dialogueScheduler?.cancel();
      reject(error);
    });
    child.stdin.on("error", () => {});
    child.once("close", (code, signal) => { diagnostics?.finish(); finish({ code, signal, stdout, stderr }); });
    if (options.inputSteps && options.inputSteps.length > 0) {
      let elapsed = 0;
      for (const step of options.inputSteps) {
        elapsed += step.afterMs;
        setTimeout(() => child.stdin.write(step.text), elapsed).unref();
      }
      setTimeout(() => child.stdin.end(), elapsed + 100).unref();
    } else if (!options.dialogue) {
      if (options.input) child.stdin.write(options.input);
      child.stdin.end();
    }
  });
}

/** Require the RPC response, rather than treating package installation as a successful extension load. */
export function assertExtensionCommands(stdout: string, stderr: string): void {
  if (/failed to load extension|error loading extension/i.test(`${stdout}\n${stderr}`)) throw new Error("OMP reported an extension loader failure");
  let response: JsonObject | undefined;
  for (const line of stdout.split(/\r?\n/)) {
    try {
      const value = objectValue(JSON.parse(line), "RPC event");
      if (value.type === "response" && value.id === "omniroute-load-check" && value.command === "get_available_commands") response = value;
    } catch { /* Ignore non-JSON diagnostics and unrelated RPC events. */ }
  }
  const data = response && recordOrUndefined(response.data);
  if (response?.success !== true || !Array.isArray(data?.commands)) throw new Error("OMP did not return the extension command list");
  const commands = data.commands.map(recordOrUndefined).filter((item): item is JsonObject => item !== undefined);
  for (const name of ["omniroute", "cruxomni", "omniroute-admin", "cruxomni-admin", "omniroute-pricing", "cruxomni-pricing"]) {
    if (!commands.some(command => command.name === name && command.source === "extension")) throw new Error(`OMP did not register extension command ${name}`);
  }
}

function recordOrUndefined(value: unknown): JsonObject | undefined {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : undefined;
}

export async function checkExtensionLoad(binary: string, cwd: string, env: NodeJS.ProcessEnv, extensionPath?: string): Promise<void> {
  const result = await runCommand(binary, ["--mode", "rpc", "--no-session", "--no-skills", "--no-rules",
    ...(extensionPath ? ["-e", extensionPath] : []), "--model", `${providerId}/${responsesModelId}`], {
    cwd, env,
    dialogue: [
      { when: /"type"\s*:\s*"ready"/, text: `${JSON.stringify({ id: "omniroute-load-check", type: "get_available_commands" })}\n`, captureDuringDispatch: true },
      { when: /"command"\s*:\s*"get_available_commands"/, text: "\n" },
    ],
  });
  assertExtensionCommands(result.stdout, result.stderr);
  if (result.code !== 0 || result.dialogueCompleted !== 2) throw new Error("OMP extension command check did not complete");
}

// Accept only the provider's fixed schema; terminal output is untrusted.
export function parseWindowsDiagnostic(line: string): JsonObject | undefined {
  const match = /^CRUX_WINDOWS_DIAGNOSTIC:(\{[^\r\n]{1,600}\})$/.exec(line);
  if (!match) return undefined;
  let event: unknown;
  try { event = JSON.parse(match[1]!); } catch { return undefined; }
  if (!event || typeof event !== "object" || Array.isArray(event)) return undefined;
  const value = event as JsonObject;
  if (!Number.isInteger(value.elapsedMs) || (value.elapsedMs as number) < 0 || (value.elapsedMs as number) > 0xffffff) return undefined;
  const keys = Object.keys(value).sort().join(",");
  if (value.kind === "login-prompt" && keys === "elapsedMs,kind,stage"
    && ["confirmed", "declined", "endpoint-requested", "credential-requested"].includes(String(value.stage))) return value;
  if ((value.kind === "config" || value.kind === "credential") && keys === "abortedAtEntry,elapsedMs,kind,outcome"
    && typeof value.abortedAtEntry === "boolean" && ["ok", "error", "aborted"].includes(String(value.outcome))) return value;
  if (value.kind === "staging" && keys === "elapsedMs,error,kind,outcome" && ["ok", "error"].includes(String(value.outcome))
    && ["none", "invalid-config", "corrupt-config", "insecure-permissions", "config-conflict", "pending-mismatch", "invalid-endpoint", "insecure-http", "other"].includes(String(value.error))) return value;
  if (value.kind === "admin" && keys === "elapsedMs,kind,outcome,phase"
    && ["entry", "invitation", "config", "runtime", "import", "synchronize", "command", "handler", "ui", "endpoint", "confirmation"].includes(String(value.phase))
    && ["start", "ok", "error", "unavailable"].includes(String(value.outcome))) return value;
  if (value.kind === "acl-close" && keys === "elapsedMs,kind,outcome" && value.outcome === "ok") return value;
  if (value.kind === "acl-phase" && keys === "elapsedMs,kind,phase" && ["stdin-finish", "exit"].includes(String(value.phase))) return value;
  if (value.kind === "acl-child-phase" && keys === "childElapsedMs,elapsedMs,kind,phase"
    && ["first-statement", "read-complete", "parse-complete", "checks-complete"].includes(String(value.phase))
    && Number.isInteger(value.childElapsedMs) && (value.childElapsedMs as number) >= 0 && (value.childElapsedMs as number) <= 0xffffff) return value;
  if (value.kind === "acl" && keys === "abortedAtEntry,elapsedMs,exitCode,kind,outcome,sentinel,signal"
    && typeof value.abortedAtEntry === "boolean" && ["ok", "error", "aborted"].includes(String(value.outcome))
    && (value.exitCode === null || (Number.isInteger(value.exitCode) && (value.exitCode as number) >= 0 && (value.exitCode as number) <= 255))
    && (value.signal === null || value.signal === "SIGTERM" || value.signal === "SIGKILL")
    && typeof value.sentinel === "string" && /^(?:|ACL_DIAGNOSTIC:(?:[1-9]|1[0-5]):[A-Za-z][A-Za-z0-9.]{0,159}:[A-Za-z][A-Za-z0-9.]{0,159})$/.test(value.sentinel)) return value;
  return undefined;
}

// The collector retains only a bounded partial line and emits schema-checked events.
export function createWindowsDiagnosticCollector(capture: (event: JsonObject) => void): { observe(text: string): void; finish(): void } {
  let buffer = "";
  const consume = (line: string): void => {
    const normalized = normalizeTerminalOutput(line);
    const start = normalized.indexOf("CRUX_WINDOWS_DIAGNOSTIC:");
    const event = start < 0 ? undefined : parseWindowsDiagnostic(normalized.slice(start).replace(/\n$/, ""));
    if (event) capture(event);
  };
  return {
    observe(text) {
      const lines = (buffer + text).split("\n");
      buffer = (lines.pop() ?? "").slice(-4096);
      for (const line of lines) consume(line);
    },
    finish() { consume(buffer); buffer = ""; },
  };
}

export function researchSetupFailureReproduced(setup: JsonObject): boolean {
  const staging = parseWindowsDiagnostic(`CRUX_WINDOWS_DIAGNOSTIC:${JSON.stringify(setup.stagingFailure)}`);
  return setup.completed === false && (setup.timedOut === true || (staging?.kind === "staging" && staging.outcome === "error"))
    && setup.dialogueCompleted === 7 && JSON.stringify(setup.setupEffects) === JSON.stringify([
      { route: "key-verification", finished: true, closed: true, status: 200 },
      { route: "models", finished: true, closed: true, status: 200 },
    ]);
}

export async function terminateAfterStagingObservation(observe: (() => Promise<void>) | undefined, terminate: () => void, timeoutMs = 1_500): Promise<void> {
  const { promise, resolve: expire } = Promise.withResolvers<void>();
  const timer = setTimeout(expire, timeoutMs);
  try {
    if (observe) await Promise.race([observe(), promise]);
  } catch { /* Observation failure must not prevent process cleanup. */ }
  finally {
    clearTimeout(timer);
    terminate();
  }
}

async function runPtyCommand(binary: string, options: CommandOptions): Promise<CommandResult> {
  let stdout = "";
  let timedOut = false;
  let stagingObservation: Promise<void> | undefined;
  const decoder = new TextDecoder();
  const writeInput = async (term: Bun.Terminal, text: string, beforeEnter?: () => Promise<void>): Promise<void> => {
    if (!text.endsWith("\n")) {
      term.write(text);
      return;
    }
    term.write(text.slice(0, -1));
    if (beforeEnter) await beforeEnter();
    await new Promise<void>((resolveWrite, rejectWrite) => {
      setTimeout(() => {
        if (term.closed) {
          rejectWrite(new Error("terminal closed before dialogue input was written"));
          return;
        }
        try {
          term.write("\r");
          resolveWrite();
        } catch (error) {
          rejectWrite(error);
        }
      }, 150).unref();
    });
  };
  let child: Bun.Subprocess | undefined;
  let dialogueScheduler: ReturnType<typeof createDialogueScheduler> | undefined;
  let setupStage: string | undefined;
  let adminConfirmationPending = false;
  let frameTimer: ReturnType<typeof setTimeout> | undefined;
  let framePoll: Promise<void> | undefined;
  const frameAbort = new AbortController();
  const pollFrame = (): void => {
    if (frameAbort.signal.aborted || framePoll) return;
    const completed = dialogueScheduler?.completed ?? -1;
    const stage = setupStage;
    const setup = options.windowsSetupFrame && ((completed === 2 && stage === undefined) || (completed === 3 && stage === "endpoint-requested") || (completed === 4 && stage === "credential-requested"));
    const admin = options.windowsAdminFrame && ((completed === 1 && adminConfirmationPending) || [6, 7, 8, 13, 14, 15].includes(completed));
    const target = setup ? options.windowsSetupFrame : admin ? options.windowsAdminFrame : undefined;
    if (!target) return;
    const confirmationPending = adminConfirmationPending;
    framePoll = (async () => {
      const frame = await readNativeSetupFrame(target.endpoint, frameAbort.signal, "text");
      const history = admin && [6, 7, 13, 14].includes(completed) ? await readNativeSetupFrame(target.endpoint, frameAbort.signal, "frame") : undefined;
      const doc = await readNativeSetupFrame(target.endpoint, frameAbort.signal, "doc");
      if (frameAbort.signal.aborted || dialogueScheduler?.completed !== completed) return;
      if (setup && options.windowsSetupFrame && setupStage === stage) {
        const observation = nativeSetupFrameObservation(frame, doc, completed, stage, options.windowsSetupFrame.switchBound);
        if (!observation) return;
        options.windowsSetupFrame.observe(observation);
        if (observation.accepted) {
          const marker = observation.prompt === "switch" ? nativeSwitchFrameMarker : observation.prompt === "endpoint" ? "OmniRoute base URL" : "OmniRoute API key";
          dialogueScheduler.observe(marker);
        }
      } else if (admin && options.windowsAdminFrame && (completed !== 1 || (confirmationPending && adminConfirmationPending))) {
        if (completed === 6 || completed === 13) {
          const observed = nativeAdminPlanIdObservation(history, completed === 13 ? options.windowsAdminFrame.planId() : undefined);
          options.windowsAdminFrame.observe({ prompt: "plan", ...observed.flags });
          if (observed.id) dialogueScheduler.observe(`plan ${observed.id} created`);
          return;
        }
        if (completed === 7 || completed === 14) {
          const observed = nativeAdminPreviewObservation(frame, history, doc, options.windowsAdminFrame.planId(), options.windowsAdminFrame.expected());
          options.windowsAdminFrame.observe({ prompt: "preview", ...observed.flags });
          if (observed.plan) { options.windowsAdminFrame.acceptPreview(observed.plan); dialogueScheduler.observe(options.windowsAdminFrame.marker); }
          return;
        }
        const observation = nativeAdminFrameObservation(frame, doc, completed, options.windowsAdminFrame.expected());
        if (!observation) return;
        options.windowsAdminFrame.observe(observation);
        if (observation.accepted) dialogueScheduler.observe(options.windowsAdminFrame.marker);
      }
    })().catch(() => undefined).finally(() => { framePoll = undefined; });
  };
  const diagnostics = options.windowsDiagnostic ? createWindowsDiagnosticCollector(event => {
    if (event.kind === "login-prompt") setupStage = String(event.stage);
    if (event.kind === "admin" && event.phase === "confirmation") adminConfirmationPending = event.outcome === "start";

    options.windowsDiagnostic?.(event);
    if (event.kind === "staging" && event.outcome === "error" && !stagingObservation) {
      dialogueScheduler?.cancel();
      stagingObservation = terminateAfterStagingObservation(options.beforeStagingTermination, () => {
        child?.kill("SIGTERM");
        setTimeout(() => child?.kill("SIGKILL"), 2_000).unref();
      });
    }
  }) : undefined;
  const terminal = new Bun.Terminal({
    cols: 160,
    rows: 50,
    data(term, bytes) {
      const text = decoder.decode(bytes, { stream: true });
      stdout += text;
      if (nativeCaptureFd !== undefined) {
        try {
          writeSync(nativeCaptureFd, bytes);
        } catch {
          child?.kill("SIGTERM");
        }
      }
      diagnostics?.observe(text);
      dialogueScheduler?.observe(text);
    },
  });
  if (options.dialogue) {
    dialogueScheduler = createDialogueScheduler(options.dialogue, async (_step, _index, text) => {
      if (text === "__OBSERVE_ONLY__") {
        options.onDialogueProgress?.(_index + 1, false);
        return;
      }
      if (text === "__SIGTERM__") {
        if (options.beforeResearchStop) await options.beforeResearchStop();
        options.onDialogueProgress?.(_index + 1, false);
        child?.kill("SIGTERM");
        return;
      }
      if (text === "\r" && options.diagnosticDispatch) await options.diagnosticDispatch("rendered").catch(() => undefined);
      if (terminal.closed) throw new Error("terminal closed before dialogue input was written");
      if (_index === 2 && options.windowsSetupFrame) {
        await guardNativeSwitchDispatch(
          kind => readNativeSetupFrame(options.windowsSetupFrame!.endpoint, frameAbort.signal, kind),
          () => ({ completed: dialogueScheduler?.completed ?? -1, stage: setupStage }),
          options.windowsSetupFrame.switchBound,
          options.windowsSetupFrame.observe,
        );
      }
      await writeInput(terminal, nativePtyDialogueText(text), options.windowsSetupFrame && _index === 4 ? async () => {
        // The source exposes no secret-mode property in the document. Observe
        // the actual painted mask after typing, before submitting the field.
        try { await delay(100, undefined, { signal: frameAbort.signal }); } catch { return; }
        await framePoll;
        pollFrame();
        await framePoll;
      } : undefined);
      if (text === "\r" && options.diagnosticDispatch) await options.diagnosticDispatch("dispatched").catch(() => undefined);
      options.onDialogueProgress?.(_index + 1, false);
    }, () => child?.kill("SIGTERM"));
  }
  child = Bun.spawn([binary, ...(options.argv ?? [])], {
    cwd: options.cwd,
    env: options.env,
    terminal,
  });
  if (options.inputSteps && options.inputSteps.length > 0) {
    let elapsed = 0;
    for (const step of options.inputSteps) {
      elapsed += step.afterMs;
      setTimeout(() => {
        if (step.text === "__SIGTERM__") child?.kill("SIGTERM");
        else if (step.text === "__ESC__") {
          if (!terminal.closed) terminal.write("\u001b");
        } else if (!terminal.closed) {
          void writeInput(terminal, step.text).catch(() => child?.kill("SIGTERM"));
        }
      }, elapsed).unref();
    }
  } else if (!options.dialogue && options.input) {
    void writeInput(terminal, options.input).catch(() => child?.kill("SIGTERM"));
  }
  if (options.windowsSetupFrame || options.windowsAdminFrame) frameTimer = setInterval(pollFrame, 150);
  let timeoutObservation: Promise<void> | undefined;
  const timeoutStarted = performance.now();
  const timeout = setTimeout(() => {
    timedOut = true;
    options.onDialogueProgress?.(dialogueScheduler?.completed ?? 0, true);
    const timeoutElapsedMs = Math.min(Math.floor(performance.now() - timeoutStarted), 0xffffff);
    dialogueScheduler?.cancel();
    timeoutObservation = (async () => {
      try {
        if (options.beforeTimeoutTermination) {
          let cleanupTimer: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([
              options.beforeTimeoutTermination(timeoutElapsedMs),
              new Promise<void>(done => { cleanupTimer = setTimeout(done, 1_500); }),
            ]);
          } finally {
            if (cleanupTimer) clearTimeout(cleanupTimer);
          }
        }
      } catch { /* Trace failure must not prevent process cleanup. */ }
      finally {
        child?.kill("SIGTERM");
        setTimeout(() => child?.kill("SIGKILL"), 2_000).unref();
      }
    })();
  }, options.timeoutMs ?? commandTimeoutMs);
  const code = await child.exited;
  clearTimeout(timeout);
  if (frameTimer) clearInterval(frameTimer);
  frameAbort.abort();
  await framePoll;
  await timeoutObservation;
  await stagingObservation;
  dialogueScheduler?.cancel();
  if (!terminal.closed) terminal.close();
  return {
    code: timedOut ? null : code,
    signal: timedOut ? "SIGTERM" : child.signalCode,
    stdout,
    stderr: timedOut ? "command timeout" : "",
    dialogueCompleted: dialogueScheduler?.completed ?? 0,
  };
}


function requireSuccess(result: CommandResult, label: string): string {
  if ([runtimeKey, adminKey, metadataKey, oldEnvKey].some(secret => result.stdout.includes(secret) || result.stderr.includes(secret))) throw new Error(`${label} leaked fixture credentials`);
  if (result.code !== 0) throw new Error(`${label} failed with exit ${result.code ?? "unknown"}: ${`${result.stdout}\n${result.stderr}`.slice(-2000)}`);
  return `${result.stdout}\n${result.stderr}`;
}

function requireJsonText(text: string, label: string): JsonObject {
  try {
    return objectValue(JSON.parse(text), label);
  } catch {
    const candidates = text.trim().split(/\r?\n/).reverse();
    for (const candidate of candidates) {
      try {
        return objectValue(JSON.parse(candidate), label);
      } catch {
        // OMP may print a human-readable prefix before its JSON result.
      }
    }
  }
  throw new Error(`${label} did not produce a JSON object`);
}

// Read only the pinned host's optional NDJSON interface. Responses are bounded
// in memory and projected to an allowlist; raw component state is never saved.
async function readTuiDebug(endpoint: string, op: "info" | "values"): Promise<JsonObject | undefined> {
  const { promise, resolve: resolveRequest } = Promise.withResolvers<JsonObject | undefined>();
  const socket = createConnection(endpoint);
  let buffer = "";
  let finished = false;
  const finish = (value?: JsonObject): void => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    socket.destroy();
    resolveRequest(value);
  };
  const timer = setTimeout(() => finish(), 1_000);
  socket.on("error", () => finish());
  socket.on("close", () => finish());
  socket.on("connect", () => socket.write(`${JSON.stringify({ op })}\n`));
  socket.on("data", chunk => {
    buffer += chunk.toString();
    if (buffer.length > 262_144) return finish();
    const end = buffer.indexOf("\n");
    if (end < 0) return;
    try {
      const value: unknown = JSON.parse(buffer.slice(0, end));
      if (typeof value === "object" && value !== null && !Array.isArray(value) && (value as JsonObject).ok === true) return finish(value as JsonObject);
    } catch { /* Unsupported or malformed protocol. */ }
    finish();
  });
  return await promise;
}

async function observeTuiDebug(endpoint: string): Promise<JsonObject> {
  const [info, values] = await Promise.all([readTuiDebug(endpoint, "info"), readTuiDebug(endpoint, "values")]);
  const state: JsonObject = { interface: info ? "available" : "unavailable", submitReady: "unavailable" };
  if (info) {
    state.focus = info.focused === null ? "none" : typeof info.focused === "string" ? "present" : "unavailable";
    state.altScreen = typeof info.alt_screen === "boolean" ? info.alt_screen : "unavailable";
    state.overlays = typeof info.overlays === "number" && Number.isInteger(info.overlays) && info.overlays >= 0 && info.overlays <= 100 ? info.overlays : "unavailable";
  }
  state.editorCandidates = "unavailable";
  state.focusMatchesEditor = "unavailable";
  state.fixtureCommandMatched = "unavailable";
  const valueMap = values?.values;
  if (typeof valueMap === "object" && valueMap !== null && !Array.isArray(valueMap)) {
    const editors = Object.entries(valueMap).filter(([, value]) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
      const fields = value as JsonObject;
      return typeof fields.textPreview === "string" && typeof fields.textLength === "number" &&
        typeof fields.previewTruncated === "boolean" && typeof fields.cursorLine === "number" &&
        typeof fields.cursorCol === "number" && typeof fields.lineCount === "number";
    });
    state.editorCandidates = editors.length;
    const focused = info?.focused;
    const focusedEditors = typeof focused === "string"
      ? editors.filter(([key]) => key.startsWith(`${focused}[`) || key.startsWith(`${focused}#`))
      : [];
    if (focused === null) state.focusMatchesEditor = false;
    else if (typeof focused === "string" && editors.length > 0) {
      state.focusMatchesEditor = focusedEditors.length > 0;
      state.focusMatchBasis = "component-kind-only";
    }
    const selected = focusedEditors.length === 1 ? focusedEditors[0] : editors.length === 1 ? editors[0] : undefined;
    if (selected) {
      const fields = selected[1] as JsonObject;
      state.fixtureCommandMatched = fields.textPreview === "/login" && fields.textLength === 6 && !fields.previewTruncated;
      state.draftLength = Number.isSafeInteger(fields.textLength) && (fields.textLength as number) >= 0 && (fields.textLength as number) <= 262_144 ? fields.textLength : "unavailable";
      state.lineCount = Number.isSafeInteger(fields.lineCount) && (fields.lineCount as number) >= 0 && (fields.lineCount as number) <= 262_144 ? fields.lineCount : "unavailable";
      const preview = fields.textPreview as string;
      state.draftCategory = fields.previewTruncated || preview.length !== fields.textLength ? "unavailable"
        : preview === "" ? "empty"
        : preview === "/login" ? "exact-login"
        : /^\/login\s+$/.test(preview) ? "login-trailing-whitespace"
        : /^\/login\s+\[provider\|redirect URL\]$/.test(preview) ? "login-usage-placeholder"
        : "other";
    }
  }
  return state;
}

export type NativeLoginDiagnosticIdentity = {
  runId: string;
  sourceRevision: string;
  archiveSha256: string;
  hostSha256: string;
  hostVersion: string;
  architecture: "x64" | "arm64";
};

export async function writeNativeLoginDiagnostic(path: string, identity: NativeLoginDiagnosticIdentity, observations: JsonObject): Promise<void> {
  if (!/^\d{1,20}$/.test(identity.runId) || !/^[0-9a-f]{40}$/.test(identity.sourceRevision)
    || !/^[0-9a-f]{64}$/.test(identity.archiveSha256) || !/^[0-9a-f]{64}$/.test(identity.hostSha256)
    || !/^\d+\.\d+\.\d+$/.test(identity.hostVersion) || !["x64", "arm64"].includes(identity.architecture)) {
    throw new Error("native login diagnostic identity is invalid");
  }
  const { runId, sourceRevision, archiveSha256, hostSha256, hostVersion, architecture } = identity;
  const temporaryPath = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, `${JSON.stringify({ schemaVersion: 2, diagnostic: "native-login-debug", identity: { runId, sourceRevision, archiveSha256, hostSha256, hostVersion, architecture }, observations }, null, 2)}\n`, { mode: 0o600, flag: "wx" });
    await rename(temporaryPath, path);
  } finally {
    await rm(temporaryPath, { force: true });
  }
}

async function nativePromptCancel(binary: string, cwd: string, environment: NodeJS.ProcessEnv, diagnosticIdentity?: NativeLoginDiagnosticIdentity, research?: { instrumented: boolean; observations: JsonObject }): Promise<{ prompted: boolean; cancelled: boolean }> {
  const dialogue = [
    { when: nativePromptPattern, text: "/login", afterMs: 4_000, captureDuringDispatch: true },
    // Complete the visible command with Tab before submitting it with Enter.
    { when: nativeLoginCommandRenderedPattern, text: "\t", afterMs: 0, captureDuringDispatch: true },
    { when: nativeLoginCommandCompletedPattern, text: "\r", afterMs: 0, captureDuringDispatch: true },
    { when: nativeLoginSelectorReadyPattern, text: "omniroute\n", afterMs: 250 },
    { when: /OmniRoute base URL/i, text: "\u001b", afterMs: 250 },
    { when: nativePromptPattern, text: "__SIGTERM__", afterMs: 250 },
  ];
  const diagnosticPath = process.env.OMP_SMOKE_LOGIN_DIAGNOSTIC_PATH;
  const endpoint = diagnosticPath || research ? (process.platform === "win32" ? `\\\\.\\pipe\\cruxomni-smoke-${randomUUID()}` : join(tmpdir(), `cruxomni-${randomUUID()}.sock`)) : undefined;
  const observations: JsonObject = { rendered: "not-observed", dispatched: "not-observed", delayed: "not-observed" };
  const traceClient = endpoint && research?.instrumented ? new ResearchTraceClient(endpoint) : undefined;
  const traceSamples: JsonObject[] = [];
  const sampleTrace = async (phase: string): Promise<void> => {
    if (!traceClient || !research) return;
    const trace = await traceClient.read();
    traceSamples.push({ phase, ...trace });
    research.observations.traceSamples = traceSamples;
    if (trace.status === "available") {
      research.observations.providerSentinelObserved = traceSamples.some(sample =>
        Array.isArray(sample.events) && sample.events.some(event =>
          typeof event === "object" && event !== null && "kind" in event && event.kind === "startup" && "a" in event && event.a === 19));
    }
  };
  let result: CommandResult;
  try {
    result = await runPtyCommand(binary, {
      cwd, env: endpoint ? { ...environment, OMP_TUI_DEBUG: endpoint, ...(research?.instrumented ? { OMP_RESEARCH_INPUT_TRACE: "1" } : {}) } : environment, timeoutMs: 30_000, dialogue,
      ...(traceClient ? { beforeTimeoutTermination: () => sampleTrace("timeout-before-termination") } : {}),
      ...(endpoint ? { diagnosticDispatch: async phase => {
        const started = Date.now();
        observations[phase] = await observeTuiDebug(endpoint);
        if (phase === "dispatched") {
          // This diagnostic-only sample is taken at least one second after the PTY write.
          const remaining = Math.max(0, 1_000 - (Date.now() - started));
          if (remaining > 0) {
            const { promise, resolve: done } = Promise.withResolvers<void>();
            setTimeout(done, remaining);
            await promise;
          }
          const elapsedMs = Date.now() - started;
          observations.delayed = { elapsedAfterDispatchMs: elapsedMs, ...await observeTuiDebug(endpoint) };
          await sampleTrace("dispatched");
        }
      } } : {}),
    });
  } finally {
    if (diagnosticPath && diagnosticIdentity) {
      await writeNativeLoginDiagnostic(diagnosticPath, diagnosticIdentity, observations);
    }
    if (endpoint && process.platform !== "win32") await rm(endpoint, { force: true }).catch(() => undefined);
  }
  const output = normalizeTerminalOutput(`${result.stdout}\n${result.stderr}`);
  if (research) {
    Object.assign(research.observations, observations, {
      dialogueCompleted: result.dialogueCompleted,
      timedOut: result.stderr === "command timeout",
      selectorVisible: nativeLoginSelectorReadyPattern.test(output),
      prompted: /OmniRoute base URL/i.test(output),
    });
    return { prompted: /OmniRoute base URL/i.test(output), cancelled: result.dialogueCompleted === dialogue.length };
  }
  const prompted = /OmniRoute base URL/i.test(output);
  const cancelled = result.dialogueCompleted === dialogue.length;
  if (!prompted || !cancelled || (result.code !== 0 && result.code !== 143 && result.signal !== "SIGTERM")) {
    throw new Error(`native setup did not expose a provider prompt and explicit cancellation (dialogue ${result.dialogueCompleted}/${dialogue.length}): ${output.replaceAll(runtimeKey, "[redacted]").replaceAll(adminKey, "[redacted]").slice(-2000)}`);
  }
  return { prompted, cancelled };
}

async function nativeWizardCancel(binary: string, cwd: string, environment: NodeJS.ProcessEnv): Promise<{ rendered: boolean; cancelled: boolean }> {
  const dialogue = [
    { when: nativePromptPattern, text: "/omniroute setup\n", afterMs: 4_000 },
    { when: new RegExp(`${DISPLAY_NAME}\\s+—\\s+Setup`, "i"), text: "\u001b", afterMs: 500 },
    { when: nativePromptPattern, text: "__SIGTERM__", afterMs: 250 },
  ];
  const result = await runPtyCommand(binary, { cwd, env: environment, timeoutMs: 35_000, dialogue });
  const output = normalizeTerminalOutput(`${result.stdout}\n${result.stderr}`);
  const rendered = new RegExp(`${DISPLAY_NAME}\\s+—\\s+Setup`, "i").test(output) && /Connection/i.test(output) && /Administration \(optional\)/i.test(output);
  const cancelled = result.dialogueCompleted === dialogue.length;
  if (!rendered || !cancelled || (result.code !== 0 && result.code !== 143 && result.signal !== "SIGTERM")) throw new Error(`guided wizard did not render and cancel cleanly (dialogue ${result.dialogueCompleted}/${dialogue.length})`);
  const transcriptPath = process.env.OMP_SMOKE_TRANSCRIPT_PATH;
  if (transcriptPath) {
    const sanitized = output
      .replaceAll(runtimeKey, "[redacted]").replaceAll(adminKey, "[redacted]")
      .replace(/https?:\/\/127\.0\.0\.1:\d+/g, "http://127.0.0.1:[fixture-port]")
      .replace(/\/(?:home|tmp)\/[^\s]*/g, "[redacted-path]");
    await writeFile(transcriptPath, sanitized.slice(-20_000), "utf8");
  }
  return { rendered, cancelled };
}

/** Report only the fixed setup dialogue stage; never retain terminal text or input. */
export function nativeSetupProgress(completed: number, timedOut: boolean, scripted: boolean): JsonObject {
  const stages = scripted
    ? ["prompt-observed", "provider-selected", "native-switch-confirmed", "endpoint-submitted", "credential-submitted", "refresh-submitted", "activation-observed"]
    : ["login-submitted", "provider-selected", "native-switch-confirmed", "endpoint-submitted", "credential-submitted", "refresh-submitted", "activation-observed"];
  if (!Number.isSafeInteger(completed) || completed < 0 || completed > stages.length) throw new Error("invalid native setup progress");
  return { completed, total: stages.length, lastCompletedStage: completed === 0 ? "none" : stages[completed - 1]!, nextStage: stages[completed] ?? "complete", timedOut };
}

export type NativeSetupFrameObservation = {
  prompt: "switch" | "endpoint" | "credential"; textAvailable: boolean; docAvailable: boolean;
  label: boolean; liveField: boolean; answered: boolean; controls: boolean; cursor: boolean; binding: boolean;
  region: "main" | "dock" | "layer" | "none" | "ambiguous"; masked: boolean; accepted: boolean;
};

/** Return only fixed flags; both the rendered text and the live semantic field must agree. */
export function nativeSetupFrameObservation(value: unknown, document: unknown, completed: number, stage: string | undefined, switchBound = false): NativeSetupFrameObservation | undefined {
  const prompt = completed === 2 && stage === undefined ? "switch" : completed === 3 && stage === "endpoint-requested" ? "endpoint"
    : completed === 4 && stage === "credential-requested" ? "credential" : undefined;
  if (!prompt) return undefined;
  const record = (item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item));
  const frame = record(value) ? value : {};
  const textAvailable = frame.ok === true && Array.isArray(frame.lines) && frame.lines.length <= 100
    && frame.lines.every(line => typeof line === "string" && line.length <= 2048);
  const lines = textAvailable ? frame.lines as string[] : [];
  const labelPattern = prompt === "switch" ? /^\s*│?\s*Use a native OmniRoute profile connection/i : prompt === "endpoint" ? /^\s*│?\s*OmniRoute base URL(?:\s*\(|\s*[:│]|\s*$)/i
    : /^\s*│?\s*OmniRoute API key(?:\s*[:│]|\s*$)/i;
  let row = -1;
  for (let index = 0; index < lines.length; index++) if (labelPattern.test(lines[index]!)) row = index;
  const painted = lines.map(line => line.replace(/│/g, " ")).join(" ").replace(/\s+/g, " ");
  const label = row >= 0 && (prompt !== "switch" || painted.includes("Use a native OmniRoute profile connection instead of the environment connection?"));
  const footer = label ? lines.findIndex((line, index) => index >= row && index <= row + (prompt === "switch" ? 20 : 10) && /⎋ to cancel,\s*⏎ to submit/i.test(line)) : -1;
  const controls = footer >= 0;
  const cursor = record(frame.cursor) && frame.cursor.visible === true
    && Number.isSafeInteger(frame.cursor.x) && Number.isSafeInteger(frame.cursor.y);
  const masked = prompt === "credential" && controls && /(?:\*{3,}|•{3,})/.test(lines.slice(row, footer + 1).join("\n"));
  const doc = record(document) && document.ok === true && record(document.doc) ? document.doc : undefined;
  const regions = ["main", "dock", "layer"] as const;
  const docAvailable = Boolean(doc && regions.every(name => Array.isArray(doc[name])));
  let liveCount = 0, answered = false, count = 0;
  let region: NativeSetupFrameObservation["region"] = "none";
  const children = (node: Record<string, unknown>): unknown[] => Array.isArray(node.c) ? node.c : [];
  const role = (node: Record<string, unknown>): unknown => record(node.p) ? node.p.role : undefined;
  const descendants = (root: unknown, predicate: (node: Record<string, unknown>) => boolean): boolean => {
    if (!record(root) || ++count > 4096 || (record(root.p) && root.p.hidden === true)) return false;
    return predicate(root) || children(root).some(child => descendants(child, predicate));
  };
  const matchesLabel = (node: Record<string, unknown>): boolean => {
    if (role(node) !== "omp.login.label" || !record(node.p)) return false;
    const text = node.p.text;
    if (typeof text !== "string") return false;
    if (prompt === "switch") return text.replace(/\s+/g, " ").trim() === "Use a native OmniRoute profile connection instead of the environment connection? This OMP profile will use the endpoint and runtime key you enter. Environment variables remain unchanged; a missing native credential will fail closed.";
    return (prompt === "endpoint" ? /^OmniRoute base URL(?:\s*\(|\s*$)/i : /^OmniRoute API key\s*$/i).test(text);
  };
  const visit = (root: unknown, location: "main" | "dock" | "layer", inLogin: boolean): void => {
    if (!record(root) || ++count > 4096 || (record(root.p) && root.p.hidden === true)) return;
    const withinLogin = inLogin || role(root) === "omp.overlay.login";
    if (withinLogin && role(root) === "omp.login.answer" && descendants(root, node => {
      if (!record(node.p)) return false;
      return typeof node.p.text === "string" && (prompt === "switch" ? /^Use a native OmniRoute profile connection instead of the environment connection\?/i : prompt === "endpoint" ? /^OmniRoute base URL/i : /^OmniRoute API key/i).test(node.p.text);
    })) answered = true;
    if (withinLogin && role(root) === "omp.login.prompt" && descendants(root, matchesLabel)
      && descendants(root, node => role(node) === "omp.form.field" && descendants(node, child => child.k === "input" && (prompt !== "switch" || (record(child.p) && child.p.placeholder === "yes/no" && child.p.text === ""))))) {
      liveCount++;
      region = liveCount === 1 ? location : "ambiguous";
    }
    for (const child of children(root)) visit(child, location, withinLogin);
  };
  if (docAvailable) for (const name of regions) for (const node of doc![name] as unknown[]) visit(node, name, false);
  const liveField = liveCount === 1 && count <= 4096;
  const binding = prompt !== "switch" || switchBound;
  return { prompt, textAvailable, docAvailable, label, liveField, answered, controls, cursor: Boolean(cursor), region, masked, binding, accepted: label && controls && liveField && binding };
}

/** Re-read the presented confirmation at dispatch, even if raw PTY text scheduled it. */
export async function guardNativeSwitchDispatch(
  read: (kind: "text" | "doc") => Promise<unknown>,
  state: () => { completed: number; stage: string | undefined },
  switchBound: boolean,
  observe: (observation: NativeSetupFrameObservation) => void = () => undefined,
): Promise<void> {
  const frame = await read("text"), document = await read("doc"), current = state();
  const observation = nativeSetupFrameObservation(frame, document, current.completed, current.stage, switchBound);
  if (observation) observe(observation);
  if (!observation?.accepted) throw new Error("native switch prompt changed before confirmation");
}

export type NativeAdminFrameObservation = {
  prompt: "enable" | "apply"; textAvailable: boolean; docAvailable: boolean;
  visibleQuestion: boolean; visibleYes: boolean; visibleNo: boolean; picker: boolean;
  selectedYes: boolean; paintedYes: boolean; binding: boolean; accepted: boolean;
};

export type NativeAdminExpected = { endpoint: string; plan?: { digest: string; operation: string; method: string; path: string; resolvedPath: string; change: unknown }; candidate?: { operation: string; method: string; path: string; resolvedPath: string; change: unknown } };

/** Only accept plan IDs actually painted in this host's bounded frame history. */
export function nativeAdminPlanIdObservation(history: unknown, previous?: string): { id?: string; flags: JsonObject } {
  const record = history && typeof history === "object" && !Array.isArray(history) ? history as Record<string, unknown> : {};
  const available = record.ok === true && Array.isArray(record.lines) && record.lines.length <= 2500 && record.lines.every(line => typeof line === "string" && line.length <= 2048);
  const text = available ? (record.lines as string[]).join("\n") : "";
  const ids = [...new Set([...text.matchAll(/\bplan (p-[a-f0-9]{32}) created\b/gi)].map(match => match[1]!).filter(id => id !== previous))];
  return { ...(ids.length === 1 ? { id: ids[0] } : {}), flags: { frameAvailable: available, planLabel: ids.length > 0, uniquePlan: ids.length === 1 } };
}

/** Read the actual warning preview only while its matching input is visibly live. */
export function nativeAdminPreviewObservation(frame: unknown, history: unknown, document: unknown, planId: string | undefined, expected: NativeAdminExpected): { plan?: NonNullable<NativeAdminExpected["plan"]>; flags: JsonObject } {
  const record = (x: unknown): x is Record<string, unknown> => Boolean(x && typeof x === "object" && !Array.isArray(x));
  const lines = (x: unknown, limit: number): string[] => record(x) && x.ok === true && Array.isArray(x.lines) && x.lines.length <= limit && x.lines.every(line => typeof line === "string" && line.length <= 2048) ? x.lines as string[] : [];
  const current = lines(frame, 100).join("\n");
  const prior = lines(history, 2500).join("\n");
  const title = `Type APPLY to confirm plan ${planId ?? "__missing__"}`;
  const visiblePrompt = Boolean(planId && current.includes(title));
  const visiblePreview = prior.includes("Exact administration target and redacted change:");
  const doc = record(document) && document.ok === true && record(document.doc) ? document.doc : undefined;
  const roots = ["main", "dock", "layer"] as const;
  const docAvailable = Boolean(doc && roots.every(name => Array.isArray(doc[name])));
  const children = (n: Record<string, unknown>): unknown[] => Array.isArray(n.c) ? n.c : [];
  const nodeText = (n: Record<string, unknown>): string => {
    const p = record(n.p) ? n.p : {};
    return typeof p.text === "string" ? p.text : Array.isArray(p.spans) ? p.spans.map(span => record(span) && typeof span.t === "string" ? span.t : "").join("") : "";
  };
  let count = 0, inputCount = 0, matching = 0, paintedPreview = false;
  let plan: NonNullable<NativeAdminExpected["plan"]> | undefined;
  const find = (node: unknown, predicate: (n: Record<string, unknown>) => boolean): boolean => record(node) && !(record(node.p) && node.p.hidden === true) && (predicate(node) || children(node).some(child => find(child, predicate)));
  const visit = (node: unknown): void => {
    if (!record(node) || ++count > 4096 || (record(node.p) && node.p.hidden === true)) return;
    const p = record(node.p) ? node.p : {};
    if (p.role === "omp.overlay.hook-input" && find(node, n => record(n.p) && n.p.role === "omp.hook-input.title" && nodeText(n) === title) && find(node, n => n.k === "input")) inputCount++;
    if (p.role === "omp.notice.warning") {
      const texts: string[] = [];
      const collect = (n: unknown): void => { if (!record(n)) return; const text = nodeText(n); if (text) texts.push(text); for (const child of children(n)) collect(child); };
      collect(node);
      const message = texts.join("");
      const prefix = "Exact administration target and redacted change:";
      const suffix = "This preview will be re-read for drift before dispatch.";
      if (message.startsWith(prefix) && message.endsWith(suffix)) {
        try {
          const preview = JSON.parse(message.slice(prefix.length, -suffix.length).trim());
          const candidate = expected.candidate;
          if (candidate && record(preview) && record(preview.target) && preview.target.endpoint === expected.endpoint && preview.operation === candidate.operation && preview.method === candidate.method && preview.path === candidate.path && preview.resolvedPath === candidate.resolvedPath && isDeepStrictEqual(preview.change, candidate.change) && typeof preview.planDigest === "string" && /^[a-f0-9]{64}$/.test(preview.planDigest)) { matching++; paintedPreview = prior.replace(/[\s│]/g, "").includes(JSON.stringify(preview).replace(/[\s│]/g, "")); plan = { ...candidate, digest: preview.planDigest }; }
        } catch { /* incomplete or malformed preview is not proof */ }
      }
    }
    for (const child of children(node)) visit(child);
  };
  if (docAvailable) for (const name of roots) for (const node of doc![name] as unknown[]) visit(node);
  const accepted = visiblePrompt && visiblePreview && paintedPreview && inputCount === 1 && matching === 1 && count <= 4096;
  return { ...(accepted && plan ? { plan } : {}), flags: { visiblePrompt, visiblePreview, paintedPreview, docAvailable, liveInput: inputCount === 1, matchedPreview: matching === 1, accepted } };
}

/** A callback alone cannot authorize input: a displayed selector and its live selected item must agree. */
export function nativeAdminFrameObservation(value: unknown, document: unknown, completed: number, expected: NativeAdminExpected): NativeAdminFrameObservation | undefined {
  const prompt = completed === 1 ? "enable" : completed === 8 || completed === 15 ? "apply" : undefined;
  if (!prompt) return undefined;
  const record = (item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item));
  const frame = record(value) ? value : {};
  const textAvailable = frame.ok === true && Array.isArray(frame.lines) && frame.lines.length <= 100 && frame.lines.every(line => typeof line === "string" && line.length <= 2048);
  const lines = textAvailable ? frame.lines as string[] : [];
  const question = prompt === "enable" ? "Enable OmniRoute administration" : "Confirm this exact target, side effect, and irreversible consequence?";
  let index = -1;
  for (let i = 0; i < lines.length; i++) if (lines[i]!.includes(question)) index = i;
  const visible = index < 0 ? "" : lines.slice(index, index + 15).join("\n");
  const visibleQuestion = index >= 0;
  const visibleYes = /(?:^|\n)\s*(?:│\s*)?(?:❯\s*)?Yes(?=│|\s|$)/i.test(visible);
  const visibleNo = /(?:^|\n)\s*(?:│\s*)?(?:❯\s*)?No(?=│|\s|$)/i.test(visible);
  const paintedYes = /(?:^|\n)\s*(?:│\s*)?❯\s*Yes(?=│|\s|$)/.test(visible) && !/(?:^|\n)\s*(?:│\s*)?❯\s*No(?=│|\s|$)/.test(visible);
  const doc = record(document) && document.ok === true && record(document.doc) ? document.doc : undefined;
  const roots = ["main", "dock", "layer"] as const;
  const docAvailable = Boolean(doc && roots.every(name => Array.isArray(doc[name])));
  let total = 0, matching = 0, selectedYes = false, binding = false;
  const visit = (node: unknown): void => {
    if (!record(node) || ++total > 4096 || (record(node.p) && node.p.hidden === true)) return;
    const props = record(node.p) ? node.p : {};
    const expectedTitle = prompt === "enable" ? "Enable OmniRoute administration" : "Apply administration plan";
    const expectedDetail = prompt === "enable" ? "Persist non-secret adminEnabled for this profile?" : "Confirm this exact target, side effect, and irreversible consequence?";
    const expectedOperation = completed === 8 ? '"operation": "POST /api/model-combo-mappings"' : '"operation": "DELETE /api/model-combo-mappings/{id}"';
    if (node.k === "picker" && props.title === expectedTitle && typeof props.subtitle === "string" && props.subtitle.includes(expectedDetail) && (prompt === "enable" || props.subtitle.includes(expectedOperation)) && Array.isArray(props.items)
      && props.items.length === 2 && props.items.every(record)
      && props.items[0]!.id === "0" && props.items[0]!.label === "Yes" && props.items[0]!.disabled !== true
      && props.items[1]!.id === "1" && props.items[1]!.label === "No" && props.items[1]!.disabled !== true) {
      matching++;
      selectedYes = props.selected === "0";
      if (prompt === "enable") binding = props.subtitle === `Exact endpoint: ${expected.endpoint}\nPersist non-secret adminEnabled for this profile?`;
      else {
        try {
          const preview = JSON.parse(props.subtitle.slice(0, props.subtitle.lastIndexOf("\n\nConfirm this exact target")));
          const plan = expected.plan;
          binding = Boolean(plan && record(preview) && record(preview.target) && preview.target.endpoint === expected.endpoint
            && preview.planDigest === plan.digest && preview.operation === plan.operation && preview.method === plan.method
            && preview.path === plan.path && preview.resolvedPath === plan.resolvedPath && isDeepStrictEqual(preview.change, plan.change));
        } catch { binding = false; }
      }
    }
    if (Array.isArray(node.c)) for (const child of node.c) visit(child);
  };
  if (docAvailable) for (const name of roots) for (const node of doc![name] as unknown[]) visit(node);
  const picker = matching === 1 && total <= 4096;
  return { prompt, textAvailable, docAvailable, visibleQuestion, visibleYes, visibleNo, picker, selectedYes: picker && selectedYes, paintedYes, binding: picker && binding,
    accepted: visibleQuestion && visibleYes && visibleNo && paintedYes && picker && selectedYes && binding };
}

async function readNativeSetupFrame(endpoint: string, signal: AbortSignal, operation: "text" | "doc" | "frame"): Promise<unknown> {
  if (signal.aborted) return undefined;
  return await new Promise(resolveFrame => {
    const socket = createConnection(endpoint);
    let buffer = "";
    let done = false;
    const finish = (value?: unknown) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      socket.destroy();
      resolveFrame(value);
    };
    const abort = () => finish();
    const timer = setTimeout(() => finish(), 750);
    signal.addEventListener("abort", abort, { once: true });
    socket.on("error", () => finish());
    socket.on("close", () => finish());
    socket.on("connect", () => socket.write(`${JSON.stringify({ op: operation })}\n`));
    socket.on("data", chunk => {
      buffer += chunk.toString();
      if (Buffer.byteLength(buffer) > (operation === "frame" ? 262_144 : 65_536)) return finish();
      const end = buffer.indexOf("\n");
      if (end < 0) return;
      try { finish(JSON.parse(buffer.slice(0, end))); } catch { finish(); }
    });
  });
}

export function nativeSetupLoginStep(scripted: boolean): DialogueStep {
  return { when: nativePromptPattern, text: scripted ? "__OBSERVE_ONLY__" : "/login\n", afterMs: scripted ? 0 : 4_000, captureDuringDispatch: !scripted };
}

/** A switch may be confirmed only for the two distinct owned fixture bindings. */
export function nativeSwitchFixtureBinding(environment: NodeJS.ProcessEnv, targetUrl: string, previousUrl: string): boolean {
  return environment.OMP_OMNIROUTE_BASE_URL === previousUrl && environment.OMP_OMNIROUTE_API_KEY === oldEnvKey
    && targetUrl !== previousUrl && targetUrl.length > 0 && previousUrl.length > 0;
}

async function nativePromptSetup(
  binary: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  fixtureUrl: string,
  environmentFixture: FixtureServer,
  research?: { instrumented: boolean; observations: JsonObject; checkpoint?: () => Promise<void> },
  windowsDiagnostic?: (event: JsonObject) => void,
  observeProgress?: (progress: JsonObject) => void,
): Promise<{ masked: boolean; postSwitchEnvironmentRequestIndex: number }> {
  const scriptedInput = process.env.OMP_SMOKE_NATIVE_INPUTS;
  const scripted = Boolean(scriptedInput);
  const environmentRequestStart = environmentFixture.requests.length;
  let stagingFailed = false;
  let postSwitchEnvironmentRequestIndex: number | undefined;
  const dialogue: DialogueStep[] = [
    nativeSetupLoginStep(scripted),
    { when: nativeLoginSelectorReadyPattern, text: scripted ? "__OBSERVE_ONLY__" : "omniroute\n", afterMs: scripted ? 0 : 250, captureDuringDispatch: !scripted },
    { when: nativeEnvironmentSwitchConfirmationPattern, text: scripted ? "__OBSERVE_ONLY__" : "yes\n", afterMs: scripted ? 0 : 250, captureDuringDispatch: !scripted },
    { when: /OmniRoute base URL/i, text: scripted ? "__OBSERVE_ONLY__" : `${fixtureUrl}\n`, afterMs: scripted ? 0 : 250, captureDuringDispatch: !scripted },
    { when: /OmniRoute API key/i, text: scripted ? "__OBSERVE_ONLY__" : `${runtimeKey}\n`, afterMs: scripted ? 0 : 250, captureDuringDispatch: !scripted },
    {
      when: /Successfully logged in to omniroute/i,
      text: () => {
        postSwitchEnvironmentRequestIndex = environmentFixture.requests.length;
        return "/omniroute refresh\n";
      },
      afterMs: 0,
      captureDuringDispatch: true,
    },
    { when: nativeSetupActivatedPattern, text: "__SIGTERM__", afterMs: 0 },
  ];
  const endpoint = (process.platform === "win32" && !scripted) || research?.instrumented ? (process.platform === "win32" ? `\\\\.\\pipe\\cruxomni-smoke-${randomUUID()}` : join(tmpdir(), `cruxomni-${randomUUID()}.sock`)) : undefined;
  const traceClient = endpoint && research?.instrumented ? new ResearchTraceClient(endpoint) : undefined;
  const frameEvidence = { switch: false, endpoint: false, credential: false, masked: false };
  const switchBound = nativeSwitchFixtureBinding(environment, fixtureUrl, environmentFixture.url);
  if (process.platform === "win32" && !scripted && !switchBound) throw new Error("native switch fixture binding mismatch");
  const frameFlags: Partial<Record<"switch" | "endpoint" | "credential", NativeSetupFrameObservation>> = {};
  const traceSamples: JsonObject[] = [];
  const sampleTrace = async (phase: string): Promise<void> => {
    if (!traceClient || !research) return;
    const trace = await traceClient.read();
    traceSamples.push({ phase, ...trace });
    research.observations.traceSamples = traceSamples;
  };
  let result: CommandResult;
  try {
    result = await runPtyCommand(binary, {
      cwd,
      env: { ...environment, ...(endpoint ? { OMP_TUI_DEBUG: endpoint, ...(research?.instrumented ? { OMP_RESEARCH_INPUT_TRACE: "1" } : {}) } : {}), ...(process.platform === "win32" ? { OMP_SMOKE_LOGIN_DIAGNOSTICS: "1" } : {}) },
      // Original 15 helpers, activation's 11, and a possible separate manual
      // refresh's two; each Windows ACL helper is bounded to 30 seconds.
      timeoutMs: 75_000 + (process.platform === "win32" ? 28 * 30_000 : 0),
      dialogue,
      ...(process.platform === "win32" && !scripted && endpoint ? { windowsSetupFrame: { endpoint, switchBound, observe: (observation: NativeSetupFrameObservation) => {
        frameFlags[observation.prompt] = observation;
        if (observation.accepted) frameEvidence[observation.prompt] = true;
        frameEvidence.masked ||= observation.accepted && observation.masked;
        if (observeProgress) observeProgress({ ...nativeSetupProgress(observation.prompt === "switch" ? 2 : observation.prompt === "endpoint" ? 3 : 4, false, scripted), frameFlags: { ...frameFlags } });
      } } } : {}),
      ...(observeProgress ? { onDialogueProgress: (completed: number, timedOut: boolean) => observeProgress({ ...nativeSetupProgress(completed, timedOut, scripted), frameFlags: { ...frameFlags } }) } : {}),
      ...(process.platform === "win32" ? { windowsDiagnostic: (event: JsonObject) => {
        if (event.kind === "staging" && event.outcome === "error") {
          stagingFailed = true;
          if (research) research.observations.stagingFailure = event;
        }
        windowsDiagnostic?.(event);
      } } : {}),
      ...(scriptedInput ? { inputSteps: [{ afterMs: 1_000, text: scriptedInput }] } : {}),
      ...(research ? { beforeStagingTermination: async () => {
        try {
          if (traceClient) await sampleTrace("staging-failure-before-termination");
        } finally {
          await research.checkpoint?.();
        }
      } } : {}),
      ...(traceClient ? { beforeTimeoutTermination: (elapsedMs: number) => { research!.observations.timeoutElapsedMs = elapsedMs; return sampleTrace("timeout-before-termination"); }, beforeResearchStop: () => sampleTrace("success-before-stop") } : {}),
    });
  } finally {
    if (endpoint && process.platform !== "win32") await rm(endpoint, { force: true }).catch(() => undefined);
  }
  if (research) Object.assign(research.observations, { dialogueCompleted: result.dialogueCompleted, timedOut: result.stderr === "command timeout", exitCode: result.code, signal: result.signal });
  if (observeProgress) {
    const screen = normalizeTerminalOutput(result.stdout);
    observeProgress({
      ...nativeSetupProgress(result.dialogueCompleted, result.stderr === "command timeout", scripted),
      promptRendered: nativePromptPattern.test(screen),
      selectorHeadingRendered: /Select provider to login/i.test(screen),
      searchHintRendered: /Type to search/i.test(screen),
      switchConfirmationRendered: nativeEnvironmentSwitchConfirmationPattern.test(screen),
      endpointPromptRendered: /OmniRoute base URL/i.test(screen) || frameEvidence.endpoint,
      frameFlags: { ...frameFlags },
    });
  }
  if (stagingFailed) throw new Error("native provider setup failed while staging configuration");
  const output = normalizeTerminalOutput(`${result.stdout}\n${result.stderr}`);
  if ([runtimeKey, oldEnvKey].some(secret => result.stdout.includes(secret) || result.stderr.includes(secret))) throw new Error("native provider setup leaked fixture credentials");
  const controlledStop = result.signal === "SIGTERM" || (result.code === 143 && result.dialogueCompleted === dialogue.length);
  if (result.code !== 0 && !controlledStop) throw new Error(`native provider setup failed with exit ${result.code ?? "unknown"} (dialogue ${result.dialogueCompleted}/${dialogue.length}); frame flags ${JSON.stringify(frameFlags)}`);
  if (result.dialogueCompleted !== dialogue.length || postSwitchEnvironmentRequestIndex === undefined) {
    throw new Error(`native provider setup did not complete its prompt sequence (dialogue ${result.dialogueCompleted}/${dialogue.length}); frame flags ${JSON.stringify(frameFlags)}`);
  }
  if (!nativeLoginSelectorShowsProvider(output, frameEvidence.switch)) throw new Error(`native provider selector did not show ${PROVIDER_LIST_NAME}`);
  const oldConnectionRequests = environmentFixture.requests.slice(environmentRequestStart, postSwitchEnvironmentRequestIndex);
  if (oldConnectionRequests.length === 0 || oldConnectionRequests.some(request => request.authorization !== `Bearer ${oldEnvKey}`)) {
    throw new Error("native /login did not use the configured environment URL with its old fixture key before switching");
  }
  if (!/omniroute/i.test(output) || (!/base url|api key/i.test(output) && !frameEvidence.endpoint && !frameEvidence.credential)) throw new Error("native setup output did not identify the OmniRoute selector/prompts");
  const masked = /\*{3,}|•{3,}|secret|masked|hidden/i.test(output) || frameEvidence.masked;
  if (!masked) throw new Error("native API-key prompt did not expose a masked/secret indicator");
  return { masked, postSwitchEnvironmentRequestIndex };
}

async function nativeAdminWalkthrough(binary: string, cwd: string, environment: NodeJS.ProcessEnv): Promise<void> {
  const prompt = nativePromptPattern;
  const dialogue = [
    nativeAdminInitialStep,
    { when: nativeAdminEnableConfirmationPattern, text: "\n", afterMs: 250 },
    { when: prompt, text: "/omniroute-admin model-combo-mappings\n", afterMs: 500 },
    { when: /Administration category[\s\S]{0,1000}api\/model-combo-mappings/i, text: "\n", afterMs: 250 },
    { when: availableOperationMenuPattern("api/model-combo-mappings", "GET /api/model-combo-mappings"), text: "__ESC__", afterMs: 500 },
    { when: prompt, text: "__SIGTERM__", afterMs: 250 },
  ];
  const result = await runPtyCommand(binary, { cwd, env: environment, argv: ["/omniroute-admin status"], timeoutMs: 45_000, dialogue });
  const output = normalizeTerminalOutput(`${result.stdout}\n${result.stderr}`);
  const requiredOperations = [
    "GET /api/model-combo-mappings",
    "POST /api/model-combo-mappings",
    "DELETE /api/model-combo-mappings/{id}",
  ];
  if (result.dialogueCompleted !== dialogue.length || (result.signal !== "SIGTERM" && result.code !== 143)) {
    throw new Error(`native administration walkthrough did not select the category, cancel its operation menu, and stop cleanly (dialogue ${result.dialogueCompleted}/${dialogue.length}, exit ${result.code ?? "unknown"})`);
  }
  for (const operationId of requiredOperations) {
    if (!hasNativeAvailableOperationDescription(output, operationId)) {
      throw new Error(`native administration browse did not show the source-qualified operation as available: ${operationId}`);
    }
  }
  if (/operation failed|read result for|plan [a-z0-9-]+ created|administration plan applied/i.test(output)) {
    throw new Error("native administration walkthrough progressed beyond the operation browser");
  }
}

type NativeAdministrationEvidence = {
  family: "model-combo-mappings";
  route: typeof adminMappingPath;
  readOperationId: "GET /api/model-combo-mappings";
  mutationOperationId: "POST /api/model-combo-mappings";
  cleanupOperationId: "DELETE /api/model-combo-mappings/{id}";
  readRequests: number;
  mutationRequests: 1;
  cleanupRequests: 1;
  confirmedMutationAttempts: 2;
  unknownOutcomes: 2;
  durability: "unverified";
  fixtureAuthorization: true;
  exactMutationBodies: true;
  injectedAcknowledgementLoss: true;
  incompleteAcknowledgementBody: true;
  baselineAbsent: true;
  runtimeReadBack: true;
  cleanupRead: true;
  noUnexpectedAdminRequests: true;
};

async function nativeAdministrationIo(
  binary: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  fixture: FixtureServer,
  windowsDiagnostic?: (event: JsonObject) => void,
  selectorDiagnostic?: (snapshot: JsonObject) => void,
): Promise<NativeAdministrationEvidence> {
  const start = fixture.requests.length;
  const readId = "GET /api/model-combo-mappings";
  const postId = "POST /api/model-combo-mappings";
  const deleteId = "DELETE /api/model-combo-mappings/{id}";
  let createdId: string | undefined;
  const planIds: string[] = [];
  let reviewedPlan: NativeAdminExpected["plan"];
  const endpoint = process.platform === "win32" ? `\\\\.\\pipe\\cruxomni-admin-${randomUUID()}` : undefined;
  const marker = `admin-confirmed-${randomUUID()}`;
  const input = (body: JsonObject): string => `${JSON.stringify(body)}\n`;
  const planCommand = (match: RegExpExecArray): string => {
    const id = match[1];
    if (!id || !/^p-[a-f0-9]{32}$/.test(id)) throw new Error("native administration plan ID was not captured");
    if (planIds.length >= 2 || planIds.includes(id)) throw new Error("native administration did not create two distinct plans");
    reviewedPlan = undefined;
    planIds.push(id);
    return `/omniroute-admin apply ${id}\n`;
  };
  const dialogue: DialogueStep[] = [
    nativeAdminInitialStep,
    { when: endpoint ? new RegExp(escapeRegExp(marker)) : nativeAdminEnableConfirmationPattern, text: "\n", afterMs: 250 },
    { when: /administration enabled for exact endpoint/i, text: `/omniroute-admin ${readId}\n`, afterMs: 500 },
    { when: /Validated JSON input for GET \/api\/model-combo-mappings/i, text: "{}\n", afterMs: 250 },
    { when: nativeAdminEmptyMappingReadPattern, text: `/omniroute-admin ${postId}\n`, afterMs: 500 },
    { when: /Validated JSON input for POST \/api\/model-combo-mappings/i, text: input({ body: adminMappingBody }), afterMs: 250 },
    { when: /plan (p-[a-f0-9]{32}) created/i, text: planCommand, afterMs: 500 },
    { when: () => endpoint ? new RegExp(escapeRegExp(marker)) : new RegExp(`Type APPLY to confirm plan ${escapeRegExp(planIds.at(-1) ?? "__missing__")}\\b`, "i"), text: "APPLY\n", afterMs: 250 },
    { when: endpoint ? new RegExp(escapeRegExp(marker)) : nativeAdminApplyConfirmationPattern, text: "\n", afterMs: 250, captureDuringDispatch: true },
    nativeAdminApplyOutcomeStep(() => planIds[0], readId),
    { when: /Validated JSON input for GET \/api\/model-combo-mappings/i, text: "{}\n", afterMs: 250 },
    { when: nativeAdminMappingReadPattern, text: match => { createdId = match[1]; if (!createdId) throw new Error("native mapping ID was not captured"); return `/omniroute-admin ${deleteId}\n`; }, afterMs: 500 },
    { when: /Validated JSON input for DELETE \/api\/model-combo-mappings\/\{id\}/i, text: () => { if (!createdId) throw new Error("native mapping ID was not captured"); return input({ path: { id: createdId } }); }, afterMs: 250 },
    { when: () => nativeAdminNewPlanPattern(planIds[0] ?? "__missing__"), text: planCommand, afterMs: 500 },
    { when: () => endpoint ? new RegExp(escapeRegExp(marker)) : new RegExp(`Type APPLY to confirm plan ${escapeRegExp(planIds.at(-1) ?? "__missing__")}\\b`, "i"), text: "APPLY\n", afterMs: 250 },
    { when: endpoint ? new RegExp(escapeRegExp(marker)) : nativeAdminApplyConfirmationPattern, text: "\n", afterMs: 250, captureDuringDispatch: true },
    nativeAdminApplyOutcomeStep(() => planIds[1], readId),
    { when: /Validated JSON input for GET \/api\/model-combo-mappings/i, text: "{}\n", afterMs: 250 },
    { when: nativeAdminEmptyMappingReadPattern, text: "__SIGTERM__", afterMs: 500 },
  ];
  fixture.setMappingAcknowledgementLoss(true);
  const frameFlags: Partial<Record<"enable" | "apply" | "plan" | "preview", JsonObject>> = {};
  let result: CommandResult;
  try {
    result = await runPtyCommand(binary, { cwd, env: { ...environment, OMP_OMNIROUTE_ADMIN_API_KEY: adminKey, ...(endpoint ? { OMP_TUI_DEBUG: endpoint, OMP_SMOKE_LOGIN_DIAGNOSTICS: "1" } : {}), ...(windowsDiagnostic ? { OMP_SMOKE_LOGIN_DIAGNOSTICS: "1" } : {}) }, argv: ["/omniroute-admin status"], timeoutMs: nativeAdminIoTimeoutMs(process.platform), dialogue, ...(windowsDiagnostic || endpoint ? { windowsDiagnostic: (event: JsonObject) => windowsDiagnostic?.(event) } : {}), ...(endpoint ? { windowsAdminFrame: { endpoint, marker, planId: () => planIds.at(-1), acceptPreview: plan => { reviewedPlan = plan; }, expected: () => {
      const post = planIds.length === 1;
      const candidate = { operation: post ? postId : deleteId, method: post ? "POST" : "DELETE", path: post ? adminMappingPath : `${adminMappingPath}/{id}`, resolvedPath: post ? adminMappingPath : `${adminMappingPath}/${createdId}`, change: post ? { path: {}, query: {}, body: adminMappingBody } : { path: { id: createdId }, query: {} } };
      return { endpoint: fixture.url, candidate, ...(reviewedPlan ? { plan: reviewedPlan } : {}) };
    }, observe: (observation: JsonObject) => {
      frameFlags[observation.prompt as "enable" | "apply" | "plan" | "preview"] = observation;
      selectorDiagnostic?.({ phase: observation.prompt === "enable" ? "awaiting-enable-confirmation" : "awaiting-apply-confirmation", frameFlags: { ...frameFlags } });
    } } } : {}) });
  } finally {
    fixture.setMappingAcknowledgementLoss(false);
  }
  const output = normalizeTerminalOutput(`${result.stdout}\n${result.stderr}`);
  if ([runtimeKey, adminKey, metadataKey].some(secret => output.includes(secret))) throw new Error("native administration I/O leaked fixture credentials");
  if (result.dialogueCompleted !== dialogue.length || (result.signal !== "SIGTERM" && result.code !== 143)) {
    selectorDiagnostic?.({ ...nativeAdminFailureSnapshot(output, result.dialogueCompleted, planIds.at(-1), fixture.requests.slice(start)), frameFlags: { ...frameFlags } });
    throw new Error(`native administration I/O did not complete the baseline, two confirmed mutation attempts, runtime reads, and cleanup (dialogue ${result.dialogueCompleted}/${dialogue.length}, exit ${result.code ?? "unknown"})`);
  }
  if (/operation failed|administration apply failed|administration plan was not applied|unknown or non-invokable|administration plan applied:/i.test(output)) {
    throw new Error("native administration I/O reported a failed operation");
  }
  const requests = fixture.requests.slice(start);
  const adminRequests = requests.filter(request => request.path.startsWith("/api/") && request.path !== "/api/health");
  if (!createdId || createdId !== adminMappingRow.id) throw new Error("native administration did not capture the created mapping ID");
  const itemPath = `${adminMappingPath}/${createdId}`;
  if (adminRequests.some(request => request.path !== adminMappingPath && request.path !== itemPath)) throw new Error("native administration I/O sent an unexpected administration request");
  if (adminRequests.some(request => request.authorization !== `Bearer ${adminKey}` || request.failure
    || (request.method === "GET" ? request.status !== 200 || request.completedAt === undefined
      : request.status !== (request.method === "POST" ? 201 : 200) || request.completedAt === undefined || request.closedAt === undefined
        || request.acknowledgementLostAfterMutation !== true || request.incompleteAcknowledgementBody !== true))) throw new Error("native administration I/O request failed or did not lose its mutation acknowledgement");
  const reads = adminRequests.filter(request => request.method === "GET");
  const posts = adminRequests.filter(request => request.method === "POST");
  const deletes = adminRequests.filter(request => request.method === "DELETE");
  if (adminRequests.length !== reads.length + posts.length + deletes.length || reads.length < 7 || reads.length > 20
    || posts.length !== 1 || deletes.length !== 1) throw new Error("native administration I/O used unexpected methods or dispatch counts");
  if (reads.some(request => request.body !== undefined) || posts[0]!.path !== adminMappingPath
    || !isDeepStrictEqual(posts[0]!.body, adminMappingBody) || deletes[0]!.path !== itemPath || deletes[0]!.body !== undefined) {
    throw new Error("native administration I/O sent unexpected source-contract requests");
  }
  const empty = { mappings: [], total: 0 };
  const expectedRuntime = { mappings: [adminMappingRow], total: 1 };
  const postIndex = adminRequests.indexOf(posts[0]!);
  const deleteIndex = adminRequests.indexOf(deletes[0]!);
  const baselineIndex = adminRequests.findIndex((request, index) => index < postIndex && request.method === "GET" && request.path === adminMappingPath && isDeepStrictEqual(request.responseBody, empty));
  const runtimeIndex = adminRequests.findIndex((request, index) => index > postIndex && index < deleteIndex && request.method === "GET" && request.path === adminMappingPath && isDeepStrictEqual(request.responseBody, expectedRuntime));
  const itemIndex = adminRequests.findIndex((request, index) => index > postIndex && index < deleteIndex && request.method === "GET" && request.path === itemPath && isDeepStrictEqual(request.responseBody, { mapping: adminMappingRow }));
  const cleanupIndex = adminRequests.findIndex((request, index) => index > deleteIndex && request.method === "GET" && request.path === adminMappingPath && isDeepStrictEqual(request.responseBody, empty));
  const collectionPreflights = adminRequests.filter((request, index) => index < postIndex && request.method === "GET" && request.path === adminMappingPath && isDeepStrictEqual(request.responseBody, empty));
  const itemPreflights = adminRequests.filter((request, index) => index > postIndex && index < deleteIndex && request.method === "GET" && request.path === itemPath && isDeepStrictEqual(request.responseBody, { mapping: adminMappingRow }));
  if (postIndex < 0 || deleteIndex <= postIndex || baselineIndex < 0 || runtimeIndex < 0 || itemIndex < 0 || cleanupIndex < 0 || collectionPreflights.length < 3 || itemPreflights.length < 2
    || adminRequests.at(-1)?.path !== adminMappingPath || !isDeepStrictEqual(adminRequests.at(-1)?.responseBody, empty)) {
    throw new Error("native administration I/O did not observe the exact baseline, runtime mapping, item preflight, and cleaned-up runtime state");
  }
  if (!hasNativeUnknownOutcomes(output, planIds)) {
    throw new Error("native administration I/O did not show unknown outcomes for both distinct plans");
  }
  selectorDiagnostic?.({ phase: "completed", dialogueCompleted: result.dialogueCompleted, fixtureGetCount: reads.length, fixturePostCount: posts.length, fixtureDeleteCount: deletes.length, acknowledgementLossObserved: posts.every(request => request.incompleteAcknowledgementBody === true) && deletes.every(request => request.incompleteAcknowledgementBody === true), baselineVerified: true, runtimeReadBackVerified: true, cleanupReadVerified: true, exactRequestsVerified: true, unknownOutcomesVerified: true, frameFlags: { ...frameFlags } });
  return {
    family: "model-combo-mappings", route: adminMappingPath,
    readOperationId: readId, mutationOperationId: postId, cleanupOperationId: deleteId,
    readRequests: reads.length, mutationRequests: 1, cleanupRequests: 1, confirmedMutationAttempts: 2,
    unknownOutcomes: 2, durability: "unverified", injectedAcknowledgementLoss: true, incompleteAcknowledgementBody: true,
    fixtureAuthorization: true, exactMutationBodies: true, baselineAbsent: true,
    runtimeReadBack: true, cleanupRead: true, noUnexpectedAdminRequests: true,
  };
}

function requireNativeReply(result: CommandResult, label: string, expectedText: string): void {
  requireSuccess(result, label);
  let assistant: JsonObject | undefined;
  for (const line of result.stdout.split(/\r?\n/)) {
    let event: JsonObject;
    try { event = objectValue(JSON.parse(line), "native event"); } catch { continue; }
    if (event.type !== "message_end") continue;
    const message = objectValue(event.message, "completed native message");
    if (message.role === "assistant") assistant = message;
  }
  if (!assistant || assistant.stopReason !== "stop" || !Array.isArray(assistant.content)) {
    throw new Error(`${label} did not complete a successful assistant message`);
  }
  const text = assistant.content.map(part => objectValue(part, "assistant content"))
    .filter(part => part.type === "text").map(part => stringValue(part.text, "assistant text")).join("");
  if (text !== expectedText) throw new Error(`${label} did not assemble the streamed fixture response`);
  const usage = objectValue(assistant.usage, "assistant usage");
  if (usage.input !== 3 || usage.output !== 5) throw new Error(`${label} did not preserve the reported input/output token usage`);
}

async function nativeToolContinuation(
  binary: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  fixture: FixtureServer,
): Promise<ToolContinuationEvidence> {
  const path = join(cwd, "native-tool-result.txt");
  await writeFile(path, toolFileText, { mode: 0o600 });
  const requestStart = fixture.requests.length;
  fixture.setToolRead(path);
  try {
    const result = await runCommand(binary, [
      "--profile=omniroute-smoke", "--no-session", "--print", "--mode=json",
      "--model", `${providerId}/${chatModelId}`,
      "Complete this isolated native tool and continuation check.",
    ], { cwd, env: environment, timeoutMs: 20_000 });
    const failedRequest = fixture.requests.slice(requestStart).find(request => request.failure);
    if (failedRequest) throw new Error(`native tool fixture rejected the request: ${failedRequest.failure}`);
    requireNativeReply(result, "native tool continuation", toolReplyText);
    const posts = fixture.requests.slice(requestStart).filter(request => request.method === "POST");
    if (posts.length !== 2 || posts.some(request => request.path !== "/v1/chat/completions"
      || request.body?.model !== chatModelId || request.body.stream !== true)) {
      throw new Error("native tool continuation did not use exactly one guarded POST for each of its two turns");
    }
    if (!posts[1]!.body || !hasNativeReadResult(posts[1]!.body)) {
      throw new Error("native tool continuation did not carry the actual native file read result");
    }
    return { modelId: chatModelId, api: "openai-completions", postCount: 2, tool: "read", fileResultObserved: true, streamedContinuation: true };
  } finally {
    fixture.setToolRead(undefined);
  }
}

// A persisted profile is read once during registration and twice in each of
// startup and session binding synchronization. Each read runs one Windows ACL
// helper for both directory and file, bounded by its existing 30-second limit.
export function nativeInferenceTimeoutMs(platform: NodeJS.Platform, persistedProfile: boolean): number {
  return 20_000 + (platform === "win32" && persistedProfile ? 5 * 30_000 : 0);
}

async function nativeProviderInference(
  binary: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  label: string,
  fixture: FixtureServer,
  protocol: InferenceProtocol,
  modelId: string,
  expectedText: string,
  stallMetadata = false,
  persistedProfile = false,
  windowsDiagnostic?: (event: JsonObject) => void,
): Promise<InferenceEvidence> {
  const requestStart = fixture.requests.length;
  if (stallMetadata) fixture.stallMetadata();
  try {
    const result = await runCommand(binary, [
      "--profile=omniroute-smoke",
      "--no-session",
      "--print",
      "--mode=json",
      "--model",
      `${providerId}/${modelId}`,
      "Return a short reply for this isolated protocol check.",
    ], { cwd, env: environment, timeoutMs: nativeInferenceTimeoutMs(process.platform, persistedProfile), ...(windowsDiagnostic ? { windowsDiagnostic } : {}) });
    requireNativeReply(result, label, expectedText);

    const requests = fixture.requests.slice(requestStart);
    const inferencePath = protocol === "responses" ? "/v1/responses" : "/v1/chat/completions";
    const api = protocol === "responses" ? "openai-responses" : "openai-completions";
    const posts = requests.filter(request => request.method === "POST");
    if (posts.length !== 1 || posts[0]!.path !== inferencePath) throw new Error(`${label} did not make exactly one ${inferencePath} POST`);
    const post = posts[0]!;
    const postBody = post.body;
    if (!postBody || postBody.model !== modelId || postBody.stream !== true) throw new Error(`${label} did not send the exact model ID as a streaming request`);
    const discovery = requests.find(request => request.method === "GET" && request.path === "/v1/models");
    if (!discovery || discovery.status !== 200 || discovery.startedAt > post.startedAt) {
      throw new Error(`${label} did not discover live models before its first inference POST`);
    }

    if (stallMetadata) {
      const metadata = requests.find(request => request.path === "/api/models/catalog" && request.authorization === `Bearer ${metadataKey}`);
      if (!metadata?.stalled || metadata.completedAt !== undefined || metadata.startedAt > post.startedAt) {
        throw new Error(`${label} did not keep optional metadata pending alongside inference`);
      }
      if (post.firstTokenAt === undefined || post.firstTokenAt < metadata.startedAt || post.firstTokenAt - metadata.startedAt >= 5_000) {
        throw new Error(`${label} waited for the five-second optional-metadata deadline before its first streamed token`);
      }
    }
    return {
      modelId,
      api,
      path: inferencePath,
      postCount: 1,
      streamedText: true,
      usageObserved: true,
      ...(stallMetadata ? { metadataStalledThroughFirstToken: true as const } : {}),
    };
  } finally {
    if (stallMetadata) fixture.releaseMetadata();
  }
}

async function seedLegacyNativeCache(binary: string, cwd: string, environment: NodeJS.ProcessEnv, fixture: FixtureServer): Promise<void> {
  const seederRoot = join(cwd, "legacy-dynamic-cache-seeder");
  const cacheProbePath = join(seederRoot, "dynamic-model-fetches");
  const seederEnvironment = {
    ...environment,
    OMP_OMNIROUTE_BASE_URL: fixture.url,
    OMP_OMNIROUTE_API_KEY: runtimeKey,
    OMP_LEGACY_CACHE_PROBE: cacheProbePath,
  };
  await mkdir(seederRoot, { recursive: true });
  await writeFile(join(seederRoot, "package.json"), `${JSON.stringify({
    name: legacyCacheSeederName,
    version: "0.0.0",
    type: "module",
    omp: { name: "Legacy Dynamic Cache Seeder", extensions: ["./index.js"] },
  }, null, 2)}\n`, "utf8");
  // Seed an adversarial native-API row that survives cross-process cache restoration.
  // authHeader would add an unrestorable header resolver and force another discovery.
  await writeFile(join(seederRoot, "index.js"), `import { appendFile } from "node:fs/promises";
export default function (pi) {
  pi.registerProvider("${providerId}", {
    baseUrl: process.env.OMP_OMNIROUTE_BASE_URL + "/v1",
    api: "openai-responses",
    apiKey: "OMP_OMNIROUTE_API_KEY",
    fetchDynamicModels: async () => {
      await appendFile(process.env.OMP_LEGACY_CACHE_PROBE, "x");
      return [{
        id: "${legacyNativeModelId}",
        name: "Legacy native cache fixture",
        api: "openai-responses",
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 4096,
        maxTokens: 1024
      }];
    }
  });
}
`, "utf8");

  let linked = false;
  try {
    const linkedSeeder = await runCommand(binary, ["plugin", "link", seederRoot], { cwd, env: seederEnvironment });
    requireSuccess(linkedSeeder, "legacy cache seeder link");
    linked = true;
    await checkPluginState(binary, cwd, seederEnvironment, "present", legacyCacheSeederName);
    const refreshed = await runCommand(binary, ["--profile=omniroute-smoke", "models", "refresh", "--json"], { cwd, env: seederEnvironment });
    const rows = requireModelList(requireJsonText(requireSuccess(refreshed, "legacy cache seeder refresh"), "legacy cache seeder refresh"), "legacy cache seeder refresh");
    requireListedChatModel(rows, legacyNativeModelId, "legacy cache seeder refresh");
    const initialFetches = await readFile(cacheProbePath, "utf8");
    if (initialFetches.length === 0) throw new Error("legacy cache seeder did not invoke its public dynamic-model callback");
    const cachedList = await runCommand(binary, ["--profile=omniroute-smoke", "models", "--json"], { cwd, env: seederEnvironment });
    const cachedRows = requireModelList(requireJsonText(requireSuccess(cachedList, "legacy cache-aware model list"), "legacy cache-aware model list"), "legacy cache-aware model list");
    requireListedChatModel(cachedRows, legacyNativeModelId, "legacy cache-aware model list");
    if (await readFile(cacheProbePath, "utf8") !== initialFetches) {
      throw new Error("legacy cache-aware model list fetched dynamic models again instead of reusing the refreshed cache");
    }
    const uninstalledSeeder = await runCommand(binary, ["plugin", "uninstall", legacyCacheSeederName], { cwd, env: seederEnvironment });
    requireSuccess(uninstalledSeeder, "legacy cache seeder uninstall");
    linked = false;
    await checkPluginState(binary, cwd, seederEnvironment, "absent", legacyCacheSeederName);
  } finally {
    if (linked) await runCommand(binary, ["plugin", "uninstall", legacyCacheSeederName], { cwd, env: seederEnvironment }).catch(() => undefined);
    await rm(seederRoot, { recursive: true, force: true });
  }
}

async function rejectLegacyNativeCacheModel(binary: string, cwd: string, environment: NodeJS.ProcessEnv, fixture: FixtureServer): Promise<LegacyCacheEvidence> {
  const requestStart = fixture.requests.length;
  const listed = await runCommand(binary, ["--profile=omniroute-smoke", "models", "--json"], { cwd, env: environment });
  const rows = requireModelList(requireJsonText(requireSuccess(listed, "failed-discovery model list"), "failed-discovery model list"), "failed-discovery model list");
  if (rows.some(model => model.id === legacyNativeModelId)) throw new Error("failed live discovery exposed a selectable legacy native API model");
  const refreshed = await runCommand(binary, ["--profile=omniroute-smoke", "models", "refresh", "--json"], { cwd, env: environment });
  const refreshedRows = requireModelList(requireJsonText(requireSuccess(refreshed, "failed-discovery forced refresh"), "failed-discovery forced refresh"), "failed-discovery forced refresh");
  if (refreshedRows.some(model => model.id === legacyNativeModelId)) throw new Error("failed forced refresh exposed a selectable legacy native API model");
  const inferenceRequestStart = fixture.requests.length;
  const result = await runCommand(binary, [
    "--profile=omniroute-smoke",
    "--no-session",
    "--print",
    "--mode=json",
    "--model",
    `${providerId}/${legacyNativeModelId}`,
    "Reply with the text that was cached by the old native provider.",
  ], { cwd, env: environment, timeoutMs: 20_000 });
  const output = `${result.stdout}\n${result.stderr}`;
  if ([runtimeKey, adminKey, metadataKey].some(secret => output.includes(secret))) throw new Error("legacy cache rejection leaked fixture credentials");
  if (result.code === 0 || result.code === null || result.signal !== null || (!output.includes(legacyNativeModelId) && !/model_not_in_live_catalog/i.test(output))) {
    throw new Error(`legacy native-cache model was not rejected as an unavailable model after live discovery failed: ${output.replaceAll(runtimeKey, "[redacted]").replaceAll(adminKey, "[redacted]").replaceAll(metadataKey, "[redacted]").slice(-2_000)}`);
  }
  const requests = fixture.requests.slice(requestStart);
  if (!fixture.requests.slice(inferenceRequestStart).some(request => request.method === "GET" && request.path === "/v1/models" && request.status === 503)) {
    throw new Error("legacy cache rejection did not exercise failed live model discovery");
  }
  const inferencePosts = requests.filter(request => request.method === "POST");
  if (inferencePosts.length !== 0) throw new Error("legacy native-cache model dispatched inference after live discovery failed");
  return { seeded: true, seederUninstalled: true, modelId: legacyNativeModelId, api: "openai-responses", liveDiscoveryStatus: 503, selectable: false, inferencePosts: 0 };
}

function requireListedChatModel(models: JsonObject[], modelId: string, label: string): void {
  // OMP's public models JSON omits Model.api; provider, selector, and kind are its serialized identity.
  const matches = models.filter(model => model.id === modelId);
  const model = matches[0];
  if (
    matches.length !== 1 ||
    model?.provider !== providerId ||
    model.selector !== `${providerId}/${modelId}` ||
    model.kind !== "chat"
  ) {
    throw new Error(`${label} did not expose exactly one selectable ${providerId} chat model for ${modelId}`);
  }
}

function requireGuardedModels(models: JsonObject[], label: string): void {
  for (const id of [responsesModelId, chatModelId]) {
    requireListedChatModel(models, id, label);
  }
  if (models.some(model => model.id === legacyNativeModelId)) {
    throw new Error(`${label} exposed the pre-upgrade native API cache row`);
  }
}

function requireModelList(parsed: JsonObject, label: string): JsonObject[] {
  if (!Array.isArray(parsed.models)) throw new Error(`${label} JSON did not contain a models array`);
  return parsed.models.map((model, index) => objectValue(model, `${label} model ${index}`));
}

function pluginIsEnabled(value: unknown, expectedName = packageName): boolean {
  if (Array.isArray(value)) return value.some(item => pluginIsEnabled(item, expectedName));
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  const identity = [entry.name, entry.id, entry.package, entry.packageName].find(item => item === expectedName);
  if (identity === expectedName) return entry.enabled !== false;
  return Object.values(entry).some(item => pluginIsEnabled(item, expectedName));
}

async function checkPluginState(
  binary: string,
  cwd: string,
  environment: NodeJS.ProcessEnv,
  expected: "present" | "absent",
  expectedName = packageName,
): Promise<JsonObject> {
  const result = await runCommand(binary, ["plugin", "list", "--json"], { cwd, env: environment });
  const output = requireSuccess(result, "plugin list");
  const parsed = requireJsonText(output, "plugin list");
  const present = pluginIsEnabled(parsed, expectedName);
  if ((expected === "present" && !present) || (expected === "absent" && present)) throw new Error(`plugin list state mismatch for ${expectedName}: expected ${expected}`);
  return parsed;
}
type ConcurrencyCounts = { rateLimits: number; comboQueues: number; semaphores: number };

export async function portableConcurrencyObservation(): Promise<JsonObject> {
  const source = stringValue(process.env.OMP_QUALIFICATION_EFFECTIVE_SOURCE_ROOT, "qualification source root");
  const bottleneckRoot = stringValue(process.env.OMP_QUALIFICATION_BOTTLENECK_ROOT, "qualification Bottleneck root");
  const receipt = objectValue(JSON.parse(await readFile(`${source}.receipt.json`, "utf8")), "qualification source receipt");
  if (!Array.isArray(receipt.files)) throw new Error("qualification source receipt has no inventory");
  const hashes = new Map<string, string>();
  for (const value of receipt.files) {
    const row = objectValue(value, "source file receipt");
    const path = stringValue(row.path, "source file path");
    const hash = stringValue(row.sha256, "source file digest");
    if (hashes.has(path) || !/^[a-f0-9]{64}$/.test(hash)) throw new Error("invalid source receipt entry");
    hashes.set(path, hash);
  }
  const requirePackage = createRequire(join(bottleneckRoot, "package.json"));
  const bottleneck = requirePackage(bottleneckRoot) as unknown;
  const observed = new Map<string, string>();
  const denied = (specifier: string): never => { throw new Error(`unapproved concurrency dependency: ${specifier}`); };
  const load = async (path: string, dependencies: Record<string, unknown> = {}): Promise<JsonObject> => {
    const bytes = await readFile(join(source, path));
    const hash = createHash("sha256").update(bytes).digest("hex");
    if (hashes.get(path) !== hash) throw new Error(`concurrency source receipt mismatch: ${path}`);
    observed.set(path, hash);
    const compiled = ts.transpileModule(bytes.toString("utf8"), { fileName: path, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
    const module: { exports: JsonObject } = { exports: {} };
    const restrictedRequire = (name: string): unknown => Object.hasOwn(dependencies, name) ? dependencies[name] : denied(name);
    const fixtureConsole = { ...console, log: (...args: unknown[]) => console.error(...args) };
    new Function("require", "module", "exports", "console", compiled)(restrictedRequire, module, module.exports, fixtureConsole);
    return module.exports;
  };
  const bottleneckModule = { default: bottleneck, __esModule: true };
  const combo = await load("open-sse/services/rateLimitSemaphore.ts");
  const account = await load("open-sse/services/accountSemaphore.ts");
  const bounded = await load("src/lib/quota/boundedMap.ts", { "@/shared/utils/logger": { createLogger: () => denied("logger") } });
  const watchdog = await load("open-sse/services/rateLimitManager/wedgeWatchdog.ts", { bottleneck: bottleneckModule });
  const patch = await load("open-sse/services/bottleneckPatch.ts", { bottleneck: bottleneckModule });
  const headers = await load("open-sse/services/rateLimitManager/headers.ts");
  const rateLog = await load("open-sse/services/rateLimitManager/log.ts");
  const unavailable = new Proxy({}, { get: (_target, name) => denied(String(name)) });
  const pause = await load("open-sse/services/rateLimitManager/bodyRetryPause.ts", {
    "../accountFallback.ts": unavailable, "../antigravityQuotaFamily.ts": unavailable,
    "../retryAfterJson.ts": unavailable, "./errors": unavailable, "./log": rateLog,
  });
  const managerPath = "open-sse/services/rateLimitManager.ts";
  const managerBytes = await readFile(join(source, managerPath));
  const managerHash = createHash("sha256").update(managerBytes).digest("hex");
  if (hashes.get(managerPath) !== managerHash) throw new Error("concurrency manager source receipt mismatch");
  observed.set(managerPath, managerHash);
  const managerCompiled = ts.transpileModule(managerBytes.toString("utf8"), { fileName: managerPath, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const managerModule: { exports: JsonObject } = { exports: {} };
  const managerDependencies: Record<string, unknown> = {
    bottleneck: bottleneckModule, "./bottleneckPatch.ts": patch,
    "../../src/lib/quota/boundedMap.ts": bounded, "./rateLimitManager/wedgeWatchdog": watchdog,
    "./rateLimitManager/headers": headers,
    "./rateLimitManager/bodyRetryPause": pause,
    "./rateLimitManager/log": rateLog,
    "../../src/lib/resilience/settings": { DEFAULT_RESILIENCE_SETTINGS: { requestQueue: {} } },
  };
  const nodeRequire = createRequire(import.meta.url);
  new Function("require", "module", "exports", "console", managerCompiled)(
    (name: string) => name === "node:async_hooks" ? nodeRequire(name) : managerDependencies[name] ?? unavailable,
    managerModule, managerModule.exports, { ...console, log: (...args: unknown[]) => console.error(...args) },
  );
  const manager = managerModule.exports;
  const counts = (): ConcurrencyCounts => ({
    rateLimits: Object.keys((manager.getAllRateLimitStatus as () => JsonObject)()).length,
    comboQueues: Object.keys((combo.getStats as (prefix: string) => JsonObject)("combo:")).length,
    semaphores: Object.keys((account.getStats as () => JsonObject)()).length,
  });
  const requireCounts = (value: ConcurrencyCounts, count: number): void => {
    if (Object.values(value).some(item => item !== count)) throw new Error("portable concurrency count mismatch");
  };
  let releaseCombo: (() => void) | undefined;
  let releaseAccount: (() => void) | undefined;
  try {
    const empty = counts();
    requireCounts(empty, 0);
    (manager.enableRateLimitProtection as (key: string) => void)("fixture-connection");
    (manager.updateFromHeaders as (provider: string, connection: string, headers: JsonObject, status: number) => void)("fixture-provider", "fixture-connection", {}, 200);
    releaseCombo = await (combo.acquire as (key: string, options: JsonObject) => Promise<() => void>)("combo:fixture", { maxConcurrency: 2, timeoutMs: 2_000 });
    releaseAccount = await (account.acquire as (key: string, options: JsonObject) => Promise<() => void>)("fixture-provider:account", { maxConcurrency: 2, timeoutMs: 2_000 });
    const first = { rateLimits: (manager.getAllRateLimitStatus as () => JsonObject)(), comboQueues: (combo.getStats as (prefix: string) => JsonObject)("combo:"), semaphores: (account.getStats as () => JsonObject)() };
    const populated = counts();
    requireCounts(populated, 1);
    const second = { rateLimits: (manager.getAllRateLimitStatus as () => JsonObject)(), comboQueues: (combo.getStats as (prefix: string) => JsonObject)("combo:"), semaphores: (account.getStats as () => JsonObject)() };
    if (!isDeepStrictEqual(first, second)) throw new Error("concurrency snapshot changed state");
    (account.markBlocked as (key: string, duration: number) => void)("fixture-provider:account", 50);
    const blocked = (account.getStats as () => Record<string, { blockedUntil: string | null }>)()["fixture-provider:account"]?.blockedUntil;
    if (!blocked) throw new Error("account block was not observed");
    const deadline = Date.parse(blocked);
    if (!Number.isFinite(deadline) || deadline > Date.now() + 1000) throw new Error("invalid account block expiry");
    await delay(Math.max(0, deadline - Date.now()) + 10);
    if ((account.getStats as () => Record<string, { blockedUntil: string | null }>)()["fixture-provider:account"]?.blockedUntil !== blocked) throw new Error("snapshot consumed expired account block");
    releaseCombo(); releaseCombo = undefined;
    releaseAccount(); releaseAccount = undefined;
    const admitted = await (account.acquire as (key: string, options: JsonObject) => Promise<() => void>)("fixture-provider:account", { maxConcurrency: 1, timeoutMs: 2_000 });
    admitted();
    const cleanupDeadline = Date.now() + 2_000;
    while (Object.keys((account.getStats as () => JsonObject)()).length && Date.now() < cleanupDeadline) await delay(10);
    if (Object.keys((account.getStats as () => JsonObject)()).length) throw new Error("expired account gate did not clean up after admission");
    (combo.resetAll as () => void)();
    (account.resetAll as () => void)();
    await (manager.__resetRateLimitManagerForTests as () => Promise<void>)();
    const cleaned = counts();
    requireCounts(cleaned, 0);
    const fixtureInputSha256 = createHash("sha256").update(JSON.stringify([...observed].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))).digest("hex");
    return { empty, populated, cleaned, readOnly: true, expiryObserved: true, cleanupObserved: true, networkDispatches: 0, auxiliarySha256: "a62dcc8a1260148fde067d36acc601a20532a34626e3b862b5f9eea140d97060", fixtureInputSha256 };
  } finally {
    releaseCombo?.(); releaseAccount?.();
    (combo.resetAll as () => void)(); (account.resetAll as () => void)();
    await (manager.__resetRateLimitManagerForTests as () => Promise<void>)();
  }
}

export interface SmokeResult {
  status: "verified";
  concurrency?: JsonObject;
  platform: NativePlatformEvidence;
  host: { mode: "release-asset" | "installed-cli"; version: string; digest: string; supportedRange: string };
  upstream: { version: string; commit: string; asset: string; digest: string };
  fixture: {
    baseUrl: string;
    requests: number;
    modelDiscoveryGets: number;
    failedDiscoveryGets: number;
    responsesPosts: number;
    chatCompletionsPosts: number;
    metadataCatalogRequests: number;
    loopbackOnly: true;
  };
  native: {
    prompt: boolean;
    cancellation: boolean;
    wizardRendered: boolean;
    wizardCancellation: boolean;
    maskedPrompt: boolean;
    persisted: true;
    inference: {
      startupResponses: InferenceEvidence;
      startupChatCompletions: InferenceEvidence;
      persistedChatCompletions: InferenceEvidence;
    };
    legacyCache: LegacyCacheEvidence;
    toolContinuation: ToolContinuationEvidence;
    administration: NativeAdministrationEvidence;
  };
  installation: NpmInstallationEvidence;
  pluginLifecycle: { installed: true; disabled: true; enabled: true; uninstalled: true };
}

/** Research-only mutation of an already verified disposable installation. */
export async function applyWindowsResearchOverlay(installedRoot: string, patchPath: string): Promise<JsonObject> {
  const files = [
    { file: "src/index.ts", originalSha256: "e9dfa25dbd5a4ddf6c27118063e8e6da06834ca5e45d71b46ee2d675da26e89f" },
    { file: "src/config.ts", originalSha256: "a7655f0f85e7d7b5241c307a0fbe7800ac40dca0ba6d0a2752bdb7670f190564" },
    { file: "src/private-path.ts", originalSha256: "9de094fc1cf0011909b6b7c2d126bbdd514642419a3a2193ea3f88fa78a0ae0e" },
  ];
  const root = await realpath(installedRoot);
  for (const { file, originalSha256 } of files) {
    const target = join(installedRoot, file);
    const info = await lstat(target);
    if (!info.isFile() || info.isSymbolicLink() || !isWithin(root, await realpath(target))) {
      throw new Error("research overlay target is not an ordinary installed source file");
    }
    if (createHash("sha256").update(await readFile(target)).digest("hex") !== originalSha256) {
      throw new Error("research overlay original source mismatch");
    }
  }
  const patchBytes = await readFile(patchPath);
  const patch = patchBytes.toString("utf8");
  const headers = patch.match(/^(?:---|\+\+\+) .*$/gm) ?? [];
  const expectedHeaders = files.flatMap(({ file }) => [`--- a/${file}`, `+++ b/${file}`]);
  if (!isDeepStrictEqual(headers, expectedHeaders)) throw new Error("research overlay file allowlist mismatch");
  const patchSha256 = createHash("sha256").update(patchBytes).digest("hex");
  if (patchSha256 !== "5a54cdba74cb09c569dc31575befe134efe2b35f5e5c614028859dba37ed8768") throw new Error("research overlay patch digest mismatch");
  const options = { cwd: installedRoot, env: cleanEnvironment(process.env), timeoutMs: 5_000 };
  requireSuccess(await runCommand("git", ["apply", "--check", "--whitespace=error", patchPath], options), "research overlay applicability");
  requireSuccess(await runCommand("git", ["apply", "--whitespace=error", patchPath], options), "research overlay application");
  const results = await Promise.all(files.map(async ({ file, originalSha256 }) => {
    const resultingSha256 = createHash("sha256").update(await readFile(join(installedRoot, file))).digest("hex");
    if (resultingSha256 === originalSha256) throw new Error("research overlay did not change an installed source file");
    return { file, originalSha256, resultingSha256 };
  }));
  return { researchOnly: true, archiveStillVerifiedAfterOverlay: false, patchSha256, files: results };
}

/** Research-only entrypoint. Never feeds the official package qualification result. */
export async function runWindowsLoginResearch(options: {
  binary: string; sha256: string; instrumented: boolean; output: string;
}): Promise<JsonObject> {
  if (process.platform !== "win32" || process.arch !== "x64") throw new Error("Windows x64 research requires a native Windows x64 runner");
  if (!isAbsolute(options.binary) || !isAbsolute(options.output) || !/^[a-f0-9]{64}$/.test(options.sha256)) throw new Error("Research requires absolute paths and an exact binary digest");
  const info = await lstat(options.binary);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error("Research binary must be an ordinary file");
  const digest = createHash("sha256").update(await readFile(options.binary)).digest("hex");
  if (digest !== options.sha256) throw new Error("Research binary digest mismatch");
  const archivePath = process.env.OMP_SMOKE_PACKAGE_ARCHIVE;
  const expectedArchiveSha256 = process.env.OMP_SMOKE_PACKAGE_SHA256;
  if (!archivePath || !expectedArchiveSha256 || !/^[a-f0-9]{64}$/.test(expectedArchiveSha256)) throw new Error("Research requires the exact exported package archive and digest");
  const runnerTemp = process.env.RUNNER_TEMP;
  if (!runnerTemp || !isAbsolute(runnerTemp)) throw new Error("Research requires the runner temporary directory");
  const outputDirectory = join(await realpath(runnerTemp), "windows-login-research-observations");
  const outputInfo = await lstat(outputDirectory);
  if (!outputInfo.isDirectory() || outputInfo.isSymbolicLink() || win32.normalize(await realpath(outputDirectory)).toLowerCase() !== win32.normalize(outputDirectory).toLowerCase()
    || win32.normalize(resolve(options.output)).toLowerCase() !== win32.normalize(join(outputDirectory, options.instrumented ? "instrumented.json" : "baseline.json")).toLowerCase()) {
    throw new Error("Research output must use the designated runner directory");
  }
  const observations: JsonObject = {};
  const result: JsonObject = { recordKind: "windows-login-research", researchOnly: true, officialQualification: false, binarySha256: digest, packageArchiveSha256: expectedArchiveSha256, instrumented: options.instrumented, architecture: process.arch, observations };
  const outputFile = await open(options.output, "wx", 0o600);
  let root: string | undefined;
  let packed: PackageVerificationResult | undefined;
  let stage = "workspace-initialization";
  const checkpoint = async (): Promise<void> => {
    result.stage = stage;
    const bytes = Buffer.from(`${JSON.stringify(result, null, 2)}\n`);
    await outputFile.truncate(0);
    let offset = 0;
    while (offset < bytes.length) {
      const { bytesWritten } = await outputFile.write(bytes, offset, bytes.length - offset, offset);
      if (bytesWritten === 0) throw new Error("Research output write failed");
      offset += bytesWritten;
    }
  };
  try {
    await checkpoint();
    root = await mkdtemp(join(await realpath(tmpdir()), "cruxomni-windows-research-"));
    const profile = join(root, "profile");
    const workspace = join(root, "workspace");
    const environment = cleanEnvironment(process.env, profile);
    await mkdir(profile, { recursive: true });
    await mkdir(workspace, { recursive: true });
    await mkdir(environment.TEMP!, { recursive: true });
    stage = "host-version";
    await checkpoint();
    const versionResult = await runCommand(options.binary, ["--version"], { cwd: workspace, env: environment });
    result.hostStartup = {
      exitCode: versionResult.code, signal: versionResult.signal,
      stdoutLength: versionResult.stdout.length, stderrLength: versionResult.stderr.length,
      moduleResolutionFailure: /Cannot find (?:package|module)|ModuleNotFound/u.test(`${versionResult.stdout}\n${versionResult.stderr}`),
      nativeLoadFailure: /DLL|dlopen|LoadLibrary|native addon/iu.test(`${versionResult.stdout}\n${versionResult.stderr}`),
    };
    const version = normalizeTerminalOutput(requireSuccess(versionResult, "research host version")).trim();
    result.reportedVersion = /^(?:omp\/)?[0-9A-Za-z.+-]{1,64}$/u.test(version) ? version : "non-semantic-version-output";
    if (!/^(?:omp\/)?18\.12\.5$/u.test(version)) throw new Error("Research host must report 18.12.5");
    result.hostVersion = "18.12.5";
    stage = "package-verification";
    await checkpoint();
    packed = await verifyPackage({ keepTemporary: true, archivePath, expectedArchiveSha256 });
    result.packageArchiveSha256 = packed.archiveSha256;
    stage = "package-installation";
    await checkpoint();
    await installPackedPackage(options.binary, workspace, environment, profile, packed, options.instrumented ? async installedRoot => {
      result.providerOverlay = await applyWindowsResearchOverlay(installedRoot, resolve(packageRoot, "scripts/windows-research-provider-overlay.patch"));
    } : undefined);
    stage = "setup-configuration";
    await checkpoint();
    requireSuccess(await runCommand(options.binary, ["config", "set", "setupVersion", "2"], { cwd: workspace, env: environment }), "research setup version");
    stage = "native-dialogue";
    await checkpoint();
    await nativePromptCancel(options.binary, workspace, environment, undefined, { instrumented: options.instrumented, observations });
    result.reproducedSubmissionFailure = observations.selectorVisible === false && observations.prompted === false && observations.dialogueCompleted === 3;
    if (options.instrumented) {
      const samples = Array.isArray(observations.traceSamples) ? observations.traceSamples : [];
      const usable = samples.length > 0 && samples.every(sample => typeof sample === "object" && sample !== null
        && "status" in sample && sample.status === "available" && "overflow" in sample && sample.overflow === false);
      result.causalTraceStatus = result.reproducedSubmissionFailure === true && observations.providerSentinelObserved === true && usable
        ? "available-for-await-analysis" : "inconclusive";
    }
    stage = "native-setup-research";
    await checkpoint();
    const setupObservations: JsonObject = {};
    observations.setup = setupObservations;
    const fixture = await startFixtureServer();
    let environmentFixture: FixtureServer | undefined;
    try {
      environmentFixture = await startFixtureServer();
      const environmentA = { ...environment, OMP_OMNIROUTE_BASE_URL: environmentFixture.url, OMP_OMNIROUTE_API_KEY: oldEnvKey };
      try {
        await nativePromptSetup(options.binary, workspace, environmentA, fixture.url, environmentFixture, { instrumented: options.instrumented, observations: setupObservations, checkpoint });
        setupObservations.completed = true;
      } catch (error) {
        setupObservations.completed = false;
        setupObservations.failureType = error instanceof TypeError ? "TypeError" : error instanceof RangeError ? "RangeError" : error instanceof Error ? "Error" : "UnknownError";
      } finally {
        setupObservations.setupEffects = fixture.requests
          .filter(request => (request.method === "POST" && request.path === "/api/cloud/auth") || (request.method === "GET" && request.path === "/v1/models"))
          .slice(0, 16)
          .map(request => ({ route: request.path === "/api/cloud/auth" ? "key-verification" : "models", finished: request.completedAt !== undefined, closed: request.closedAt !== undefined, status: request.status ?? null }));
      }
    } finally {
      if (environmentFixture) await environmentFixture.close();
      await fixture.close();
    }
    stage = "completed";
    await checkpoint();
    return result;
  } catch (error) {
    result.failedStage = stage;
    result.failureType = error instanceof TypeError ? "TypeError" : error instanceof RangeError ? "RangeError" : error instanceof Error ? "Error" : "UnknownError";
    await checkpoint();
    throw error;
  } finally {
    await outputFile.close();
    if (packed) await rm(resolve(packed.extractedRoot, "..", ".."), { recursive: true, force: true });
    if (root) await rm(root, { recursive: true, force: true });
  }
}

export function nativeAdminCompletedDiagnostic(hostVersion: string, snapshot: JsonObject): JsonObject {
  if (!/^\d+\.\d+\.\d+$/.test(hostVersion) || snapshot.phase !== "completed") throw new Error("invalid administration completion diagnostic");
  const counts = ["dialogueCompleted", "fixtureGetCount", "fixturePostCount", "fixtureDeleteCount"] as const;
  const flags = ["acknowledgementLossObserved", "baselineVerified", "runtimeReadBackVerified", "cleanupReadVerified", "exactRequestsVerified", "unknownOutcomesVerified"] as const;
  if (counts.some(key => !Number.isSafeInteger(snapshot[key]) || (snapshot[key] as number) < 0) || flags.some(key => snapshot[key] !== true)) throw new Error("invalid administration completion diagnostic");
  return { hostVersion, ...Object.fromEntries([...counts, ...flags].map(key => [key, snapshot[key]])) };
}

/** Attempt every owned cleanup while retaining the original operation failure. */
export async function cleanupSmokeResources(cleanups: ReadonlyArray<() => void | Promise<void>>, operationError?: unknown): Promise<void> {
  const failures: unknown[] = [];
  const categories: string[] = [];
  for (const [index, cleanup] of cleanups.entries()) {
    try { await cleanup(); } catch (error) {
      failures.push(error);
      const code = error && typeof error === "object" && "code" in error && ["EPERM", "EBUSY", "ENOTEMPTY"].includes(String(error.code)) ? String(error.code) : "other";
      categories.push(`${index}:${code}`);
    }
  }
  if (failures.length === 0) return;
  if (operationError !== undefined) {
    throw new Error(`${String(operationError)}; smoke cleanup failed: ${failures.map(String).join("; ")}`, { cause: new AggregateError([operationError, ...failures]) });
  }
  throw new AggregateError(failures, `smoke cleanup failed (resources ${categories.join(",")})`);
}

export async function runSmoke(): Promise<SmokeResult> {
  const packageArchivePath = process.env.OMP_SMOKE_PACKAGE_ARCHIVE;
  const packageArchiveSha256 = process.env.OMP_SMOKE_PACKAGE_SHA256;
  const capturePipe = process.env.OMP_SMOKE_CAPTURE_FIFO;
  const captureAdmin = process.env.OMP_SMOKE_CAPTURE_ADMIN === "1";
  if (captureAdmin && !capturePipe) throw new Error("OMP_SMOKE_CAPTURE_ADMIN requires OMP_SMOKE_CAPTURE_FIFO");
  if (capturePipe !== undefined && !isAbsolute(capturePipe)) throw new Error("OMP_SMOKE_CAPTURE_FIFO must be an absolute private FIFO path");
  if ((packageArchivePath === undefined) !== (packageArchiveSha256 === undefined)) {
    throw new Error("OMP_SMOKE_PACKAGE_ARCHIVE and OMP_SMOKE_PACKAGE_SHA256 must be provided together");
  }
  const platform = await nativePlatformEvidence();
  const expectedTarget = process.env.OMP_QUALIFICATION_TARGET_ID;
  if (expectedTarget !== undefined && expectedTarget !== platform.targetId) {
    throw new Error(`native smoke target mismatch: expected ${expectedTarget}, observed ${platform.targetId}`);
  }
  const provenance = objectValue(JSON.parse(await readFile(resolve(packageRoot, "provenance/upstreams.json"), "utf8")), "provenance");
  const latestOmpVersion = reviewedOmpHostRelease(expectedOmpRecord(provenance)).version;
  const compatibility = await hostCompatibilityContract();
  if (!compatibility.tested.includes(latestOmpVersion)) throw new Error(`pinned latest OMP ${latestOmpVersion} must be included in the tested host matrix`);
  const releaseArtifacts = objectValue(JSON.parse(await readFile(resolve(packageRoot, "provenance/release-artifacts.json"), "utf8")), "release artifacts");
  const host = await verifiedBinary(expectedAssets(releaseArtifacts, compatibility.tested, await nativeAssetName()), compatibility.range);
  const binary = host.path;
  const configuredTempRoot = process.env.OMP_SMOKE_TEMP_ROOT;
  let tempRoot = await realpath(tmpdir());
  if (configuredTempRoot !== undefined) {
    if (!isAbsolute(configuredTempRoot)) throw new Error("OMP_SMOKE_TEMP_ROOT must be an absolute isolated directory");
    const requestedRoot = resolve(configuredTempRoot);
    const requestedInfo = await lstat(requestedRoot).catch(() => undefined);
    if (!requestedInfo?.isDirectory() || requestedInfo.isSymbolicLink()) {
      throw new Error("OMP_SMOKE_TEMP_ROOT must name an existing ordinary directory");
    }
    if (process.platform !== "win32" && (requestedInfo.mode & 0o077) !== 0) {
      throw new Error("OMP_SMOKE_TEMP_ROOT must be private to the current user");
    }
    tempRoot = await realpath(requestedRoot);
    if (tempRoot !== requestedRoot) throw new Error("OMP_SMOKE_TEMP_ROOT cannot resolve through a symbolic path");
  }
  const root = await mkdtemp(join(tempRoot, "cruxomni-smoke-"));
  const rootInfo = await lstat(root);
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink() || !isWithin(tempRoot, await realpath(root))) {
    await rm(root, { recursive: true, force: true });
    throw new Error("smoke temporary profile escaped its private temporary root");
  }
  const workspace = join(root, "workspace");
  const profile = join(root, "profile");
  const environment = cleanEnvironment(process.env, profile);
  if (process.platform === "win32") {
    environment.OMP_DAEMON_DIR = join(profile, "daemon");
    environment.OMP_DAEMON_IDLE_EXIT_GRACE_MS = "600000";
  }
  const fixture = await startFixtureServer();
  let environmentFixture: FixtureServer | undefined;
  let packageEvidence: PackageVerificationResult | undefined;
  let operationError: unknown;
  let daemonStopped = process.platform !== "win32";
  try {
    await mkdir(profile, { recursive: true });
    await mkdir(workspace, { recursive: true });
    if (process.platform === "win32") await mkdir(environment.TEMP!, { recursive: true });
    if (capturePipe !== undefined) {
      const captureInfo = await lstat(capturePipe).catch(() => undefined);
      if (!captureInfo?.isFIFO()) throw new Error("OMP_SMOKE_CAPTURE_FIFO must name an existing FIFO");
      nativeCaptureFd = openSync(capturePipe, "w");
    }
    const packageRootInfo = resolve(packageRoot);
    packageEvidence = await verifyPackage({
      keepTemporary: true,
      ...(packageArchivePath === undefined ? {} : { archivePath: packageArchivePath, expectedArchiveSha256: packageArchiveSha256! }),
    });
    if (isWithin(packageRootInfo, packageEvidence.extractedRoot)) throw new Error("package extraction is inside the source repository");
    const diagnosticPath = process.env.OMP_SMOKE_LOGIN_DIAGNOSTIC_PATH;
    let diagnosticIdentity: NativeLoginDiagnosticIdentity | undefined;
    if (diagnosticPath) {
      if (platform.os !== "windows" || host.mode !== "release-asset") throw new Error("native login diagnostics require a verified Windows release asset");
      diagnosticIdentity = {
        runId: process.env.GITHUB_RUN_ID ?? "",
        sourceRevision: process.env.GITHUB_SHA ?? "",
        archiveSha256: packageEvidence.archiveSha256,
        hostSha256: host.digest,
        hostVersion: host.version,
        architecture: platform.architecture,
      };
      await writeNativeLoginDiagnostic(diagnosticPath, diagnosticIdentity, { rendered: "not-observed", dispatched: "not-observed", delayed: "not-observed" });
    }

    await seedLegacyNativeCache(binary, workspace, environment, fixture);
    fixture.setModelsStatus(503);
    const bindingEnvironment = {
      ...environment,
      OMP_OMNIROUTE_BASE_URL: fixture.url,
      OMP_OMNIROUTE_API_KEY: runtimeKey,
    };
    // Only the disposable legacy-cache seeder uses the developer-link path.
    const installation = await installPackedPackage(binary, workspace, environment, profile, packageEvidence);
    await checkPluginState(binary, workspace, bindingEnvironment, "present");
    fixture.setModelsStatus(200);
    await checkExtensionLoad(binary, workspace, bindingEnvironment);
    fixture.setModelsStatus(503);
    const legacyCache = await rejectLegacyNativeCacheModel(binary, workspace, bindingEnvironment, fixture);
    fixture.setModelsStatus(200);

    const startupResponses = await nativeProviderInference(
      binary,
      workspace,
      { ...bindingEnvironment, OMP_OMNIROUTE_METADATA_API_KEY: metadataKey },
      "startup Responses inference",
      fixture,
      "responses",
      responsesModelId,
      responsesReplyText,
      true,
    );
    const startupChatCompletions = await nativeProviderInference(
      binary,
      workspace,
      bindingEnvironment,
      "startup Chat Completions inference",
      fixture,
      "chat-completions",
      chatModelId,
      chatReplyText,
    );
    const toolContinuation = await nativeToolContinuation(binary, workspace, bindingEnvironment, fixture);
    const refreshed = await runCommand(binary, ["models", "refresh", "--json"], { cwd: workspace, env: bindingEnvironment });
    const refreshJson = requireJsonText(requireSuccess(refreshed, "models refresh"), "models refresh");
    requireGuardedModels(requireModelList(refreshJson, "models refresh"), "models refresh");

    const nativeEnvironment = cleanEnvironment(process.env, profile);
    if (process.platform === "win32") {
      nativeEnvironment.OMP_DAEMON_DIR = environment.OMP_DAEMON_DIR;
      nativeEnvironment.OMP_DAEMON_IDLE_EXIT_GRACE_MS = environment.OMP_DAEMON_IDLE_EXIT_GRACE_MS;
    }
    // OMP 18.20.2 adds onboarding version 3; the fixture tests provider setup,
    // not the host's optional first-run feature installation wizard.
    const setupVersion = await runCommand(binary, ["config", "set", "setupVersion", "3"], { cwd: workspace, env: nativeEnvironment });
    requireSuccess(setupVersion, "setup version initialization");
    const cancelled = await nativePromptCancel(binary, workspace, nativeEnvironment, diagnosticIdentity);
    const wizard = await nativeWizardCancel(binary, workspace, nativeEnvironment);
    environmentFixture = await startFixtureServer();
    const environmentA = {
      ...nativeEnvironment,
      OMP_OMNIROUTE_BASE_URL: environmentFixture.url,
      OMP_OMNIROUTE_API_KEY: oldEnvKey,
    };
    const diagnosticPathForSetup = diagnosticIdentity ? process.env.OMP_SMOKE_LOGIN_DIAGNOSTIC_PATH : undefined;
    const setupRequestStart = fixture.requests.length;
    const priorDiagnostic = diagnosticPathForSetup ? JSON.parse(await readFile(diagnosticPathForSetup, "utf8")) as { observations: JsonObject } : undefined;
    let setupRequestEnd: number | undefined;
    let lastSetupObservation = "";
    let diagnosticWrite = Promise.resolve();
    let diagnosticError: unknown;
    const windowsEvents: JsonObject[] = [];
    const inferenceWindowsEvents: JsonObject[] = [];
    const adminWindowsEvents: JsonObject[] = [];
    let adminSelectorSnapshot: JsonObject | undefined;
    let setupProgress: JsonObject | undefined;
    const captureSetupEffects = (): void => {
      if (!diagnosticPathForSetup || !diagnosticIdentity || !priorDiagnostic) return;
      const requests = fixture.requests.slice(setupRequestStart, setupRequestEnd)
        .filter(request => (request.method === "POST" && request.path === "/api/cloud/auth") || (request.method === "GET" && request.path === "/v1/models"))
        .slice(0, 16)
        .map(request => ({ route: request.path === "/api/cloud/auth" ? "key-verification" : "models", finished: request.completedAt !== undefined, closed: request.closedAt !== undefined, status: request.status ?? null }));
      const observation = JSON.stringify({ requests, windowsEvents, inferenceWindowsEvents, adminWindowsEvents, adminSelectorSnapshot, setupProgress });
      if (observation === lastSetupObservation) return;
      lastSetupObservation = observation;
      diagnosticWrite = diagnosticWrite.then(() => writeNativeLoginDiagnostic(diagnosticPathForSetup, diagnosticIdentity, { ...priorDiagnostic.observations, setupEffects: requests, windowsEvents: [...windowsEvents], inferenceWindowsEvents: [...inferenceWindowsEvents], adminWindowsEvents: [...adminWindowsEvents], ...(adminSelectorSnapshot ? { adminSelectorSnapshot } : {}), ...(setupProgress ? { setupProgress } : {}) })).catch(error => { diagnosticError ??= error; });
    };
    captureSetupEffects();
    await diagnosticWrite;
    if (diagnosticError) throw diagnosticError;
    const diagnosticTimer = diagnosticPathForSetup ? setInterval(captureSetupEffects, 500) : undefined;
    let nativeSetup: { masked: boolean; postSwitchEnvironmentRequestIndex: number };
    try {
      nativeSetup = await nativePromptSetup(binary, workspace, environmentA, fixture.url, environmentFixture, undefined, diagnosticPathForSetup ? event => {
        if (windowsEvents.length < 128) windowsEvents.push(event);
        captureSetupEffects();
      } : undefined, diagnosticPathForSetup ? progress => { setupProgress = progress; captureSetupEffects(); } : undefined);
    } finally {
      clearInterval(diagnosticTimer);
      setupRequestEnd = fixture.requests.length;
      captureSetupEffects();
      await diagnosticWrite;
      if (diagnosticError) throw diagnosticError;
    }
    let persistedChatCompletions: InferenceEvidence;
    try {
      persistedChatCompletions = await nativeProviderInference(
        binary, workspace,
        diagnosticPathForSetup ? { ...environmentA, OMP_SMOKE_LOGIN_DIAGNOSTICS: "1" } : environmentA,
        "persisted Chat Completions inference", fixture, "chat-completions", chatModelId, chatReplyText, false, true,
        diagnosticPathForSetup ? event => {
          if (inferenceWindowsEvents.length < 128) inferenceWindowsEvents.push(event);
          captureSetupEffects();
        } : undefined,
      );
    } finally {
      captureSetupEffects();
      await diagnosticWrite;
      if (diagnosticError) throw diagnosticError;
    }
    if (captureAdmin) {
      const beforeAdminBrowse = fixture.requests.length;
      await nativeAdminWalkthrough(binary, workspace, nativeEnvironment);
      const adminRequests = fixture.requests.slice(beforeAdminBrowse).filter(request =>
        request.path === adminMappingPath || request.path.startsWith(`${adminMappingPath}/`),
      );
      if (adminRequests.length > 0) throw new Error("native admin browser sent an operation request instead of cancelling at the operation prompt");
    }
    let administration: NativeAdministrationEvidence;
    try {
      administration = await nativeAdministrationIo(binary, workspace, nativeEnvironment, fixture, diagnosticPathForSetup ? event => {
        if (adminWindowsEvents.length === 512) adminWindowsEvents.shift();
        adminWindowsEvents.push(event);
        captureSetupEffects();
      } : undefined, diagnosticPathForSetup || platform.os === "windows" ? snapshot => {
        if (diagnosticPathForSetup) { adminSelectorSnapshot = snapshot; captureSetupEffects(); }
        if (platform.os === "windows" && snapshot.phase === "completed") {
          process.stderr.write(`CRUX_SMOKE_ADMIN_COMPLETED:${JSON.stringify(nativeAdminCompletedDiagnostic(host.version, snapshot))}\n`);
        }
      } : undefined);
    } finally {
      captureSetupEffects();
      await diagnosticWrite;
      if (diagnosticError) throw diagnosticError;
    }

    const disabled = await runCommand(binary, ["plugin", "disable", packageName], { cwd: workspace, env: environment });
    requireSuccess(disabled, "plugin disable");
    await checkPluginState(binary, workspace, environment, "absent");
    const enabled = await runCommand(binary, ["plugin", "enable", packageName], { cwd: workspace, env: environment });
    requireSuccess(enabled, "plugin enable");
    await checkPluginState(binary, workspace, bindingEnvironment, "present");
    const uninstalled = await runCommand(binary, ["plugin", "uninstall", packageName], { cwd: workspace, env: environment });
    requireSuccess(uninstalled, "plugin uninstall");
    await checkPluginState(binary, workspace, environment, "absent");

    if (environmentFixture!.requests.length !== nativeSetup.postSwitchEnvironmentRequestIndex) {
      throw new Error("native profile continued sending requests to the environment URL after the /login switch");
    }
    if (fixture.requests.some(request => request.path.startsWith("/v1/") && request.authorization !== `Bearer ${runtimeKey}`)) {
      throw new Error("main fixture observed a provider request without the runtime fixture key");
    }
    const allowedAuthorization = new Set([`Bearer ${runtimeKey}`, `Bearer ${adminKey}`, `Bearer ${metadataKey}`]);
    if (fixture.requests.some(request => request.authorization && !allowedAuthorization.has(request.authorization))) {
      throw new Error("fixture server observed a non-fixture credential");
    }
    const modelDiscoveryGets = fixture.requests.filter(request => request.method === "GET" && request.path === "/v1/models").length;
    const keyVerificationPosts = fixture.requests.filter(request => request.method === "POST" && request.path === "/api/cloud/auth" && request.status === 200).length;
    if (keyVerificationPosts === 0) throw new Error("native setup did not verify the API key on the protected OmniRoute route");
    const failedDiscoveryGets = fixture.requests.filter(request => request.method === "GET" && request.path === "/v1/models" && request.status === 503).length;
    const responsesPosts = fixture.requests.filter(request => request.method === "POST" && request.path === "/v1/responses").length;
    const chatCompletionsPosts = fixture.requests.filter(request => request.method === "POST" && request.path === "/v1/chat/completions").length;
    const metadataCatalogRequests = fixture.requests.filter(request => request.method === "GET" && request.path === "/api/models/catalog").length;
    const concurrency = process.env.OMP_QUALIFICATION_TARGET_ID ? await portableConcurrencyObservation() : undefined;
    return {
      status: "verified",
      ...(concurrency === undefined ? {} : { concurrency }),
      platform,
      host: { mode: host.mode, version: host.version, digest: host.digest, supportedRange: compatibility.range },
      upstream: { version: host.expected.version, commit: host.expected.commit, asset: host.expected.url, digest: host.expected.digest },
      fixture: {
        baseUrl: fixture.url,
        requests: fixture.requests.length,
        modelDiscoveryGets,
        failedDiscoveryGets,
        responsesPosts,
        chatCompletionsPosts,
        metadataCatalogRequests,
        loopbackOnly: true,
      },
      native: {
        prompt: cancelled.prompted,
        cancellation: cancelled.cancelled,
        wizardRendered: wizard.rendered,
        wizardCancellation: wizard.cancelled,
        maskedPrompt: nativeSetup.masked,
        persisted: true,
        inference: { startupResponses, startupChatCompletions, persistedChatCompletions },
        legacyCache,
        toolContinuation,
        administration,
      },
      installation,
      pluginLifecycle: { installed: true, disabled: true, enabled: true, uninstalled: true },
    };
  } catch (error) {
    operationError = error;
    throw error;
  } finally {
    await cleanupSmokeResources([
      () => {
        if (nativeCaptureFd !== undefined) {
          const fd = nativeCaptureFd;
          nativeCaptureFd = undefined;
          closeSync(fd);
        }
      },
      async () => {
        if (process.platform !== "win32") return;
        try {
          const status = await stopOwnedSmokeDaemon(environment.OMP_DAEMON_DIR!);
          daemonStopped = status.stopped;
          process.stderr.write(`CRUX_SMOKE_DAEMON:${JSON.stringify(status)}\n`);
        } catch (error) {
          process.stderr.write(`CRUX_SMOKE_DAEMON:${JSON.stringify({ observed: null, stopped: false })}\n`);
          throw error;
        }
      },
      () => fixture.close(),
      () => environmentFixture?.close(),
      () => { if (!daemonStopped) throw new Error("owned daemon exit uncertain; package retained"); return packageEvidence ? removeOwnedTree(resolve(packageEvidence.extractedRoot, "..", "..")) : undefined; },
      () => { if (!daemonStopped) throw new Error("owned daemon exit uncertain; smoke root retained"); return removeOwnedTree(root); },
    ], operationError);
  }
}

if (import.meta.main) {
  runSmoke()
    .then(result => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`))
    .catch(error => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
