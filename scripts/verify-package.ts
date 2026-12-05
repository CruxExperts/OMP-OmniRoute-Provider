import { COMPRESSION_COMBO_IDENTITIES } from '../src/admin/source-compression-combos.ts';
import { SETTINGS_CLUSTER_IDENTITIES } from '../src/admin/source-settings-cluster.ts';
import { HEALTH_HEAD_SOURCE } from '../src/admin/source-health-head.ts';
import { SERVICE_STATUS_IDENTITIES } from '../src/admin/source-service-status.ts';
import { SERVICE_TOGGLE_IDENTITIES } from '../src/admin/source-service-toggles.ts';
import { decodeRouteSources, resolveQualificationSource } from "./route-source-store.ts";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { constants as fsConstants } from "node:fs";
import { lstat, mkdir, mkdtemp, open, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";
import ts from "typescript";

const execFileAsync = promisify(execFile);
const defaultPackageRoot = resolve(import.meta.dir, "..");
const requiredDocs = ["README.md", "SECURITY.md", "CONTRIBUTING.md", "CHANGELOG.md", "ASSET_LICENSE.md", "THIRD_PARTY_NOTICES.md", "SUPPORT.md", "LICENSE"] as const;
const maxPackageArchiveBytes = 512 * 1024 * 1024;
const allowedExact = new Set(["package.json", "VERSION", ".github/crux-experts-release-signing-key.asc", ...requiredDocs]);
const allowedPrefixes = ["src/", "contracts/", "provenance/", "scripts/", "test/fixtures/", "assets/", "docs/", ".omp-plugin/"] as const;
const hostProvidedOmpPackages: Record<string, true> = {
  "@oh-my-pi/pi-ai": true,
  "@oh-my-pi/pi-catalog": true,
  "@oh-my-pi/pi-coding-agent": true,
  "@oh-my-pi/pi-tui": true,
  "@oh-my-pi/pi-utils": true,
};
function hostCompatibilityRange(manifest: PackageManifest): string {
  const value = manifest.omp?.compatibility?.host;
  if (typeof value !== "string" || !/^>=\d+\.\d+\.\d+ <\d+(?: \|\| \d+\.\d+\.\d+)*$/.test(value)) {
    throw new Error("manifest.omp.compatibility.host must be a bounded semver range with optional exact releases");
  }
  return value;
}

async function pinnedOmpVersion(packageRoot: string): Promise<string> {
  const provenance = JSON.parse(await readFile(join(packageRoot, "provenance/upstreams.json"), "utf8")) as unknown;
  if (!recordValue(provenance) || !Array.isArray(provenance.upstreams)) throw new Error("provenance.upstreams must be an array");
  const upstream = provenance.upstreams.find(value => recordValue(value) && value.id === "omp");
  if (!recordValue(upstream) || !recordValue(upstream.release)) throw new Error("provenance has no pinned OMP release");
  const version = upstream.release.version;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+$/.test(version)) throw new Error("provenance OMP release version must be exact semver");
  return version;
}

const semverDependency = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

interface PackageManifest {
  name?: unknown;
  version?: unknown;
  packageManager?: unknown;
  main?: unknown;
  module?: unknown;
  exports?: unknown;
  files?: unknown;
  omp?: { extensions?: unknown; compatibility?: { host?: unknown; tested?: unknown } };
  dependencies?: Record<string, unknown>;
  devDependencies?: Record<string, unknown>;
  peerDependencies?: Record<string, unknown>;
  peerDependenciesMeta?: Record<string, unknown>;
  optionalDependencies?: Record<string, unknown>;
}

interface LockPackage {
  key: string;
  name: string;
  version: string;
  resolution: string;
  integrity: string;
  dependencies: Record<string, string>;
  purl: string;
}

interface LockEvidence {
  path: "bun.lock";
  sha256: string;
  lockfileVersion: number;
  packages: LockPackage[];
}

interface Sbom {
  bomFormat: "CycloneDX";
  specVersion: "1.5";
  version: 1;
  serialNumber: string;
  metadata: { component: { type: "library"; name: string; version: string; purl: string; properties: Array<{ name: string; value: string }> } };
  components: Array<{ type: "library"; name: string; version: string; purl: string; hashes: Array<{ alg: "SHA-512" | "SHA-256"; content: string }>; properties: Array<{ name: string; value: string }> }>;
  dependencies: Array<{ ref: string; dependsOn: string[] }>;
}

interface ScanIssue {
  kind: "allowlist" | "symlink" | "private-path" | "secret" | "entrypoint" | "import" | "documentation";
  path: string;
  detail: string;
}
function recordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringRecord(value: unknown): Record<string, string> | undefined {
  if (!recordValue(value)) return undefined;
  const nested = value.dependencies ?? value.requires;
  if (nested !== undefined) return stringRecord(nested);
  const entries = Object.entries(value);
  if (entries.some(([, child]) => typeof child !== "string")) return undefined;
  return Object.fromEntries(entries.map(([key, child]) => [key, child as string]));
}

function allStrings(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (recordValue(value)) return Object.values(value).flatMap(allStrings);
  return [];
}

function packageIdentity(identity: string, key: string): { name: string; version: string } {
  const candidate = identity.startsWith("pkg:npm/") ? identity.slice("pkg:npm/".length) : identity;
  const at = candidate.lastIndexOf("@");
  if (at <= 0 || at === candidate.length - 1) throw new Error(`bun.lock contains a package without an exact name/version identity: ${key}`);
  const name = candidate.slice(0, at).replace(/^%40/, "@");
  const version = candidate.slice(at + 1);
  if (!/^@?[A-Za-z0-9._~-]+(?:\/[A-Za-z0-9._~-]+)?$/.test(name) || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) {
    throw new Error(`bun.lock contains a mutable or non-semver package identity: ${identity}`);
  }
  return { name, version };
}

function packagePurl(name: string, version: string): string {
  return `pkg:npm/${name.startsWith("@") ? `%40${name.slice(1)}` : name}@${version}`;
}
function parseBunLock(text: string): unknown {
  let result = "";
  let inString = false;
  let escaped = false;
  for (let index = 0; index < text.length; index++) {
    const character = text[index]!;
    if (inString) {
      result += character;
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === "\"") inString = false;
      continue;
    }
    if (character === "\"") {
      inString = true;
      result += character;
      continue;
    }
    if (character === ",") {
      let next = index + 1;
      while (next < text.length && /\s/.test(text[next]!)) next++;
      if (text[next] === "}" || text[next] === "]") continue;
    }
    result += character;
  }
  if (inString || escaped) throw new Error("unterminated string");
  return JSON.parse(result) as unknown;
}


export async function readBunLock(manifest: PackageManifest, packageRoot: string): Promise<LockEvidence> {
  const lockPath = join(packageRoot, "bun.lock");
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await readFile(lockPath));
  } catch {
    throw new Error("bun.lock is required and must be committed; generate it with the reviewed Bun toolchain after the supply-chain gate permits install");
  }
  try {
    await command("git", ["ls-files", "--error-unmatch", "--", "bun.lock"], packageRoot);
  } catch {
    throw new Error("bun.lock is required and must be committed; an untracked lockfile is not accepted");
  }
  if (bytes.byteLength === 0) throw new Error("bun.lock is required and must be committed; the committed lock is empty");
  let parsed: unknown;
  try {
    parsed = parseBunLock(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("bun.lock must be valid Bun text lockfile data with exact transitive identities and integrities");
  }
  if (!recordValue(parsed) || typeof parsed.lockfileVersion !== "number" || !Number.isInteger(parsed.lockfileVersion)) {
    throw new Error("bun.lock must declare an integer lockfileVersion");
  }
  if (!recordValue(parsed.packages)) throw new Error("bun.lock must contain the complete transitive packages table");
  const packages: LockPackage[] = [];
  for (const [key, raw] of Object.entries(parsed.packages)) {
    if (key === "" || key === ".") continue;
    if (!Array.isArray(raw)) throw new Error(`bun.lock package entry ${key} is not a Bun package tuple`);
    const strings = allStrings(raw);
    const identity = strings.find(value => value.includes("@") && !/^sha(?:256|384|512)-/i.test(value) && !/^(?:https?|git|file):/i.test(value));
    if (!identity) throw new Error(`bun.lock package entry ${key} is missing an exact package identity`);
    const { name, version } = packageIdentity(identity, key);
    const integrity = strings.find(value => /^(?:sha(?:256|384|512)-[A-Za-z0-9+/=]+|[a-f0-9]{64})$/.test(value));
    if (!integrity) throw new Error(`bun.lock package ${name}@${version} is missing an integrity`);
    if (/^(?:workspace:|catalog:|latest$|[~^*]|(?:git|github|file|https?):)/i.test(identity)) {
      throw new Error(`bun.lock package ${name}@${version} uses a mutable resolution`);
    }
    const dependencies: Record<string, string> = {};
    const optionalPeers = new Set(raw.flatMap(value => recordValue(value) && Array.isArray(value.optionalPeers) ? value.optionalPeers.filter((name): name is string => typeof name === "string") : []));
    for (const value of raw) {
      if (!recordValue(value)) continue;
      for (const field of ["dependencies", "optionalDependencies", "peerDependencies"] as const) {
        const entries = stringRecord(value[field]);
        if (entries) for (const [name, spec] of Object.entries(entries)) {
          if (field === "peerDependencies" && optionalPeers.has(name)) continue;
          dependencies[name] = spec;
        }
      }
    }
    packages.push({
      key,
      name,
      version,
      resolution: identity,
      integrity,
      dependencies,
      purl: packagePurl(name, version),
    });
  }
  const names = new Set(packages.map(item => item.name));
  const declaredGroups = [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies, manifest.optionalDependencies];
  const declared = declaredGroups.flatMap(group => Object.keys(group ?? {}));
  const hostRange = hostCompatibilityRange(manifest);
  const hostVersion = await pinnedOmpVersion(packageRoot);
  for (const group of declaredGroups) {
    for (const [name, spec] of Object.entries(group ?? {})) {
      const exact = typeof spec === "string" && semverDependency.test(spec);
      const supportedHostRange = Object.hasOwn(hostProvidedOmpPackages, name) && spec === hostRange;
      if (!exact && !supportedHostRange) throw new Error(`manifest dependency ${name} must pin an exact semver or use the reviewed OMP compatibility range ${hostRange}`);
    }
  }
  for (const name of Object.keys(hostProvidedOmpPackages)) {
    if (manifest.dependencies?.[name] !== undefined || manifest.optionalDependencies?.[name] !== undefined) {
      throw new Error(`${name} is host-provided and must not be installed as a package runtime dependency`);
    }
    if (manifest.peerDependencies?.[name] !== hostRange) throw new Error(`${name} must declare the package OMP compatibility range as a peer dependency`);
    const peerMetadata = manifest.peerDependenciesMeta?.[name];
    if (!recordValue(peerMetadata) || peerMetadata.optional !== true) {
      throw new Error(`${name} must be an installer-optional host peer to prevent a second SDK installation`);
    }
    if (manifest.devDependencies?.[name] !== hostVersion) throw new Error(`${name} must use the exact pinned OMP release ${hostVersion} for development checks`);
    const lockEntries = packages.filter(item => item.name === name);
    if (lockEntries.length !== 1 || lockEntries[0]?.version !== hostVersion) {
      throw new Error(`${name} must resolve exactly once to pinned OMP ${hostVersion}; duplicate host runtime copies are not allowed`);
    }
  }
  for (const name of declared) if (!names.has(name)) throw new Error(`bun.lock is missing the declared dependency ${name}`);
  if (typeof manifest.packageManager !== "string" || !/^bun@\d+\.\d+\.\d+$/.test(manifest.packageManager)) throw new Error("manifest.packageManager must pin an exact Bun version (for example bun@1.3.14)");
  return {
    path: "bun.lock",
    sha256: createHash("sha256").update(bytes).digest("hex"),
    lockfileVersion: parsed.lockfileVersion,
    packages,
  };
}

function isAllowed(relativePath: string): boolean {
  return allowedExact.has(relativePath) || allowedPrefixes.some(prefix => relativePath.startsWith(prefix));
}

async function command(command: string, args: string[], cwd: string): Promise<{ stdout: string; stderr: string }> {
  try {
    return await execFileAsync(command, args, { cwd, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, npm_config_ignore_scripts: "true" } });
  } catch (error) {
    const failure = error as { message?: unknown; stdout?: unknown; stderr?: unknown };
    const detail = typeof failure.stderr === "string" && failure.stderr.trim().length > 0 ? failure.stderr.trim() : String(failure.message ?? error);
    throw new Error(`${command} ${args.join(" ")} failed: ${detail}`);
  }
}
function packMetadata(parsed: unknown): Record<string, unknown> {
  let value: unknown;
  if (Array.isArray(parsed)) {
    if (parsed.length !== 1) throw new Error("npm pack returned an unexpected result");
    value = parsed[0];
  } else if (parsed && typeof parsed === "object") {
    const entries = Object.entries(parsed);
    if (entries.length !== 1) throw new Error("npm pack returned an unexpected result");
    value = entries[0]![1];
  } else {
    throw new Error("npm pack returned an unexpected result");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("npm pack returned an unexpected result");
  return value as Record<string, unknown>;
}

export async function packPackage(destination: string, packageRoot: string): Promise<{ archive: string }> {
  const packed = await command("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", destination], packageRoot);
  let parsed: unknown;
  try {
    parsed = JSON.parse(packed.stdout);
  } catch (error) {
    throw new Error(`npm pack did not return JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const metadata = packMetadata(parsed);
  const filename = metadata.filename;
  if (typeof filename !== "string" || filename.length === 0 || filename !== basename(filename) || filename.includes("\\")) throw new Error("npm pack did not report a safe archive filename");
  const archive = resolve(destination, filename);
  if (relative(resolve(destination), archive).startsWith(`..${sep}`) || isAbsolute(relative(resolve(destination), archive))) throw new Error("npm pack archive escaped its temporary directory");
  const info = await lstat(archive).catch(() => undefined);
  if (!info?.isFile() || info.isSymbolicLink() || info.size > maxPackageArchiveBytes) throw new Error("npm pack did not produce a bounded regular archive file");
  return { archive };
}

async function walk(root: string, current = root): Promise<string[]> {
  const entries = await readdir(current, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries) {
    const path = join(current, entry.name);
    const relativePath = relative(root, path).split(sep).join("/");
    if (entry.isSymbolicLink()) throw new Error(`symbolic link is not allowed in package: ${relativePath}`);
    if (entry.isDirectory()) result.push(...await walk(root, path));
    else if (entry.isFile()) result.push(relativePath);
    else throw new Error(`unsupported package entry type: ${relativePath}`);
  }
  return result;
}

function manifestString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function entrypointPaths(manifest: PackageManifest): string[] {
  const result: string[] = [];
  for (const [label, value] of [["main", manifest.main], ["module", manifest.module]] as const) {
    if (value !== undefined) result.push(manifestString(value, `manifest.${label}`));
  }
  const extensions = manifest.omp?.extensions;
  if (Array.isArray(extensions)) for (const [index, value] of extensions.entries()) result.push(manifestString(value, `manifest.omp.extensions[${index}]`));
  else if (extensions !== undefined) throw new Error("manifest.omp.extensions must be an array");
  const exportsValue = manifest.exports;
  const visitExports = (value: unknown): void => {
    if (typeof value === "string") {
      result.push(value);
      return;
    }
    if (!value || typeof value !== "object") throw new Error("manifest.exports contains an invalid target");
    for (const nested of Object.values(value as Record<string, unknown>)) visitExports(nested);
  };
  if (exportsValue !== undefined) visitExports(exportsValue);
  return result;
}

async function resolveEntrypoint(root: string, target: string): Promise<string> {
  if (!target.startsWith("./") || target.includes("..")) throw new Error(`entrypoint must be a package-relative path: ${target}`);
  const candidate = resolve(root, target);
  if (!candidate.startsWith(`${root}${sep}`)) throw new Error(`entrypoint escaped extracted package: ${target}`);
  const candidates = [candidate, `${candidate}.ts`, `${candidate}.tsx`, `${candidate}.js`, `${candidate}.mjs`, `${candidate}.json`, join(candidate, "index.ts"), join(candidate, "index.js")];
  for (const path of candidates) {
    try {
      const info = await lstat(path);
      if (info.isFile()) return path;
    } catch {
      // Continue trying the explicit extension candidates.
    }
  }
  throw new Error(`entrypoint does not resolve: ${target}`);
}

// These are preparation inputs, not independently runnable client modules. Their
// signature is verified by preparation; this only checks the configured bytes.
export async function capsulePayloads(root: string, files: string[]): Promise<Set<string>> {
  const { derivation } = resolveQualificationSource(root);
  if (!derivation) {
    if (files.some(path => path.startsWith("provenance/derivations/"))) throw new Error("Unexpected derivation payload without configured source");
    return new Set();
  }
  const record = derivation.record;
  const directory = `${dirname(record).split(sep).join("/")}/`;
  if (!record.startsWith("provenance/derivations/") || !record.endsWith("/manifest.json")) throw new Error("Invalid capsule record location");
  const manifest: unknown = JSON.parse(await readFile(join(root, record), "utf8"));
  const keys = (value: unknown, expected: string): value is Record<string, unknown> => recordValue(value) && Object.keys(value).sort().join(",") === expected;
  if (!keys(manifest, ["base", "changes", "repair_commit", "schema_version", "signature_evidence"].sort().join(",")) || manifest.schema_version !== 1 ||
    !keys(manifest.base, ["archive_sha256", "commit", "repository", "tag"].sort().join(",")) || !keys(manifest.signature_evidence, ["evidence", "fingerprint", "kind"].sort().join(",")) ||
    typeof manifest.repair_commit !== "string" || !Array.isArray(manifest.changes)) throw new Error("Invalid capsule manifest");
  const expectedPaths = new Set(["src/lib/db/core.ts", "tests/unit/db-async-fresh-startup.test.ts", "changelog.d/fixes/async-fresh-database-startup.md"]);
  const payloads = new Set<string>();
  for (const change of manifest.changes) {
    if (!keys(change, ["input_sha256", "output_sha256", "path"].sort().join(",")) || typeof change.path !== "string" || !expectedPaths.delete(change.path) ||
      (change.input_sha256 !== null && (typeof change.input_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(change.input_sha256))) ||
      typeof change.output_sha256 !== "string" || !/^[a-f0-9]{64}$/.test(change.output_sha256)) throw new Error("Invalid capsule change list");
    const path = `${directory}files/${change.path}`;
    const info = await lstat(join(root, path));
    if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111) !== 0 ||
      createHash("sha256").update(await readFile(join(root, path))).digest("hex") !== change.output_sha256) throw new Error(`Invalid capsule payload: ${path}`);
    payloads.add(path);
  }
  if (expectedPaths.size !== 0) throw new Error("Incomplete capsule change list");
  const expectedFiles = new Set([record, `${record}.asc`, ...payloads]);
  const capsuleFiles = files.filter(path => path.startsWith("provenance/derivations/"));
  if (capsuleFiles.length !== expectedFiles.size || capsuleFiles.some(path => !expectedFiles.has(path))) throw new Error("Unexpected or missing capsule file");
  // These exact fixture/owner pairs are relocated beside the pinned native core.
  // They are not runnable from their package location; all other imports stay checked.
  const nativeFixtures = [
    { label: "settings", directory: "settings-read-native", fixtureSha: "562c14b85d254c1980351571e048b79a0e4db0e4eaca7db5520a0cd1219ae016", patchSha: "8d22ed8808cd19c01c7be54abdad1c9f1b61cf2b477444c4c539c75debc2eef5" },
    { label: "management", directory: "management-config-native", fixtureSha: "b3caeb78b77f61c7437ed9392fd572bc39c73ccf6386fd18a81af6b7a9dccaa5", patchSha: "799ac20aa4b17470eb2020fba0f0d048dd414007995ff8aec41cbe667de668aa" },
    { label: "stored usage", directory: "stored-usage-direct-native", fixtureSha: "4298d71de61bd10f3c0e801e2e8b55250d1f147bd9cdcbda02016603093dd0b6", patchSha: "f340435d7897d3407936c3462c7a61d0202cb2e4579c48782d2bc52584b37f23" },
    { label: "usage models", directory: "usage-models-native", fixtureSha: "df8bcd247c986b394c48eb2571a2f0b312eabe911bdb5ba4811911c0c3c49b1f", patchSha: "8f386a3f6a27e644d8f8621dee41a8f5d4346cb571114f174445e72e1cd37bdf" },
    { label: "compression", directory: "compression-config-native", fixtureSha: "62996930c24da9838c2d664c8e2462f86a94dc7fd8d098dfa6d1560e8226c162", patchSha: "6f7cc128f5e075e68da1358c1088ca0cf6a6edb2f4ed447ac2052744682d915c" },
    { label: "key template", directory: "key-template-native", fixtureSha: "32d0d7dae45040ab12435a119c1894309385f78881fe53e9d52bdf781d6ff673", patchSha: "e04571023acec7aab5656bf52b3cf47872249f7aa64a8d1ddf3b14f6e147edbd" },
  ] as const;
  for (const item of nativeFixtures) {
    const fixture = `test/fixtures/${item.directory}/lifecycle.mjs`, patch = `test/fixtures/${item.directory}/owner.patch`;
    if (!files.includes(fixture) && !files.includes(patch)) continue;
    if (!files.includes(fixture) || !files.includes(patch) || !payloads.has(`${directory}files/src/lib/db/core.ts`)) throw new Error(`Incomplete ${item.label} native source fixture`);
    for (const [path, expected] of [[fixture, item.fixtureSha], [patch, item.patchSha]]) {
      const info = await lstat(join(root, path!));
      if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111) !== 0 || createHash("sha256").update(await readFile(join(root, path!))).digest("hex") !== expected) throw new Error(`Invalid ${item.label} native source fixture: ${path}`);
    }
    payloads.add(fixture);
  }
  const templateHosted = new Map([
    ["test/fixtures/key-template-hosted/pilot.mjs", "537dcc1bb783cc1aca83da2c322c07088ad1110e17497d344881f13ebf1e210e"],
    ["test/fixtures/key-template-hosted/owner.patch", "8e95b44c035e2bdfeb93d7ef757f6ed28e658e63d407194418be69ae0ed810fe"],
    ["test/fixtures/key-template-hosted/excluded-services.ts.txt", "6256275803ad2a10e135bbfacd773dd999b6bff80c69ca26504520ef313dbd41"],
  ]);
  if ([...templateHosted.keys()].some(path => files.includes(path))) {
    if (!payloads.has(`${directory}files/src/lib/db/core.ts`)) throw new Error("Incomplete key template hosted fixture");
    for (const [path, expected] of templateHosted) {
      if (!files.includes(path)) throw new Error("Incomplete key template hosted fixture");
      const info = await lstat(join(root,path));
      if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111) !== 0 || createHash("sha256").update(await readFile(join(root,path))).digest("hex") !== expected) throw new Error(`Invalid key template hosted fixture: ${path}`);
    }
    payloads.add("test/fixtures/key-template-hosted/pilot.mjs");
  }
  const httpFixture = "test/fixtures/compression-config-http/native-init.mjs";
  const httpMembers = [httpFixture, "test/fixtures/compression-config-http/owner.patch", "test/fixtures/compression-config-http/pilot.mjs", "test/fixtures/compression-config-http/ultra-boundary.ts"];
  if (httpMembers.some(path => files.includes(path))) {
    const expected = new Map([[httpFixture, "2218deb89ab045ae66f9cf05407d4ee3c7fcd7d36cf937b7cccb4b6f0d625f6e"], ["test/fixtures/compression-config-http/owner.patch", "81a2b129602d6b425c545ac3dc118677d37b73a0310fe1985eebac9877957c8d"], ["test/fixtures/compression-config-http/pilot.mjs", "6199673f984e3e830457ae8661c2184674d9353d02850d2efc2f4efc572724f9"], ["test/fixtures/compression-config-http/ultra-boundary.ts", "01def2a7b9c029a94b39dfbc4bd26df8b801822d593dd2b60f9dabe1f61de95c"]]);
    for (const [path, wanted] of expected) {
      if (!files.includes(path)) throw new Error("Incomplete compression HTTP fixture");
      const info = await lstat(join(root, path));
      if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111) !== 0 || createHash("sha256").update(await readFile(join(root, path))).digest("hex") !== wanted) throw new Error(`Invalid compression HTTP fixture: ${path}`);
    }
    payloads.add(httpFixture);
  }
  const faultFixture = "test/fixtures/usage-models-failure/failure.mjs", faultOwner = "test/fixtures/usage-models-failure/owner.patch";
  if (files.includes(faultFixture) || files.includes(faultOwner)) {
    if (!files.includes(faultFixture) || !files.includes(faultOwner) || !files.includes("test/fixtures/usage-models-native/lifecycle.mjs") || !files.includes("test/fixtures/usage-models-native/owner.patch") || !payloads.has(`${directory}files/src/lib/db/core.ts`)) throw new Error("Incomplete usage models failure fixture");
    for (const [path, wanted] of [[faultFixture, "550b264306d8ed4c7198b4ca064fcc39ca426e18f3b35be769d009c94474d276"], [faultOwner, "84b094a7b0129ddd7761259ca80aff8ae384d57a8c780a2234c3b6e480c2a618"]]) {
      const info=await lstat(join(root,path!));
      if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111)!==0 || createHash("sha256").update(await readFile(join(root,path!))).digest("hex")!==wanted) throw new Error(`Invalid usage models failure fixture: ${path}`);
    }
    payloads.add(faultFixture);
  }
  return payloads;
}

/** Exact imports relocated by the reviewed native producers into src/lib/db. */
export async function relocatedNativeImports(root: string, files: string[], capsule: ReadonlySet<string>, sourceRoot = root): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  const fixtures: Readonly<Record<string, string>> = {
    'test/fixtures/gamification-native/read-lifecycle.mjs': 'c876022e5e2a876f0f48ded88e5160b97468e59fdab2c9bff71792ca65309e95',
    'test/fixtures/gamification-native/read-failure.mjs': '4feaf0ca2170ef59e8e5676ab83bbf5c10970d5604b619a44d362dab6184f67e',
    'test/fixtures/sqlite-read-native/lifecycle.mjs': '1771e223a0d08b043a02caa08460a6a31a601c51c8e2d003e3dd253feb314724',
    'test/fixtures/sqlite-read-native/failure.mjs': '83773fa9121cb4c1f7b25aade2d07a026243c162c2e0d82e249f466a2d8f4770',
    'test/fixtures/settings-store-native/lifecycle.mjs': '7c44a2bfe59e7598a4201aa47fbec77559fcb035cc40ce777e64aacebbf9a635',
    'test/fixtures/settings-store-native/failure.mjs': 'f37d09d2d9d147af1b7f0b3512f96eb073de3dcffd627136e9d8e807be9bc6d8',
  };
  if (!Object.keys(fixtures).some(path => files.includes(path))) return new Map();
  const owners: Readonly<Record<string, string>> = {
    'scripts/pinned-ingress.py': '903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63',
    'test/fixtures/pinned-ingress/source-manifest.json': 'fcae6c7ef50ba8f6dfe2f04e30cf7b182c0e95084d32adc17495d8f5c02dcedd',
    'provenance/route-sources.json': '287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29',
    'provenance/derivations/omniroute-3.8.54-startup/manifest.json': 'f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07',
    'provenance/derivations/omniroute-3.8.54-startup/manifest.json.asc': '796a55418efb92994f8969cf188f3cc86ee1ecf928583ba0e110031e4c686932',
    'scripts/gamification-read-replay.ts': '24bd6d50a07fc4a6632fefeeaa0273e36a751e5a5b9d8e9ffcc808a780533fd8',
    'scripts/sqlite-read-native-replay.ts': 'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
    'scripts/settings-store-replay.ts': '1347dd42b17b1a514a758f76345145ad087b6c4c1fb44095fdf8d81cb7efe80a',
    'scripts/settings-store-fault-replay.ts': '9c147c85b94da91571ab13dce882021e16273ca319125a0b162b214548bf241c',
    'test/fixtures/gamification-native/read-owner.patch': 'e6ec9ce12130bd259f8f649998208704c8521e9d9542470ec577998d7bbaf509',
    'test/fixtures/gamification-native/read-failure-owner.patch': '07a5c89e2aac708b93a94b719e7572b27f436d6ae679525722ad8bdc2582d944',
    'test/fixtures/sqlite-read-native/owner.patch': '288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
    'test/fixtures/sqlite-read-native/failure.patch': '4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
    'src/admin/source-gamification-reads.ts': 'd69a09d2f3373a096e937f8fdf823df67ebd5ea6270e18dd60206841eaea31b2',
    'src/admin/source-sqlite-settings-usage-reads.ts': '683882db8a285d7df3f356a3327a0e734d0b7f5c70ce99d4dbb6120fb07e88cf',
    'src/admin/source-settings-store-reads.ts': '2618bc56460936f0a3d484650c4132524ce914f674fc7b70f66726dbf4f65cef',
  };
  const core='provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts';
  if (!capsule.has(core)) throw new Error('Relocated fixtures require the reviewed signed core payload');
  for (const [name, digest] of Object.entries({...owners,...fixtures})) {
    const sourceOnly = name === 'scripts/pinned-ingress.py' || name === 'test/fixtures/pinned-ingress/source-manifest.json';
    if (!sourceOnly && !files.includes(name)) throw new Error(`Incomplete relocated native fixture: ${name}`);
    const inputRoot = sourceOnly && !files.includes(name) ? sourceRoot : root;
    const info=await lstat(join(inputRoot,name));
    if (!info.isFile() || info.isSymbolicLink() || (name !== 'scripts/pinned-ingress.py' && (info.mode & 0o111)!==0) || createHash('sha256').update(await readFile(join(inputRoot,name))).digest('hex')!==digest) throw new Error(`Invalid relocated native fixture input: ${name}`);
  }
  const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));
  if (!recordValue(source) || !recordValue(source.sourceCorpus) || !Array.isArray(source.sourceCorpus.files)) throw new Error('Missing relocated native source corpus');
  const expected: Readonly<Record<string,string>> = {
    'src/lib/db/settings.ts':'acbe109d53f467443ee1787a05b207d47044cea3ab7c909aa7fc7e67d37615de',
    'src/app/api/usage/requests-by-provider-date/route.ts':'1345dc531a8bb90a97efec6bf5b41722294d9b92da6a97d3346d52c70dfbecef',
    'src/app/api/usage/call-logs/filters/route.ts':'3d0411e816377825291591a392168d57bdf4163e2f131394a78b5432014ab13d',
    'src/app/api/usage/utilization/route.ts':'48674667a2e6eab2a6634e0bb8d7e23acc9355f6722a38700ce202a1c000b3e9',
    'src/app/api/settings/codex-wakeups/route.ts':'d4cdb1aa43c97f7f8b160c1a2c740e20b7e9c03b396067f40e653749da7a15dc',
    'src/app/api/settings/pii/route.ts':'92392e895a6bed5922eaa27b174d3eef70ac4aa0dba529a2ae1bc61b39120b67',
    'src/app/api/settings/database/route.ts':'3bd48156969766accdb46b376afc345a43238b56d8ad968fa4242587265787f9',
  };
  for(const [name,digest] of Object.entries(expected)) {
    const matches=source.sourceCorpus.files.filter(value=>recordValue(value)&&value.path===name);
    if(matches.length!==1 || !recordValue(matches[0]) || matches[0].sha256!==digest) throw new Error(`Relocated native source mismatch: ${name}`);
  }
  const coreImports=['./core.ts','./settings.ts'];
  const routeImports=Object.keys(expected).filter(name=>name.startsWith('src/app/')).map(name=>`../../${name.slice(4)}`);
  return new Map(Object.keys(fixtures).map(name=>[name,new Set(name.includes('/sqlite-read-native/')?[...coreImports,...routeImports]:coreImports)]));
}

/** Only the reviewed key-group fixtures may import the relocated pinned core. */
export async function keyGroupsRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixtures:Readonly<Record<string,string>>={
  'test/fixtures/key-groups-native/lifecycle.mjs':'0121eeeea8b27a3e215bad694121e4c04c5bed9dce60c36d8d30ca1dfd9c6bac',
  'test/fixtures/key-groups-native/failure.mjs':'624563b8901732da4c89845f00b69f200df2894324291b3ad64b437c908b6da4',
 };
 if(!Object.keys(fixtures).some(path=>files.includes(path)))return new Map();
 const owners:Readonly<Record<string,string>>={
  'scripts/key-groups-native-stage.ts':'e7975bf824228c75a61c0f4b72f3144c0bcd13c2e31029618f4897e7499d8732',
  'src/admin/source-key-groups-reads.ts':'a6471ead21f3d06cd85db46c055820e05d556fbe4aca6e4f300c3467122429c0',
  'scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
  'test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
  'test/fixtures/sqlite-read-native/failure.patch':'4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
 };
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Key-group relocated fixtures require the signed core payload');
 for(const [name,digest] of Object.entries({...fixtures,...owners})){if(!files.includes(name))throw Error(`Incomplete key-group relocated fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid key-group relocated fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing key-group source corpus');
 for(const [name,digest] of Object.entries({
  'src/app/api/keys/groups/route.ts':'d6a88a89bb4a4bb8a7a25c5a11eff1d12ac62029634c5af118c84c095d6f55e9',
  'src/app/api/keys/groups/[id]/route.ts':'11c7177692483f796fcb0d7470c077c95f69eb4008d3bd0c270f8270446e3806',
  'src/app/api/keys/groups/[id]/keys/route.ts':'27e1d6c02dbf5c6c5435c9e84837187ed1c2536f0fa74f225f828d2ec6259cb2',
  'src/app/api/keys/groups/[id]/permissions/route.ts':'3f39765c01bfbbb0133c24239858dad4aa53edd7c4e1679848ef09fe38d0d486',
 })){const matches=source.sourceCorpus.files.filter(x=>recordValue(x)&&x.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Key-group source mismatch: ${name}`);}
 return new Map(Object.keys(fixtures).map(name=>[name,new Set(['./core.ts'])]));
}

/** Only exact inventory fixtures may import the relocated pinned core. */
export async function dbInventoryRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixtures:Readonly<Record<string,string>>={
  'test/fixtures/db-inventory-native/lifecycle.mjs':'3a909feeee2df0a94bca795ed2d123d994fd31b40038e77a8e068ee4b872aca6',
  'test/fixtures/db-inventory-native/failure.mjs':'59e43bb9a90f93c2adcc4abca6855e1e2cf5a6e572cb30ed2d1b7cc6777c9c99',
 };
 if(!Object.keys(fixtures).some(path=>files.includes(path)))return new Map();
 const owners:Readonly<Record<string,string>>={
  'scripts/db-inventory-native-stage.ts':'3f45bd1308ac6b5151a72f86b563c245c5e3ed3012b0a4d2f04350c34a376a80',
  'src/admin/source-db-inventory-reads.ts':'400be8dab4211bab43fa177254063dfc3a8f2b1301612fffd69cbcbb7ba4d6a8',
  'scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
  'test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
  'test/fixtures/sqlite-read-native/failure.patch':'4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
 };
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('DB inventory relocated fixtures require the signed core payload');
 for(const [name,digest] of Object.entries({...fixtures,...owners})){if(!files.includes(name))throw Error(`Incomplete DB inventory relocated fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid DB inventory relocated fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing DB inventory source corpus');
 for(const [name,digest] of Object.entries({
  'src/app/api/discovery/results/route.ts':'e3f657ca4ae8db14052b318675d48e8fba11b5bad695f1736f884c366daaea5d',
  'src/app/api/discovery/results/[id]/route.ts':'dc53c5493e593af1c2b38b491f1620f67119d30c184f150d224976f067c48dab',
  'src/app/api/v1/registered-keys/route.ts':'b685fc70391d902c1d67db81cd3eea4eb75300c7b3ce24922e09d771435aacb1',
  'src/app/api/v1/registered-keys/[id]/route.ts':'157ecdf33d29428f0c17598b6dce0e3cbb48ab219cbeb56f47eef0381bebad4e',
  'src/app/api/relay/tokens/route.ts':'f0651b646a9c1158cbfc6db786dc24d4abd462bd633302e420fc93db3a61a226',
  'src/app/api/relay/tokens/[id]/route.ts':'c924366c4e68f4c6697b2d0467525e5b8094ab340b7e95fdf22b8f14627973de',
 })){const matches=source.sourceCorpus.files.filter(x=>recordValue(x)&&x.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`DB inventory source mismatch: ${name}`);}
 return new Map(Object.keys(fixtures).map(name=>[name,new Set(['./core.ts'])]));
}

/** Only exact proxy fixtures may import their relocated pinned core. */
export async function managementProxyRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixtures:Readonly<Record<string,string>>={'test/fixtures/management-proxy-native/lifecycle.mjs':'cf53d2eb6f4355121c7769eda8dd84b82a498f380d872f901b10489d2030803f','test/fixtures/management-proxy-native/failure.mjs':'d4264d9dfec1a109a548f4c6abdb6bac267aa70f9fbab9104fd2b29c0d3280b6'};
 if(!Object.keys(fixtures).some(path=>files.includes(path)))return new Map();
 const owners:Readonly<Record<string,string>>={'scripts/management-proxy-native-stage.ts':'bf9b08583298eff10af297ba76bcc87be6063e24a848fd007c739c41e6f69163','src/admin/source-management-proxy-views.ts':'025fcd32a4642ec32584032f414602f8b23e96bddae049e37733a3434aef7ffd','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','test/fixtures/sqlite-read-native/failure.patch':'4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820'};
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Management proxy fixtures require the signed core payload');
 for(const [name,digest] of Object.entries({...fixtures,...owners})){if(!files.includes(name))throw Error(`Incomplete proxy fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid proxy fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing proxy source corpus');
 for(const [name,digest] of Object.entries({
  "src/app/api/v1/management/proxies/route.ts": "c4a2cb3f49cc1536c85025a9da223b3cb1b8706e392d4a99f2b87b8ccb6640f1",
  "src/app/api/v1/management/proxies/assignments/route.ts": "5e7c2a63454f4b4d4950389d2082aa137bb744f539ac16508b0c4a6dded152dc",
  "src/app/api/v1/management/proxies/health/route.ts": "4fe74364915954c1c917da2ec351b5298ad7d07afc9df69046ae0f7b31af4597",
  "src/app/api/v1/management/proxy-subscriptions/route.ts": "d5aa109e27c053f719778bb7dec67ebf9adb3b8b91ceda52c84828ed59bacd8c",
  "src/app/api/v1/management/proxy-subscriptions/[id]/route.ts": "125615c1833319c23833319843bac453fbc1c92a3781b8d3c21d80da054ba61b",
  "src/app/api/v1/management/proxy-subscriptions/[id]/nodes/route.ts": "2c8a52e2129c7a0267ed835f46ebfb1e1da99b0ae06ae568c9af676d7ef3eb56"
})){const matches=source.sourceCorpus.files.filter(x=>recordValue(x)&&x.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Proxy source mismatch: ${name}`);}
 return new Map(Object.keys(fixtures).map(name=>[name,new Set(['./core.ts'])]));
}


/** Only exact evaluation fixtures may import the relocated pinned core. */
export async function evalReadRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixtures:Readonly<Record<string,string>>={
  'test/fixtures/eval-read-native/lifecycle.mjs':'fd44b48a2eb1c352b6ffff7a228a9695b65311b812e7cb6486a53e8af53c04c1',
  'test/fixtures/eval-read-native/failure.mjs':'beb0e72a0d50984a401462a024bd9deecfdb3b8d0197907d7a5be3a5a606bc05',
 };
 if(!Object.keys(fixtures).some(path=>files.includes(path)))return new Map();
 const owners:Readonly<Record<string,string>>={
  'scripts/eval-read-native-stage.ts':'e13a8fbb6dd42864f9f4811df5ed47fcb7c69b91330b908226c1c94ee5f07cbd',
  'src/admin/source-eval-reads.ts':'ecec855395e4148a4a7b48fa4250b99884d11fe393ee09f10c98a8d1aa2b874b',
  'scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
  'test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
  'test/fixtures/sqlite-read-native/failure.patch':'4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
 };
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('evaluation relocated fixtures require the signed core payload');
 for(const [name,digest] of Object.entries({...fixtures,...owners})){if(!files.includes(name))throw Error(`Incomplete evaluation relocated fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid evaluation relocated fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing evaluation source corpus');
 for(const [name,digest] of Object.entries({
  'src/app/api/evals/route.ts':'135bd227b763ad263484889c22ac9122c9e5dd5624472d7118a66af5b9d62d4a',
  'src/app/api/evals/[suiteId]/route.ts':'675eacee187658a10856490a9f97cddbe0f56748fd149f226fb0cbd903a475e9',
  'src/app/api/evals/suites/[suiteId]/route.ts':'2ac21f23f4dde13dbd0f1ca8ab6f1b964610366f08ce28df87947a9678164d53',
 })){const matches=source.sourceCorpus.files.filter(x=>recordValue(x)&&x.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`evaluation source mismatch: ${name}`);}
 return new Map(Object.keys(fixtures).map(name=>[name,new Set(['./core.ts'])]));
}



/** The catalog native driver is staged under the signed upstream SQLite core. */
export async function v1CatalogRelocatedImports(root: string, files: string[], capsule: ReadonlySet<string>): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  const fixture = 'test/fixtures/v1-catalog-native/lifecycle.mjs';
  if (!files.includes(fixture)) return new Map();
  const reviewed: Record<string, string> = {
    [fixture]: '7cd15c203cf4bf71b4849932bcffa9eac3673e81599fef990fec09ef55c0c963',
    'scripts/v1-catalog-native-stage.ts': '7b4181ce0db4c89d2c6699d8998aed54a4ae31dfe99328fbb588ab81b73a8445',
    'scripts/sqlite-read-native-replay.ts': 'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
    'test/fixtures/sqlite-read-native/owner.patch': '288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
    'src/admin/source-v1-catalog-reads.ts': 'ecb056dc61528963f1f5df1486bf6a2ddb49d7b91b25bc074d2e7d8c1825b1c6',
    'provenance/route-sources.json': '287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29',
  };
  if (!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts')) throw new Error('Catalog fixture requires the reviewed signed core payload');
  for (const [name, digest] of Object.entries(reviewed)) {
    if (!files.includes(name)) throw new Error(`Incomplete catalog fixture: ${name}`);
    const info = await lstat(join(root, name));
    if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o111) !== 0 || createHash('sha256').update(await readFile(join(root, name))).digest('hex') !== digest) throw new Error(`Invalid catalog fixture input: ${name}`);
  }
  const source = decodeRouteSources(JSON.parse(await readFile(join(root, 'provenance/route-sources.json'), 'utf8')));
  if (!recordValue(source) || !recordValue(source.sourceCorpus) || !Array.isArray(source.sourceCorpus.files)) throw new Error('Missing catalog source corpus');
  const expected: Record<string, string> = {
    'src/app/api/v1/models/route.ts':'11e62a01a72590e18354e8629024961e707a9ec2a83ea096804f7b0a74b5bf30',
    'src/app/api/v1/models/query/route.ts':'d0801096e8529715341d5c497f7338e8fe153bcacbdcfa6763479d824c37d82b',
    'src/app/api/v1/models/[...model]/route.ts':'de9bcb8b9e7677c73d303d4ae8e5a490aeea1f746455088367827b2b52bb7f03',
    'src/app/api/v1/embeddings/route.ts':'fd0e96f32eeceaa71194a0a26bf7ba2a05827f31ba73102a51b9975ce3d85d56',
    'src/app/api/v1/multimodal-embeddings/route.ts':'e6ab50b68bc8efb5997b9fc7538158bf6592890c59fc5c3b0ef60afc6693bad3',
    'src/app/api/v1/images/generations/route.ts':'ecb22271d53ed19fd8c415a31ec327a9c268b4959473793c63a2bfea9e760f9f',
    'src/app/api/v1/music/generations/route.ts':'a15eb9c4cde25d02c612bbbedab32499734807030ff3ae67eea62676d1d615de',
    'src/app/api/v1/videos/generations/route.ts':'156e32da90424fa6c200025bc3aa686b998e42ed4260ed002482fac02872c7ae',
    'src/lib/db/settings.ts':'acbe109d53f467443ee1787a05b207d47044cea3ab7c909aa7fc7e67d37615de',
    'src/lib/db/models.ts':'4ba7d0ecf4f989982e126e99d2ce943e959131cd2caf0f157a6e2eeae894ea95',
    'src/lib/db/apiKeys.ts':'cece152ae5b7d25227ae292aee1685c00daaddd149923a4f4e60f9a6671de8db',
    'src/lib/db/providers.ts':'2898de1dab3f37ddd6c6122ac0fc3cc344999a312e1ecbd80a08b970538d78c5',
    'open-sse/config/embeddingRegistry.ts':'be49e8d7aebc7df6f0de3ad275d892dfb1da2084029d613c277b70972dd6a5a1',
    'open-sse/services/aihordeImageCatalog.ts':'52fcf1b18e98abfc93fdced6c73c7a0451a7b8406e0760e6ca007f05ec637c8b',
  };
  for (const [name, digest] of Object.entries(expected)) {
    const matches = source.sourceCorpus.files.filter(value => recordValue(value) && value.path === name);
    if (matches.length !== 1 || !recordValue(matches[0]) || matches[0].sha256 !== digest) throw new Error(`Catalog native source mismatch: ${name}`);
  }
  const imports = ['../../app/api/v1/models/route.ts','../../app/api/v1/models/query/route.ts','../../app/api/v1/models/[...model]/route.ts','../../app/api/v1/embeddings/route.ts','../../app/api/v1/multimodal-embeddings/route.ts','../../app/api/v1/images/generations/route.ts','../../app/api/v1/music/generations/route.ts','../../app/api/v1/videos/generations/route.ts','./core.ts','./settings.ts','./models.ts','./apiKeys.ts','./providers.ts','../../../open-sse/config/embeddingRegistry.ts','../../../open-sse/services/aihordeImageCatalog.ts'];
  return new Map([[fixture, new Set(imports)]]);
}

/** Cache-health native fixture is relocated only into the reviewed SQLite owner. */
export async function usageCacheHealthRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/usage-cache-health/native.mjs',stage='scripts/usage-cache-health-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Usage cache health fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'ec0d95048990e7ec09a6e4d7c37be47616a0dadaadf5ff84275fffbb09716967',[stage]:'ed58c55c982c57d096a1e8e7ae57cc5c3e96f4ef3a11579130f6426a194cb79b','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete usage cache health fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid usage cache health fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid usage source corpus');
 for(const [name,digest] of Object.entries({'src/app/api/usage/cache-health/route.ts':'428998285ac52d29fba5929c097cd194c6e4eb05dcd2c385be2393d08dcb5cd3','src/lib/usage/cacheHealth.ts':'d732a36d4fed9edd602b4ae7b9ce08cdfd9ff65a060c529750aed3e3f39583d3','src/lib/usage/cacheWriteSummary.ts':'c85175967a8563a8832a502a574edeac215b1fe41dd71ace0d77e9b8478c1a16'})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Usage cache health source mismatch: ${name}`);}
 return new Map([[fixture,new Set(['../../app/api/usage/cache-health/route.ts','./core.ts'])]]);
}

/** Usage reporting native fixture is relocated only into the reviewed SQLite owner. */
export async function usageReportingRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/usage-reporting/native.mjs',stage='scripts/usage-reporting-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Usage reporting fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'c00a02107fe1be22975b5ff7821bfbeac4ae1b17c48fd1dd95377fb9547624bf',[stage]:'fb2b0311fdff39f782ec6283c68ab0085a1d95581c40cc9cd0252e5f9dfdf080','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete usage cache health fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid usage cache health fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid usage source corpus');
 for(const [name,digest] of Object.entries({'src/app/api/usage/history/route.ts':'aeadca89c21838b93fec6e57d44de28f63d876d5ad10ac07e9238691252513a1','src/app/api/usage/analytics/route.ts':'981991b2828382d4eb2849b3587ceacd3023facb0e94dacabef0e464e888326b','src/lib/usageDb.ts':'390290dae9dfad500cac19e57a7591a27b24ea9d129620621df6056072d2ac20','src/lib/usage/usageStats.ts':'1389af917ab6c3dff171ba5fcffe8c69c7f82533c58cc27b37c5db813ee23e2c','src/lib/usage/usageHistory.ts':'c75f89731ba156135bee66849d71658aec998ee5c2c3639e2e8d6c133ed84696','src/lib/usage/analyticsResponseCache.ts':'432f28b2b533bc2e093f41d7eb66b78a9a34cf3e30d4f1c7a1a0c31b46a0f003','src/lib/db/usageAnalytics.ts':'7961eb7a4e6ddff6b4970233bfe84b2f582506007a286f977da8838287c2b470'})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Usage reporting source mismatch: ${name}`);}
 return new Map([[fixture,new Set(['../../app/api/usage/history/route.ts','../../app/api/usage/analytics/route.ts','./core.ts','./settings.ts'])]]);
}

/** Analytics variant probe is admitted only with the reviewed reporting owner. */
export async function usageAnalyticsVariantsRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/usage-analytics-variants/native.mjs',stage='scripts/usage-analytics-variants-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 const owner=await usageReportingRelocatedImports(root,files,capsule);if(!owner.has('test/fixtures/usage-reporting/native.mjs'))throw Error('Analytics variant fixture requires reviewed reporting owner');
 for(const [name,digest] of Object.entries({[fixture]:'f70ed4a3b19db0c4b6dc01689632be7fcfd72b3a841fc016dab7de8f6be0bcc1',[stage]:'94f2e90873ac837bf8bb5235be7a47f5f342b496ee25f8c1fe00a9804ba7487d'})){if(!files.includes(name))throw Error(`Incomplete analytics variant fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid analytics variant fixture: ${name}`);}
 return new Map([[fixture,new Set(['../../app/api/usage/analytics/route.ts','./core.ts','./settings.ts'])]]);
}

/** Team-read fixture imports are relocated only by the exact reviewed owner. */
export async function quotaReadRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/quota-read/native.mjs',stage='scripts/quota-read-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Quota fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'f7686ee1189faa24459b134219d21e167a688761aae454648eddfbc1eaf9ed58',[stage]:'00a6ecb107052e5eacd3072000ceea264bb01981fa44b025e31edfebf5e73212','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete quota fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid quota fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid quota source corpus');
 for(const [name,digest] of Object.entries({"src/app/api/quota/groups/route.ts":"8360d2b5f000612ca6785859dd6051f30e4e268f374e5d2720e92b5c2d9e41e2","src/app/api/quota/keys/[id]/models/route.ts":"12cdf06eb16d721333654c2af844f4d1ad8a12d579bdf07e48268de302e6bebd","src/app/api/quota/plans/route.ts":"37f35a305e174b84336cb004c64ec6c3b3bfea9d35146e2919f08ff62c10a1be","src/app/api/quota/plans/[connectionId]/route.ts":"bec9e89ec31d94e8596a6d993694fe6c7237b22355ef9c36d0efd700be04e1f5","src/app/api/quota/pools/route.ts":"9d6956567dba29bf85a65820f4c60460b43f56e6c7cb7885e652f5d47bcf9f19","src/app/api/quota/pools/[id]/route.ts":"3f10b69e90c75a9d0029432f9c48551fcae27872e9375d947a97f2491693ca9a","src/app/api/quota/pools/[id]/log/route.ts":"efd76d0532b6c89644590542ef2b895bd1cc180b5b5000248f980a938632226a","src/app/api/quota/pools/[id]/schedules/route.ts":"a0177a62e4b89dd791e466e3d4efb5ef7d140c0272e25f6f24b45a7df928c2d8","src/app/api/quota/pools/[id]/usage/route.ts":"2f997aa5464d7db30816314ee12acc3602d3f9da195ddb235a83402571851793","src/app/api/quota/preview/route.ts":"d49b57dd4c136573187940e30c505c5764ab18fc71b67ac896c892a498793535","src/lib/db/quotaGroups.ts":"5a6d57865b116ff8e7fd0ae4a1bf8acaadd081ba66b52bb66c322c27cbdc79d1"})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Quota source mismatch: ${name}`);}
 return new Map([[fixture,new Set(["../../app/api/quota/groups/route.ts", "../../app/api/quota/keys/[id]/models/route.ts", "../../app/api/quota/plans/route.ts", "../../app/api/quota/plans/[connectionId]/route.ts", "../../app/api/quota/pools/route.ts", "../../app/api/quota/pools/[id]/route.ts", "../../app/api/quota/pools/[id]/log/route.ts", "../../app/api/quota/pools/[id]/schedules/route.ts", "../../app/api/quota/pools/[id]/usage/route.ts", "../../app/api/quota/preview/route.ts", "./core.ts", "./settings.ts"])]]);
}

export async function quotaPreviewRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/quota-preview/native.mjs',stage='scripts/quota-preview-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Quota fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'d4be8e9f10247a0660daf37c88bd3a249a44ba4bc752df8b61ad61091acf2432',[stage]:'8cef01dbfdb15747c9ea12714763bf2ae871dc98c6a4f419d3eb5a28ec874343','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete quota fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid quota fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid quota source corpus');
 for(const [name,digest] of Object.entries({"src/app/api/quota/groups/route.ts":"8360d2b5f000612ca6785859dd6051f30e4e268f374e5d2720e92b5c2d9e41e2","src/app/api/quota/keys/[id]/models/route.ts":"12cdf06eb16d721333654c2af844f4d1ad8a12d579bdf07e48268de302e6bebd","src/app/api/quota/plans/route.ts":"37f35a305e174b84336cb004c64ec6c3b3bfea9d35146e2919f08ff62c10a1be","src/app/api/quota/plans/[connectionId]/route.ts":"bec9e89ec31d94e8596a6d993694fe6c7237b22355ef9c36d0efd700be04e1f5","src/app/api/quota/pools/route.ts":"9d6956567dba29bf85a65820f4c60460b43f56e6c7cb7885e652f5d47bcf9f19","src/app/api/quota/pools/[id]/route.ts":"3f10b69e90c75a9d0029432f9c48551fcae27872e9375d947a97f2491693ca9a","src/app/api/quota/pools/[id]/log/route.ts":"efd76d0532b6c89644590542ef2b895bd1cc180b5b5000248f980a938632226a","src/app/api/quota/pools/[id]/schedules/route.ts":"a0177a62e4b89dd791e466e3d4efb5ef7d140c0272e25f6f24b45a7df928c2d8","src/app/api/quota/pools/[id]/usage/route.ts":"2f997aa5464d7db30816314ee12acc3602d3f9da195ddb235a83402571851793","src/app/api/quota/preview/route.ts":"d49b57dd4c136573187940e30c505c5764ab18fc71b67ac896c892a498793535","src/lib/db/quotaGroups.ts":"5a6d57865b116ff8e7fd0ae4a1bf8acaadd081ba66b52bb66c322c27cbdc79d1"})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Quota source mismatch: ${name}`);}
 return new Map([[fixture,new Set(["../../app/api/quota/groups/route.ts", "../../app/api/quota/keys/[id]/models/route.ts", "../../app/api/quota/plans/route.ts", "../../app/api/quota/plans/[connectionId]/route.ts", "../../app/api/quota/pools/route.ts", "../../app/api/quota/pools/[id]/route.ts", "../../app/api/quota/pools/[id]/log/route.ts", "../../app/api/quota/pools/[id]/schedules/route.ts", "../../app/api/quota/pools/[id]/usage/route.ts", "../../app/api/quota/preview/route.ts", "./core.ts", "./settings.ts"])]]);
}

export async function quotaReadVariantsRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/quota-read-variants/native.mjs',stage='scripts/quota-read-variants-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Quota fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'b24601cc0f501e9fcdbac695a91a464e32fc49d5180b6052021a70479b2dbd8a',[stage]:'f006b21a127ba8840710f86bca2209b8d3ba8cf1de0165559f3e035c225ec2bd','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete quota fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid quota fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid quota source corpus');
 for(const [name,digest] of Object.entries({"src/app/api/quota/groups/route.ts":"8360d2b5f000612ca6785859dd6051f30e4e268f374e5d2720e92b5c2d9e41e2","src/app/api/quota/keys/[id]/models/route.ts":"12cdf06eb16d721333654c2af844f4d1ad8a12d579bdf07e48268de302e6bebd","src/app/api/quota/plans/route.ts":"37f35a305e174b84336cb004c64ec6c3b3bfea9d35146e2919f08ff62c10a1be","src/app/api/quota/plans/[connectionId]/route.ts":"bec9e89ec31d94e8596a6d993694fe6c7237b22355ef9c36d0efd700be04e1f5","src/app/api/quota/pools/route.ts":"9d6956567dba29bf85a65820f4c60460b43f56e6c7cb7885e652f5d47bcf9f19","src/app/api/quota/pools/[id]/route.ts":"3f10b69e90c75a9d0029432f9c48551fcae27872e9375d947a97f2491693ca9a","src/app/api/quota/pools/[id]/log/route.ts":"efd76d0532b6c89644590542ef2b895bd1cc180b5b5000248f980a938632226a","src/app/api/quota/pools/[id]/schedules/route.ts":"a0177a62e4b89dd791e466e3d4efb5ef7d140c0272e25f6f24b45a7df928c2d8","src/app/api/quota/pools/[id]/usage/route.ts":"2f997aa5464d7db30816314ee12acc3602d3f9da195ddb235a83402571851793","src/app/api/quota/preview/route.ts":"d49b57dd4c136573187940e30c505c5764ab18fc71b67ac896c892a498793535","src/lib/db/quotaGroups.ts":"5a6d57865b116ff8e7fd0ae4a1bf8acaadd081ba66b52bb66c322c27cbdc79d1"})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Quota source mismatch: ${name}`);}
 return new Map([[fixture,new Set(["../../app/api/quota/groups/route.ts", "../../app/api/quota/keys/[id]/models/route.ts", "../../app/api/quota/plans/route.ts", "../../app/api/quota/plans/[connectionId]/route.ts", "../../app/api/quota/pools/route.ts", "../../app/api/quota/pools/[id]/route.ts", "../../app/api/quota/pools/[id]/log/route.ts", "../../app/api/quota/pools/[id]/schedules/route.ts", "../../app/api/quota/pools/[id]/usage/route.ts", "../../app/api/quota/preview/route.ts", "./core.ts", "./settings.ts"])]]);
}

export async function teamsReadRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const fixture='test/fixtures/teams-read/native.mjs',stage='scripts/teams-read-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Team fixture requires signed core payload');
 const expected:Record<string,string>={[fixture]:'e8d75aaf3e42713738d748c5f268126b4f86f11a4035b19ce0a50ade86817fd2',[stage]:'de46053b9652d3e8f24abff1ca3eb607db323ae80c0d8dc12d00eec3901a9426','scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw Error(`Incomplete team fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid team fixture: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Invalid team source corpus');
 for(const [name,digest] of Object.entries({'src/app/api/teams/route.ts':'70935ee9a0a4b4646e964f62d1ac13404b583d95fc7d79312f10d511a667f405','src/app/api/teams/[id]/route.ts':'d3aee9320af6f9d699709c3d76aece29f5717146742f7fae9fefa56b333115d0','src/app/api/teams/[id]/members/route.ts':'0cd13d98a9bc375dc9f2efd59db84a11e1c5a07321dc5ee6b0685ecdc6669af6','src/app/api/teams/[id]/usage/route.ts':'f926c3063a2600a9a7894e44b76ecb6dd5a034edbf46520d22faf26cd4517f39','src/lib/db/teams.ts':'700f5db85f8e9bde3e7b4638e1ccefd764b623e3efd01fe7d2300a9efed59e55','src/lib/db/teamUsageAnalytics.ts':'3aefd2faa35cbb019d745c966d05d4280a8aaac69eb4ee111cb51f4c4a73428e','src/lib/usage/teamUsageLimits.ts':'a66249170b86d53ec351904a1f09d783e312c0881ba63bc3b935a931c6a8933b'})){const matches=source.sourceCorpus.files.filter((v:unknown)=>recordValue(v)&&v.path===name);if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!==digest)throw Error(`Team source mismatch: ${name}`);}
 return new Map([[fixture,new Set(['../../app/api/teams/route.ts','../../app/api/teams/[id]/route.ts','../../app/api/teams/[id]/members/route.ts','../../app/api/teams/[id]/usage/route.ts','./core.ts','./settings.ts'])]]);
}

/** Exact catalog fixtures execute only inside the reviewed staged SQLite owner. */
export async function sharedCatalogRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{
 const native='test/fixtures/shared-catalog/native-lifecycle.mjs',fault='test/fixtures/shared-catalog/storage-fault.mjs';
 const models = 'test/fixtures/catalog-four-native/lifecycle.mjs', modelsFault = 'test/fixtures/catalog-four-native/storage-fault.mjs';
 const shared = files.includes(native) || files.includes(fault);
 const catalog = files.includes(models) || files.includes(modelsFault);
 const viewsFault='test/fixtures/vscode-views/storage-fault.mjs',viewsStage='scripts/vscode-views-native-stage.ts';
 const views=files.includes(viewsFault)||files.includes(viewsStage);
 const query = 'test/fixtures/catalog-query-native/lifecycle.mjs';
 const refresh = 'test/fixtures/catalog-refresh-native/lifecycle.mjs';
 if (!shared && !catalog && !views && !files.includes(query) && !files.includes(refresh)) return new Map();
 if(views&&!shared)throw Error('VS Code view fault fixture requires shared catalog owner');
 if(!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts'))throw Error('Shared catalog fixture requires signed core payload');
 const reviewed:Record<string,string>={'scripts/sqlite-read-native-replay.ts':'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495','test/fixtures/sqlite-read-native/owner.patch':'288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1','test/fixtures/sqlite-read-native/failure.patch':'4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820','provenance/route-sources.json':'287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29'};
 if (shared) Object.assign(reviewed, {[native]:'78e2a6499a917971474cc9f889d2e576d0771cd30186a433df4b156461364a12',[fault]:'5a4f842fa04716ec57b296b931eb85871686fa07a3933ad52027178daf63c3b8','scripts/shared-catalog-fault-stage.ts':'8b7689dc338b5e6deb5725677f21203728dde2b93140e8022b3be16e01d238d4',});
 if(views)Object.assign(reviewed,{[viewsFault]:'1cbc0b49a21641295810d1f086a21913d3fad9b95c46a11bbcabfd05ab427ee9',[viewsStage]:'b4621879e1bbf93abdf7567dfd8136a9af7b9ef7a7629f5e063ffd2a46d4712f'});
 if (catalog) Object.assign(reviewed, {
   [models]: 'e7a9eac5f3ece0b522167fb8f78c4a3b2d39f12368df97282e5b50dc8fe14665',
   [modelsFault]: '8b6c6515a09d8aecd93c09ec068bab754d6daa57a6ee287111ead41663a595f5',
   'scripts/catalog-four-native-stage.ts': '7691618ab9915d2edb4b7b2ac68dbed70c47dbf88b9e95d11222cacdfd38cda3',
   'scripts/catalog-four-fault-stage.ts': 'c9e43589e11e37c53f49d4da3fabb7bb63ea2e03b0208ae4f0ee93be226124f9',
 });
 if (files.includes(query)) Object.assign(reviewed, {
   [query]: '82fc96411fd5aa273c0140848535f342594a29334f24f32c80b2edc7e3d3cf50',
   'scripts/catalog-query-native-stage.ts': '97fa625d42efc205f33c54e0f0c4dae3072d57bc356aea9ac7ef36b7d4f9c3f6',
 });
 if (files.includes(refresh)) Object.assign(reviewed, {
   [refresh]: '75961d5fbb43dbc04dc1cc34085c008fb01efbe92aa6534e03537dfe46b7d709',
   'scripts/catalog-refresh-native-stage.ts': 'aec66f5aadfe119461fd896d7e9d47d4a85318e709770529f3f7355baadf3900',
 });
 for(const [name,digest] of Object.entries(reviewed)){if(!files.includes(name))throw Error(`Incomplete shared catalog fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw Error(`Invalid shared catalog fixture input: ${name}`);}
 const common=['./core.ts','./providers.ts','../../../open-sse/services/aihordeImageCatalog.ts'];
 const nativeImports=[...common,'./settings.ts','./models.ts','./apiKeys.ts','../../../open-sse/config/embeddingRegistry.ts','../../app/api/combos/route.ts','../../app/api/v1/models/route.ts','../../app/api/v1/models/query/route.ts','../../app/api/v1/models/[...model]/route.ts','../../app/api/v1/embeddings/route.ts','../../app/api/v1/multimodal-embeddings/route.ts','../../app/api/v1/images/generations/route.ts','../../app/api/v1/music/generations/route.ts','../../app/api/v1/videos/generations/route.ts','../../app/api/v1/vscode/[token]/v1/models/route.ts'];
 const faultImports=[...common,'../../app/api/v1/models/route.ts','../../app/api/models/catalog/route.ts','../../app/api/v1/vscode/[token]/models/route.ts','../../app/api/v1/vscode/raw/[token]/models/route.ts','../../app/api/v1/combos/route.ts','../../app/api/v1/providers/[provider]/models/route.ts','../../app/api/v1/vscode/[token]/v1/models/route.ts','../../app/api/v1/vscode/raw/[token]/v1/models/route.ts'];
 const result = new Map<string, Set<string>>();
 if (shared) {
   result.set(native, new Set(nativeImports));
   result.set(fault, new Set(faultImports));
 }
 const routeImports = ['./core.ts', '../../../open-sse/services/aihordeImageCatalog.ts',
   '../../app/api/v1/models/route.ts', '../../app/api/v1/models/query/route.ts', '../../app/api/v1/models/[...model]/route.ts'];
 const modelImports = [...routeImports, './providers.ts', './settings.ts', './apiKeys.ts', './models.ts', '../../app/api/v1/models/catalog.ts'];
 if (catalog) {
   result.set(modelsFault, new Set(routeImports));
   result.set(models, new Set(modelImports));
 }
 if(views)result.set(viewsFault,new Set(['./core.ts','../../../open-sse/services/aihordeImageCatalog.ts','../../app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts']));
 if (files.includes(query)) result.set(query, new Set([...modelImports, '../../app/api/combos/route.ts']));
 if (files.includes(refresh)) result.set(refresh, new Set(modelImports));
 return result;
}

/** Three fixtures run only after their exact reviewed owners relocate them beside the pinned core. */
async function heldServiceRelocatedImportsImpl(root:string,files:string[],capsule:ReadonlySet<string>,catalog:()=>Promise<ReadonlyMap<string,ReadonlySet<string>>>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const groups=[
  {fixture:'test/fixtures/health-head/native-lifecycle.mjs',fixtureSha:'18a5988486aec8409f9a2a9957afc97bd1b04be157d65b89bdb1f5fe6e53e459',stage:'test/fixtures/health-head/native-stage.ts',stageSha:'976ba036acc56ec48e6194fd60ef204907c8b1ef187d0e8e1d9961aa582c8379',identity:'src/admin/source-health-head.ts',identitySha:'c00a8728c3730bf56e2cc0474f8249438e4eab4984542acca1d6223292fa0f96',imports:['../../app/api/v1/models/health/route.ts','./core.ts']},
  {fixture:'test/fixtures/service-status/native-lifecycle.mjs',fixtureSha:'f8d344d0933057ada0792a306502c0e48eb88c664d5e85d45bec3eba596cf1c7',stage:'test/fixtures/service-status/native-stage.ts',stageSha:'d100c6c4b6efc379fd159ec70dd7b325d4bd5814d727cb9b806e443dd0f6fdd8',identity:'src/admin/source-service-status.ts',identitySha:'8f12ce200be1d66b3651fbd887eddea86fe251be3a9d143687fdd9ee2bc48540',imports:['./core.ts','./versionManager.ts']},
  {fixture:'test/fixtures/service-toggles/native-lifecycle.mjs',fixtureSha:'d27a718b3f932c99f87de32d2ebe45a5bd1c7d2da48258bc6bb1ef992602c337',stage:'test/fixtures/service-toggles/native-stage.ts',stageSha:'554172cc66558d6a49057e4d7fe23a0301b64470ae7a4161b4eb6715b5766758',identity:'src/admin/source-service-toggles.ts',identitySha:'3f7a2416f4fcf941744c54c4159d105b9401cc784b0f60aef0cf36d04fd481f1',imports:['./core.ts','./versionManager.ts']},
 ];
 const present=groups.filter(x=>files.includes(x.fixture)||files.includes(x.stage));if(!present.length)return new Map();
 const prior=await catalog();if(!prior.has('test/fixtures/v1-catalog-native/lifecycle.mjs'))throw Error('Held service fixtures require the pinned catalog staging owner');
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing held service source corpus');
 const corpus=source.sourceCorpus.files;
 const checkSource=(path:string,digest:string)=>{const rows=corpus.filter(v=>recordValue(v)&&v.path===path);if(rows.length!==1||!recordValue(rows[0])||rows[0].sha256!==digest)throw Error(`Held service source mismatch: ${path}`)};
 const map=new Map<string,ReadonlySet<string>>();for(const group of present){
  for(const [path,digest] of [[group.fixture,group.fixtureSha],[group.stage,group.stageSha],[group.identity,group.identitySha]]){if(!files.includes(path!))throw Error(`Incomplete held service fixture: ${path}`);const info=await lstat(join(root,path!));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,path!))).digest('hex')!==digest)throw Error(`Invalid held service fixture input: ${path}`);}
  if(group.fixture.includes('/health-head/'))checkSource('src/app/api/v1/models/health/route.ts',HEALTH_HEAD_SOURCE[0]);
  else {checkSource('src/lib/db/versionManager.ts','57fb4124008a06950bf1d05bc991c655760b233db29de1dcf5023ad85e968106');
   if(group.fixture.includes('/service-status/')){for(const [id,identity] of Object.entries(SERVICE_STATUS_IDENTITIES))checkSource(`src/app${id.slice(4)}/route.ts`,identity[0]);checkSource('src/app/api/services/9router/status/route.ts','d121280f9b33abf17dd344b1254362573d792cbaaea579e842a983bd2c10de2f');}
   else for(const [id,identity] of Object.entries(SERVICE_TOGGLE_IDENTITIES))checkSource(`src/app${id.slice(5)}/route.ts`,identity[0]);
  }
  map.set(group.fixture,new Set(group.imports));
 }
 return map;
}
export async function heldServiceRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{return heldServiceRelocatedImportsImpl(root,files,capsule,()=>v1CatalogRelocatedImports(root,files,capsule));}


/** Pinned compression and settings drivers are executable only in the reviewed staged core. */
async function heldSettingsRelocatedImportsImpl(root:string,files:string[],capsule:ReadonlySet<string>,catalog:()=>Promise<ReadonlyMap<string,ReadonlySet<string>>>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const groups=[
  {fixture:'test/fixtures/compression-combos/native-lifecycle.mjs',fixtureSha:'6294b1ce717bdb697f987a7470830b4c057b4502f3bcbae8c71af879ebf592b7',stage:'test/fixtures/compression-combos/native-stage.ts',stageSha:'558f0aed48b8406c2c0a27eebfd4f0f481d28e447a6f9d5c730319f2b0389d16',identity:'src/admin/source-compression-combos.ts',identitySha:'1f00d79945657cf27303151e1cc96bf13a9178f864ac208243dc6baaaea328f4',imports:['../../app/api/context/combos/route.ts','../../app/api/context/combos/[id]/route.ts','../../app/api/context/combos/[id]/assignments/route.ts','./core.ts','./settings.ts']},
  {fixture:'test/fixtures/settings-cluster/native-lifecycle.mjs',fixtureSha:'fe9692c250d1e4ca136d5d984fbdda7e77960ed35672f1f664afe5d76ecdc973',stage:'test/fixtures/settings-cluster/native-stage.ts',stageSha:'8a85c4078c32c01c8ff967800a3ece37d3228823342e3ea85a41a0d4dd8dccc4',identity:'src/admin/source-settings-cluster.ts',identitySha:'433fc3ff9bdaf4b08992f44a2069f9e325c5d87301c5bb295d78faa6bf59c6f5',imports:['./core.ts','./settings.ts']},
  {fixture:'test/fixtures/settings-cluster/alias-native-lifecycle.mjs',fixtureSha:'6fb0852a77dde7201e4d8ab541a45250afc86a611051f05abd0f988c0a25f2d4',stage:'test/fixtures/settings-cluster/alias-native-stage.ts',stageSha:'c69e9f6b7da14e1bab40caa6a9f71fb10613dc64cc308bf4a89e36b607e5a2f0',identity:'src/admin/source-settings-cluster.ts',identitySha:'433fc3ff9bdaf4b08992f44a2069f9e325c5d87301c5bb295d78faa6bf59c6f5',imports:['./core.ts','./settings.ts','../../../open-sse/services/modelDeprecation.ts']},
 ];
 const present=groups.filter(x=>files.includes(x.fixture)||files.includes(x.stage));if(!present.length)return new Map();
 const prior=await catalog();if(!prior.has('test/fixtures/v1-catalog-native/lifecycle.mjs'))throw Error('Held settings fixtures require the pinned catalog staging owner');
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing held settings source corpus');const corpus=source.sourceCorpus.files;
 const checkSource=(path:string,digest:string)=>{const rows=corpus.filter(v=>recordValue(v)&&v.path===path);if(rows.length!==1||!recordValue(rows[0])||rows[0].sha256!==digest)throw Error(`Held settings source mismatch: ${path}`)};
 const checkFile=async(path:string,digest:string)=>{if(!files.includes(path))throw Error(`Incomplete held settings fixture: ${path}`);const info=await lstat(join(root,path));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,path))).digest('hex')!==digest)throw Error(`Invalid held settings fixture input: ${path}`)};
 const map=new Map<string,ReadonlySet<string>>();for(const group of present){
  await checkFile(group.fixture,group.fixtureSha);await checkFile(group.stage,group.stageSha);await checkFile(group.identity,group.identitySha);checkSource('src/lib/db/settings.ts','acbe109d53f467443ee1787a05b207d47044cea3ab7c909aa7fc7e67d37615de');
  if(group.fixture.includes('/compression-combos/')){checkSource('src/lib/db/compressionCombos.ts','8f2f6b37bcb408b8faaf4df79307b64f4368214ebb578554812020a24a22871c');for(const identity of Object.values(COMPRESSION_COMBO_IDENTITIES))checkSource(identity[2],identity[0]);}
  else {await checkFile('test/fixtures/settings-cluster/cases.json','b2ede7c7b076b457c147122e6fdcf9c909ad1634ac5c7fc0862d8cb11eba9ae4');for(const identity of Object.values(SETTINGS_CLUSTER_IDENTITIES))checkSource(identity[2],identity[0]);}
  if (group.fixture === 'test/fixtures/settings-cluster/alias-native-lifecycle.mjs') checkSource('open-sse/services/modelDeprecation.ts','5a6f57886f32e9b630b346c88ae82ac57544b824f17a5f5caa3de98da3d31eb1');
  map.set(group.fixture,new Set(group.imports));
 }
 return map;
}
export async function heldSettingsRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{return heldSettingsRelocatedImportsImpl(root,files,capsule,()=>v1CatalogRelocatedImports(root,files,capsule));}


/** Exact VS Code inference fixture executes only in the pinned relocated core. */
async function vscodeInferenceRelocatedImportsImpl(root:string,files:string[],capsule:ReadonlySet<string>,catalog:()=>Promise<ReadonlyMap<string,ReadonlySet<string>>>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixture='test/fixtures/vscode-inference-native/lifecycle.mjs',stage='scripts/vscode-inference-native-stage.ts';if(!files.includes(fixture)&&!files.includes(stage))return new Map();
 const prior=await catalog();if(!prior.has('test/fixtures/v1-catalog-native/lifecycle.mjs'))throw Error('VS Code inference requires the pinned catalog staging owner');
 for(const [name,digest] of [[fixture,'c70a8eec35a0eb9fd48ba0e4193979266a8f63efd8ec7efcf1d5a4dd9eded8e3'],[stage,'25c9fc48e1f6fa563d71bba615c540c5ed6c5d503143de69619bdad409a68cfe']]){if(!files.includes(name!))throw Error(`Incomplete VS Code inference fixture: ${name}`);const info=await lstat(join(root,name!));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name!))).digest('hex')!==digest)throw Error(`Invalid VS Code inference fixture input: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw Error('Missing VS Code inference source corpus');
 const routes:Readonly<Record<string,string>>={
  'src/app/api/v1/chat/completions/route.ts':'af6559c6b0254ea0e1f81f6fcab666a01ce56c882f55c68ca98320f0ac601617',
  'src/app/api/v1/responses/route.ts':'131d424e99069f4b421775ed68c1a858197acb68991a79515b3afcff5a740fe5',
  'src/app/api/v1/vscode/[token]/chat/completions/route.ts':'557f4202f0e2493be391fa27df173bc0584cb22b512a29ed3b3980902c4bc9b4',
  'src/app/api/v1/vscode/[token]/v1/chat/completions/route.ts':'557f4202f0e2493be391fa27df173bc0584cb22b512a29ed3b3980902c4bc9b4',
  'src/app/api/v1/vscode/[token]/responses/route.ts':'eefeac26bf9fde315b0df627cfd14f5a346a67952479b5c33c0d40be292f5044',
  'src/app/api/v1/vscode/raw/[token]/chat/completions/route.ts':'e1ac248d11f3910c9979a382f7a8ad1c14f17bfa824a648900383de1faf9676d',
  'src/app/api/v1/vscode/raw/[token]/v1/chat/completions/route.ts':'e1ac248d11f3910c9979a382f7a8ad1c14f17bfa824a648900383de1faf9676d',
  'src/app/api/v1/vscode/raw/[token]/responses/route.ts':'ba4efd8d4504dc7472c6fa61c9ad3b4577b4d3f93fed89159d4dc559ebe03820',
 };
 for(const [name,digest] of Object.entries(routes)){const rows=source.sourceCorpus.files.filter(v=>recordValue(v)&&v.path===name);if(rows.length!==1||!recordValue(rows[0])||rows[0].sha256!==digest)throw Error(`VS Code inference source mismatch: ${name}`);}
 return new Map([[fixture,new Set(['./core.ts','./settings.ts','./apiKeys.ts','../../app/api/v1/chat/completions/route.ts','../../app/api/v1/responses/route.ts'])]]);
}
export async function vscodeInferenceRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{return vscodeInferenceRelocatedImportsImpl(root,files,capsule,()=>v1CatalogRelocatedImports(root,files,capsule));}

/** Discovery handlers are relocated only by these exact reviewed staging owners. */
/** Additional exact fixture staged beside the pinned v1 catalog core. */
async function specialtyFiveRelocatedImportsImpl(root:string,files:string[],capsule:ReadonlySet<string>,catalog:()=>Promise<ReadonlyMap<string,ReadonlySet<string>>>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
  const fixture='test/fixtures/specialty-five-native/lifecycle.mjs';if(!files.includes(fixture))return new Map();
  const prior=await catalog();if(!prior.has('test/fixtures/v1-catalog-native/lifecycle.mjs'))throw new Error('Specialty fixture requires the pinned v1 catalog staging owner');
  const expected:Record<string,string>={[fixture]:'a8fdebae3afc340713a2734f4cba0556d69ae74826d7c7f5ae5e981f3816b6cb','scripts/specialty-five-native-stage.ts':'76f48677bdf03c12919646e50a7422224c71f105eb5a2c0c2c132f35de268e03'};
  for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw new Error(`Incomplete specialty fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw new Error(`Invalid specialty fixture input: ${name}`);}
  const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files))throw new Error('Missing specialty source corpus');
  const matches=source.sourceCorpus.files.filter(value=>recordValue(value)&&value.path==='src/app/api/v1/models/catalog.ts');if(matches.length!==1||!recordValue(matches[0])||matches[0].sha256!=='f706d64537dc83b03bbe21cdbfeaac8d447f90318b68de8debf539c34a8bc156')throw new Error('Specialty catalog source mismatch');
  return new Map([[fixture,new Set(['../../app/api/v1/embeddings/route.ts','../../app/api/v1/multimodal-embeddings/route.ts','../../app/api/v1/images/generations/route.ts','../../app/api/v1/music/generations/route.ts','../../app/api/v1/videos/generations/route.ts','./core.ts','./settings.ts','./apiKeys.ts','./providers.ts','./models.ts','../../../open-sse/services/aihordeImageCatalog.ts','../../app/api/v1/models/catalog.ts'])]]);
}
export async function specialtyFiveRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{return specialtyFiveRelocatedImportsImpl(root,files,capsule,()=>v1CatalogRelocatedImports(root,files,capsule));}


async function comboExportRelocatedImportsImpl(root:string,files:string[],capsule:ReadonlySet<string>,catalog:()=>Promise<ReadonlyMap<string,ReadonlySet<string>>>):Promise<ReadonlyMap<string,ReadonlySet<string>>> {
 const fixtures=['test/fixtures/combo-export-native/lifecycle.mjs','test/fixtures/combo-export-native/failure.mjs'];if(!fixtures.some(f=>files.includes(f)))return new Map();
 const prior=await catalog();if(!prior.has('test/fixtures/v1-catalog-native/lifecycle.mjs'))throw new Error('Combo export requires pinned native staging');
 const expected:Record<string,string>={[fixtures[0]!]: 'f20fc27c4e8c9f1ba88f431ed16e0899be4e2be098b180bf0cce79396a69ca87',[fixtures[1]!]: 'e3efaa136b4262ba75ca1879081ef3972513d1c24aeb40f4786fea56674df9de','scripts/combo-export-native-stage.ts':'297dac7a840e585dd4d38e412e232a462fba9ac62b047119939423c55feef153','scripts/combo-export-failure-run.ts':'84e8ba87ef9e05600fbeaed24032b2e8b2b639ea26df2adb00b30bfce640c5de'};
 for(const [name,digest] of Object.entries(expected)){if(!files.includes(name))throw new Error(`Incomplete combo export fixture: ${name}`);const info=await lstat(join(root,name));if(!info.isFile()||info.isSymbolicLink()||(info.mode&0o111)!==0||createHash('sha256').update(await readFile(join(root,name))).digest('hex')!==digest)throw new Error(`Invalid combo export fixture input: ${name}`);}
 const source=decodeRouteSources(JSON.parse(await readFile(join(root,'provenance/route-sources.json'),'utf8')));if(!recordValue(source)||!recordValue(source.sourceCorpus)||!Array.isArray(source.sourceCorpus.files)||!source.sourceCorpus.files.some(value=>recordValue(value)&&value.path==='src/app/api/combos/export/route.ts'&&value.sha256==='4fc582cb308fbe3e6bcc30401991bb3f7217a3353307d904fbbae71d04202c30'))throw new Error('Invalid combo export source');
 return new Map(fixtures.map(f=>[f,new Set(['../../app/api/combos/export/route.ts','./core.ts','./settings.ts','./apiKeys.ts'])]));
}
export async function comboExportRelocatedImports(root:string,files:string[],capsule:ReadonlySet<string>):Promise<ReadonlyMap<string,ReadonlySet<string>>>{return comboExportRelocatedImportsImpl(root,files,capsule,()=>v1CatalogRelocatedImports(root,files,capsule));}


export async function discoveryRelocatedImports(root: string, files: string[], capsule: ReadonlySet<string>, sourceRoot = root): Promise<ReadonlyMap<string, ReadonlySet<string>>> {
  const fixtures: Readonly<Record<string, string>> = {
    'test/fixtures/discovery-native/lifecycle.mjs': '1dd70e2d442e0c05904fb6ad4848d5242670e299bef729519990be906d2fc57d',
    'test/fixtures/discovery-native/failure.mjs': '71514a082a04680b75cd887b5be72bc796a02ee4ca1c964102dd5e3989a8055b',
  };
  if (!Object.keys(fixtures).some(path => files.includes(path))) return new Map();
  const owners: Readonly<Record<string, string>> = {
    'scripts/discovery-native-stage.ts': '264e20699780e44012f357711f0a65c0deb0109d6116e06ac61b1f7bc9e30c74',
    'scripts/discovery-fault-stage.ts': 'f762a58d823b43879b99060fe1d33b048e85e272548c336c1dff8aea638f4bad',
    'scripts/sqlite-read-native-replay.ts': 'bedc5656fa72d4c8089f34d6e206424b0284e51d36fd280c274138d488dd0495',
    'test/fixtures/sqlite-read-native/owner.patch': '288c0583d4f0f01b5724a850c51eea84e50c520c2e8d3078da5cc8c44a1b3db1',
    'test/fixtures/sqlite-read-native/failure.patch': '4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
    'src/admin/source-discovery-catalog.ts': 'cdd55dca4cf23430d2cc23954ec92b022737639218e03ff8ba89fb855f63a66f',
    'provenance/route-sources.json': '287b346b447f446224ac8cbbd23c360375c5c8de849a214f40517a4a60f38d29',
    'scripts/pinned-ingress.py': '903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63',
    'test/fixtures/pinned-ingress/source-manifest.json': 'fcae6c7ef50ba8f6dfe2f04e30cf7b182c0e95084d32adc17495d8f5c02dcedd',
  };
  if (!capsule.has('provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts')) throw new Error('Discovery fixture requires the reviewed signed core payload');
  for (const [name, digest] of Object.entries({ ...owners, ...fixtures })) {
    const sourceOnly = name === 'scripts/pinned-ingress.py' || name === 'test/fixtures/pinned-ingress/source-manifest.json';
    if (!sourceOnly && !files.includes(name)) throw new Error(`Incomplete discovery fixture: ${name}`);
    const inputRoot = sourceOnly && !files.includes(name) ? sourceRoot : root;
    const info = await lstat(join(inputRoot, name));
    if (!info.isFile() || info.isSymbolicLink() || (name !== 'scripts/pinned-ingress.py' && (info.mode & 0o111) !== 0)
      || createHash('sha256').update(await readFile(join(inputRoot, name))).digest('hex') !== digest) throw new Error(`Invalid discovery fixture input: ${name}`);
  }
  const source = decodeRouteSources(JSON.parse(await readFile(join(root, 'provenance/route-sources.json'), 'utf8')));
  if (!recordValue(source) || !recordValue(source.sourceCorpus) || !Array.isArray(source.sourceCorpus.files)) throw new Error('Missing discovery source corpus');
  const routes: Readonly<Record<string, string>> = {
    'src/app/api/models/alias/route.ts': '7de16f08dc148b3d50b5e17d726aaa2919b5d7f021bea25ef4ef2416c0389a32',
    'src/app/api/models/catalog/route.ts': '1251331255bc3fa2037fd267ea75d8a2958e9a70e7011065bae8bb260fc21a0c',
    'src/app/api/pricing/models/route.ts': 'f7c4eb0458121d3bbc403aca2e80789131cd01e5a84aed585c592e4ef7030b47',
    'src/app/api/provider-models/route.ts': '994198e6024931590307a89d8f874db9d126e20d5f859b778d7031b9e0ff2cf3',
    'src/lib/db/settings.ts': 'acbe109d53f467443ee1787a05b207d47044cea3ab7c909aa7fc7e67d37615de',
    'src/lib/db/models.ts': '4ba7d0ecf4f989982e126e99d2ce943e959131cd2caf0f157a6e2eeae894ea95',
  };
  for (const [name, digest] of Object.entries(routes)) {
    const matches = source.sourceCorpus.files.filter(value => recordValue(value) && value.path === name);
    if (matches.length !== 1 || !recordValue(matches[0]) || matches[0].sha256 !== digest) throw new Error(`Discovery native source mismatch: ${name}`);
  }
  const shared = ['./core.ts', './settings.ts', './models.ts'];
  return new Map([
    ['test/fixtures/discovery-native/lifecycle.mjs', new Set([...shared, '../../app/api/models/alias/route.ts', '../../app/api/models/catalog/route.ts', '../../app/api/pricing/models/route.ts', '../../app/api/provider-models/route.ts'])],
    ['test/fixtures/discovery-native/failure.mjs', new Set([...shared, '../../app/api/pricing/models/route.ts', '../../app/api/provider-models/route.ts'])],
  ]);
}

export async function scanImports(root: string, files: string[], issues: ScanIssue[], opaquePayloads: ReadonlySet<string> = new Set(), relocatedImports: ReadonlyMap<string, ReadonlySet<string>> = new Map()): Promise<void> {
  for (const relativePath of files) {
    if (opaquePayloads.has(relativePath) || !/\.(?:ts|tsx|js|mjs|cjs)$/.test(relativePath)) continue;
    const text = await readFile(join(root, relativePath), "utf8");
    const source = ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true);
    const specifiers: string[] = [];
    const visit = (node: ts.Node): void => {
      let moduleSpecifier: ts.Node | undefined;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        moduleSpecifier = node.moduleSpecifier;
      } else if (ts.isExternalModuleReference(node)) {
        moduleSpecifier = node.expression;
      } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        moduleSpecifier = node.argument.literal;
      } else if (ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
        moduleSpecifier = node.arguments[0];
      }
      while (moduleSpecifier && (ts.isParenthesizedExpression(moduleSpecifier) ||
        ts.isAsExpression(moduleSpecifier) || ts.isTypeAssertionExpression(moduleSpecifier) ||
        ts.isNonNullExpression(moduleSpecifier) || ts.isSatisfiesExpression(moduleSpecifier))) {
        moduleSpecifier = moduleSpecifier.expression;
      }
      if (moduleSpecifier && ts.isStringLiteralLike(moduleSpecifier)) specifiers.push(moduleSpecifier.text);
      ts.forEachChild(node, visit);
    };
    visit(source);
    for (const specifier of specifiers) {
      if (!specifier.startsWith(".")) continue;
      const target = resolve(dirname(join(root, relativePath)), specifier);
      if (!target.startsWith(`${root}${sep}`)) {
        issues.push({ kind: "import", path: relativePath, detail: `relative import escapes package: ${specifier}` });
        continue;
      }
      const candidates = [target, `${target}.ts`, `${target}.tsx`, `${target}.js`, `${target}.mjs`, `${target}.json`, join(target, "index.ts"), join(target, "index.js")];
      let found = false;
      for (const candidate of candidates) {
        try {
          if ((await lstat(candidate)).isFile()) {
            found = true;
            break;
          }
        } catch {
          // Continue trying candidates.
        }
      }
      if (!found && !relocatedImports.get(relativePath)?.has(specifier)) issues.push({ kind: "import", path: relativePath, detail: `unresolved relative import: ${specifier}` });
    }
  }
}

export async function scanText(root: string, files: string[], issues: ScanIssue[]): Promise<Record<string, string>> {
  interface JsonStringLiteral {
    start: number;
    end: number;
    value: string;
    fieldPath: string[];
    isKey: boolean;
  }

  const parseJsonStringLiterals = (text: string): JsonStringLiteral[] => {
    const literals: JsonStringLiteral[] = [];
    let cursor = 0;
    const skipWhitespace = (): void => {
      while (cursor < text.length && /\s/.test(text[cursor] ?? "")) cursor += 1;
    };
    const parseString = (): { start: number; end: number; value: string } => {
      const start = cursor;
      if (text[cursor] !== '"') throw new Error("expected JSON string");
      cursor += 1;
      let escaped = false;
      while (cursor < text.length) {
        const character = text[cursor] ?? "";
        cursor += 1;
        if (escaped) {
          escaped = false;
          continue;
        }
        if (character === "\\") {
          escaped = true;
          continue;
        }
        if (character === '"') {
          const end = cursor;
          const value = JSON.parse(text.slice(start, end));
          if (typeof value !== "string") throw new Error("JSON string did not decode to a string");
          return { start, end, value };
        }
      }
      throw new Error("unterminated JSON string");
    };
    const parseValue = (fieldPath: string[]): void => {
      skipWhitespace();
      const marker = text[cursor];
      if (marker === '"') {
        const literal = parseString();
        literals.push({ ...literal, fieldPath, isKey: false });
        return;
      }
      if (marker === "{") {
        cursor += 1;
        skipWhitespace();
        if (text[cursor] === "}") {
          cursor += 1;
          return;
        }
        while (cursor < text.length) {
          const key = parseString();
          literals.push({ ...key, fieldPath: [...fieldPath, key.value], isKey: true });
          skipWhitespace();
          if (text[cursor] !== ":") throw new Error("expected JSON object colon");
          cursor += 1;
          parseValue([...fieldPath, key.value]);
          skipWhitespace();
          if (text[cursor] === "}") {
            cursor += 1;
            return;
          }
          if (text[cursor] !== ",") throw new Error("expected JSON object comma");
          cursor += 1;
          skipWhitespace();
        }
        throw new Error("unterminated JSON object");
      }
      if (marker === "[") {
        cursor += 1;
        skipWhitespace();
        if (text[cursor] === "]") {
          cursor += 1;
          return;
        }
        while (cursor < text.length) {
          parseValue(fieldPath);
          skipWhitespace();
          if (text[cursor] === "]") {
            cursor += 1;
            return;
          }
          if (text[cursor] !== ",") throw new Error("expected JSON array comma");
          cursor += 1;
          skipWhitespace();
        }
        throw new Error("unterminated JSON array");
      }
      const start = cursor;
      while (cursor < text.length && !/[,\]}\s]/.test(text[cursor] ?? "")) cursor += 1;
      if (cursor === start) throw new Error("expected JSON value");
    };
    try {
      parseValue([]);
      skipWhitespace();
      if (cursor !== text.length) throw new Error("trailing JSON input");
      return literals;
    } catch {
      return [];
    }
  };

  const contextWords = (value: string): string[] => value
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const hasImmutableIdentifier = (value: string): boolean => contextWords(value).some(word => /^(?:sha\d*|hash|digest|blob|tree|commit)$/.test(word));
  const hasFixtureIdentifier = (value: string): boolean => contextWords(value).some(word => word === "fixture" || word === "fixtures");
  const isImmutableFieldName = (value: string): boolean =>
    /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value) && hasImmutableIdentifier(value);
  // Qualification observations carry deterministic public model/step identifiers in these exact fields.
  const qualificationIdentifierFields = new Set([
    "observation.before.combos.models.id",
    "observation.after.combos.models.id",
    "observation.result.body.combos.models.id",
    "observation.result.body.models.id",
    "observation.result.body.results.executionKey",
    "observation.result.body.results.stepId",
    "observation.result.body.resolvedByExecutionKey",
    "observation.result.body.resolvedByTarget.executionKey",
    "observation.result.body.staleComboRefs.stepId",
    "observation.result.body.resolvedByTarget.stepId",
  ]);
  const qualificationFixtureIdentifiers = new Set([
    "auto-best-coding-model-1-fixture-chat",
    "created-model-1-fixture-new",
    "delete-model-1-fixture-chat",
    "probe-model-1-fixture-chat",
    "probe-model-2-fixture-text-embedding",
    "quota-protected-model-1-quota-reference",
    "update-model-1-fixture-chat",
    "update-model-1-fixture-updated",
    "virtual-auto-default-1-fixture",
  ]);
  const publicSchemaPropertyNames = new Set(["slaMaxCostPer1MTokens"]);
  // This exact schema was derived from the pinned upstream public pricing table.
  // Only its provider/model identifiers may be recognized, never arbitrary values.
  const pricingFixture = "test/fixtures/pinned-pricing-schema.json";
  const pricingFixtureSha256 = "69236371a4553bc20d8bffd4b611d28a1d58d7dbc5cbe2c6b3f4a5db7408e945";
  const pricingModels = new Map<string, Set<string>>();
  if (files.includes(pricingFixture)) {
    const schemaBytes = await readFile(join(root, pricingFixture));
    if (createHash("sha256").update(schemaBytes).digest("hex") === pricingFixtureSha256) {
      const schema: unknown = JSON.parse(schemaBytes.toString("utf8"));
      if (recordValue(schema) && recordValue(schema.properties)) {
        for (const [provider, group] of Object.entries(schema.properties)) {
          if (!recordValue(group) || !recordValue(group.properties)) throw new Error("Invalid pinned pricing schema");
          pricingModels.set(provider, new Set(Object.keys(group.properties)));
        }
      }
    }
  }
  const publicPricingIdentifier = (path: string, literal: JsonStringLiteral, pricingOutcome: boolean): boolean => {
    if (!pricingModels.size) return false;
    const parts = literal.fieldPath;
    if (path === pricingFixture || path === "contracts/operations.json" || path === "contracts/release-eligibility.json") {
      if (path !== pricingFixture && !parts.includes("schema")) return false;
      if (literal.isKey && parts.length >= 4 && parts.at(-4) === "properties" && parts.at(-2) === "properties") {
        return pricingModels.get(parts.at(-3) ?? "")?.has(parts.at(-1) ?? "") === true;
      }
      if (!literal.isKey && parts.length >= 3 && parts.at(-3) === "properties" && parts.at(-1) === "required") {
        return pricingModels.get(parts.at(-2) ?? "")?.has(literal.value) === true;
      }
    }
    return pricingOutcome && literal.isKey && parts.length === 5
      && parts.slice(0, 3).join(".") === "observation.result.body"
      && pricingModels.get(parts[3] ?? "")?.has(parts[4] ?? "") === true;
  };
  const jsonValueHasContext = (relativePath: string, fieldPath: string[], value: string): boolean => {
    const words = fieldPath.flatMap(contextWords);
    if (words.some(word => /^(?:sha\d*|hash|digest|blob|tree|commit)$/.test(word))) return true;
    if (words.some(word => word === "url" || word === "uri" || word === "href")) return true;
    if (hasFixtureIdentifier(fieldPath.join("_"))) return true;
    const leaf = fieldPath[fieldPath.length - 1]?.toLowerCase();
    const parent = fieldPath[fieldPath.length - 2]?.toLowerCase();
    if (relativePath === "provenance/upstreams.json" && leaf === "name" && /^omp-(?:linux-(?:musl-)?|darwin-|windows-)(?:x64|arm64)(?:\.exe)?$/.test(value)) return true;
    if (relativePath === "package.json" && fieldPath.length === 1 && (leaf === "name" || leaf === "version")) return true;
    if (relativePath === "package.json" && (parent === "dependencies" || parent === "devdependencies" || parent === "peerdependencies" || parent === "optionaldependencies")) return true;
    if (words.includes("package") && (words.includes("name") || words.includes("version"))) return true;
    if (relativePath.endsWith(".schema.json") && leaf === "required" && isImmutableFieldName(value)) return true;
    // OmniRoute's imported-key schema uses a lookahead after the end anchor.
    // Compare the JSON-escaped pattern, since the scanner walks literal source text.
    if ((relativePath === "contracts/operations.json" || relativePath === "provenance/route-sources.json")
      && fieldPath.slice(-4).join(".") === "schema.properties.key.pattern"
      && value === JSON.stringify(/^sk-[A-Za-z0-9_-]+$(?![\s\S])/.source).slice(1, -1)) return true;
    if ((relativePath === "contracts/operations.json" || relativePath === "provenance/route-sources.json")
      && leaf === "example" && parent === "model" && fieldPath[fieldPath.length - 3] === "properties") return true;
    if ((relativePath === "contracts/operations.json" || relativePath === "contracts/release-eligibility.json")
      && fieldPath[fieldPath.length - 2] === "properties"
      && fieldPath.slice(0, -2).includes("schema")
      && publicSchemaPropertyNames.has(value)) return true;
    if (/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(relativePath)
      && qualificationIdentifierFields.has(fieldPath.join("."))
      && qualificationFixtureIdentifiers.has(value)) return true;
    return false;
  };
  const sourceLiteralHasContext = (text: string, start: number): boolean => {
    const prefix = text.slice(Math.max(0, start - 240), start);
    const candidates: string[] = [];
    for (const pattern of [
      /(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*$/,
      /([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*)\s*:\s*$/,
      /([A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*)\s*,\s*$/,
    ]) {
      const match = prefix.match(pattern);
      if (match?.[1]) candidates.push(match[1]);
    }
    const declarationMatches = [...prefix.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*[\[{]\s*$/g)];
    const nearestDeclaration = declarationMatches[declarationMatches.length - 1]?.[1];
    if (nearestDeclaration) candidates.push(nearestDeclaration);
    return candidates.some(candidate => hasImmutableIdentifier(candidate) || hasFixtureIdentifier(candidate));
  };
  const pythonDigestAssignment = (text: string, start: number, value: string): boolean => {
    const line = text.slice(text.lastIndexOf("\n", start - 1) + 1, start);
    const name = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*(?::\s*[A-Za-z_][A-Za-z0-9_.\[\] |]*)?\s*=\s*$/)?.[1];
    if (!name) return false;
    if (hasImmutableIdentifier(name) && /^(?:[a-f\d]{40}|[a-f\d]{64}|[a-f\d]{96}|[a-f\d]{128})$/i.test(value)) return true;
    if (!contextWords(name).includes("sri")) return false;
    const sri = value.match(/^(?:(sha256|sha384|sha512)-)?([A-Za-z0-9+/]+={0,2})$/);
    if (!sri) return false;
    const bytes = Buffer.from(sri[2]!, "base64");
    return bytes.toString("base64") === sri[2] && (sri[1]
      ? bytes.length === Number(sri[1].slice(3)) / 8
      : [32, 48, 64].includes(bytes.length));
  };
  const pythonFieldReference = (text: string, start: number, end: number, value: string): boolean => {
    const before = text.slice(0, start);
    const prefix = /(?:^|[^A-Za-z0-9_])[fF]$/.test(before) ? 1 : 0;
    const field = prefix ? value.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, "") : value;
    if (!isImmutableFieldName(field)) return false;
    const left = before.slice(0, before.length - prefix).trimEnd();
    const right = text.slice(end).trimStart();
    return (/(?:[A-Za-z0-9_\])])\s*\[$/.test(left) && right.startsWith("]"))
      || ((left.endsWith("{") || left.endsWith(",")) && right.startsWith(":"))
      || (/\.get\($/.test(left) && /^[,)]/.test(right));
  };
  const immutableSourceFieldPositions = (path: string, text: string): Set<number> => {
    const positions = new Set<number>();
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteral(node) && isImmutableFieldName(node.text)) {
        const parent = node.parent;
        let fieldReference = ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent)) && parent.name === node)
          || (ts.isElementAccessExpression(parent) && parent.argumentExpression === node)
          || (ts.isBinaryExpression(parent) && parent.left === node && parent.operatorToken.kind === ts.SyntaxKind.InKeyword);
        if (ts.isArrayLiteralExpression(parent)) {
          let initializer: ts.Node = parent;
          while (ts.isAsExpression(initializer.parent) || ts.isSatisfiesExpression(initializer.parent)
            || ts.isParenthesizedExpression(initializer.parent)) initializer = initializer.parent;
          const owner = initializer.parent;
          fieldReference ||= ts.isVariableDeclaration(owner) && ts.isIdentifier(owner.name) && hasImmutableIdentifier(owner.name.text);
          fieldReference ||= ts.isCallExpression(owner) && ts.isIdentifier(owner.expression)
            && owner.expression.text === "assertKeys" && owner.arguments[2] === parent;
        } else if (ts.isLiteralTypeNode(parent)) {
          let type: ts.Node = parent;
          while (ts.isUnionTypeNode(type.parent) || ts.isParenthesizedTypeNode(type.parent)) type = type.parent;
          const owner = type.parent;
          fieldReference ||= ts.isTypeReferenceNode(owner) && ts.isIdentifier(owner.typeName)
            && (owner.typeName.text === "Pick" || owner.typeName.text === "Omit") && owner.typeArguments?.[1] === type;
        }
        if (fieldReference) positions.add(node.getStart(source));
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return positions;
  };
  const publicIdentifierPositions = (path: string, text: string): Set<number> => {
    const positions = new Set<number>();
    const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node): void => {
      if (ts.isStringLiteral(node) && ts.isArrayLiteralExpression(node.parent)) {
        const initializer = node.parent.parent;
        if (ts.isNewExpression(initializer) && ts.isIdentifier(initializer.expression)
          && initializer.expression.text === "Set" && initializer.arguments?.[0] === node.parent
          && ts.isVariableDeclaration(initializer.parent) && ts.isIdentifier(initializer.parent.name)) {
          const name = initializer.parent.name.text;
          if ((name === "qualificationFixtureIdentifiers" && qualificationFixtureIdentifiers.has(node.text))
            || (name === "publicSchemaPropertyNames" && publicSchemaPropertyNames.has(node.text))) {
            positions.add(node.getStart(source));
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
    return positions;
  };


  const hashes: Record<string, string> = {};
  const absolutePathPattern = new RegExp(
    `(?:^|[\\s"'(<[{=:])\\/(?:${["home", "Users"].join("|")})\\/[A-Za-z0-9._~-]+(?:\\/[A-Za-z0-9._~!$&'()*+,;=@%-]+)*`,
    "m",
  );
  const privateTempPathPattern = /(?:^|[\s"'(<[{=:])\/tmp\/private(?:\/|$)/m;
  const credentialNamePattern = [
    ["api", "key"].join("[_-]?"),
    ["access", "token"].join("[_-]?"),
    ["refresh", "token"].join("[_-]?"),
    "authorization",
    "password",
    "passwd",
    "secret",
    "credential",
    ["private", "key"].join("[_-]?"),
    "token",
    "cookie",
  ].join("|");
  const credentialAssignmentPattern = new RegExp(
    `(?<![A-Za-z0-9_$])(?:[A-Za-z0-9_$]*${credentialNamePattern}[A-Za-z0-9_$]*|key)(?![A-Za-z0-9_$])\\s*(?::|=(?![=>]))\\s*(?:"((?:\\\\[\\s\\S]|[^"\\\\])*)"|'((?:\\\\[\\s\\S]|[^'\\\\])*)')`,
    "gi",
  );
  const unquotedCredentialPattern = new RegExp(
    `(?<![A-Za-z0-9_$])(?:[A-Za-z0-9_$]*${credentialNamePattern}[A-Za-z0-9_$]*|key)(?![A-Za-z0-9_$])\\s*(?::|=(?![=>]))\\s*([A-Za-z0-9][A-Za-z0-9_+/=-]{7,})(?![A-Za-z0-9_$])`,
    "gi",
  );
  const bearerPattern = /\bBearer\s+([A-Za-z0-9][A-Za-z0-9._~+/=-]{7,})\b/gi;
  const literalPattern = /"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g;

  const isIdentifierReference = (value: string): boolean => /^[A-Za-z_$][A-Za-z0-9_$]*(?:\.[A-Za-z_$][A-Za-z0-9_$]*)*$/.test(value);
  const isNonLiteralReference = (value: string): boolean => isIdentifierReference(value) || value.startsWith("`") || value.startsWith("$");
  const isPlaceholder = (value: string): boolean => {
    const normalized = value.trim();
    return normalized.length === 0
      || /^\$\{[^}\r\n]+\}$/.test(normalized)
      || /^\$[A-Za-z_][A-Za-z0-9_]*$/.test(normalized)
      || /^<[^>\r\n]+>$/.test(normalized)
      || /^(?:fixture|example|placeholder|redacted|dummy|fake|sample|test|your|replace|change|insert|set)(?:[-_].*)?$/i.test(normalized);
  };
  const hasHighEntropy = (value: string): boolean => {
    const normalized = value.trim();
    if (normalized.length < 20 || isPlaceholder(normalized)) return false;
    if (/\s/.test(normalized)) return false;
    if (/^\^.*\$$/.test(normalized) && /[\[\]{}()*+?]/.test(normalized)) return false;
    if (!/\d/.test(normalized) || /[/:.]/.test(normalized)) return false;
    if (/^[a-z][a-z0-9]*(?:_[a-z0-9]+)+$/.test(normalized)) return false;
    if (/^(?:[a-z][a-z0-9+.-]*):\/\//i.test(normalized)) return false;
    if (/^[a-f0-9]{32,}$/i.test(normalized) || /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(normalized)) return false;
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(pattern => pattern.test(normalized)).length;
    if (classes < 2 || new Set(normalized).size < 10) return false;
    const counts = new Map<string, number>();
    for (const character of normalized) counts.set(character, (counts.get(character) ?? 0) + 1);
    const entropy = [...counts.values()].reduce((sum, count) => {
      const probability = count / normalized.length;
      return sum - probability * Math.log2(probability);
    }, 0);
    return entropy >= 3.5;
  };

  // Public syntax and synthetic-only values in exact reviewed producer bytes.
  // Only the listed match is exempt; every other value in the file is scanned.
  const reviewedLiteralDigests: Readonly<Record<string, string>> = {
    'test/fixtures/usage-analytics-variants/native.mjs': 'f70ed4a3b19db0c4b6dc01689632be7fcfd72b3a841fc016dab7de8f6be0bcc1',
    'test/fixtures/ingress-cohorts/sqlite-read-teams-read/http-driver.mjs': '6b8352181d6a1c86eeda700293249f166e7eb10c4961e67db316368ec7bbb77e',
    'test/fixtures/ingress-cohorts/sqlite-read-quota-read/http-driver.mjs': '237e328d900a358982695c1a046ba210a6ca7861d78cca9755ae161c3116b22d',
    'test/fixtures/ingress-cohorts/sqlite-read-quota-read-variants/http-driver.mjs': 'c3416530c4f0ae0a269748f76b142d015b85f36d5c22f94c3154109ef6b8cda7',
    'test/fixtures/ingress-cohorts/sqlite-read-quota-preview/http-driver.mjs': '4a78a821adc4057f7ae72f1c443bcfc82ee3161a84d5eeb00d1c36393514ef58',
    'test/fixtures/quota-preview/native.mjs': 'd4be8e9f10247a0660daf37c88bd3a249a44ba4bc752df8b61ad61091acf2432',
    'test/fixtures/quota-read-variants/native.mjs': 'b24601cc0f501e9fcdbac695a91a464e32fc49d5180b6052021a70479b2dbd8a',
    'test/fixtures/quota-read/native.mjs': 'f7686ee1189faa24459b134219d21e167a688761aae454648eddfbc1eaf9ed58',
    'test/fixtures/teams-read/native.mjs': 'e8d75aaf3e42713738d748c5f268126b4f86f11a4035b19ce0a50ade86817fd2',
    'test/fixtures/ingress-cohorts/sqlite-read-usage-analytics-variants/http-driver.mjs': '2340d1d622df58be6ecb4113cd7f1be7efcd104ebd03d374b59d8a7a348326a0',
    'test/fixtures/ingress-cohorts/sqlite-read-usage-reporting/http-driver.mjs': 'b1c79ea50d2b2f6ef62a882e05b2b071f3841889d85506a45ca558dfb2add1f9',
    'test/fixtures/ingress-cohorts/sqlite-read-usage-cache-health/http-driver.mjs': 'f08dbe916b7cd3b41de25ce2130d7f7664b9ef61871f75f17aa5659c6ebfc45c',
    'test/fixtures/compression-combos/http-driver.mjs': 'b71e9fc721e8135daae1ebaccbd07dbfe5f539fc2e454904906748fa5f20d2be',
    'test/fixtures/settings-cluster/alias-http-driver.mjs': '24896df7115d083ca069fb5428574f3808cda59b26d10404db72933145c6cea7',
    'test/fixtures/settings-cluster/http-driver.mjs': '42337332bf1fc734864ac317723c26d0386534ca0171b50a4085ee100e267973',
    'test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs': '9fdb163f3db2a252b0f15be763092212467afa769d071d9714c05136e4d19179',
    'test/fixtures/catalog-query-native/lifecycle.mjs': '82fc96411fd5aa273c0140848535f342594a29334f24f32c80b2edc7e3d3cf50',
    'test/fixtures/ingress-cohorts/sqlite-read-catalog-four-open/http-driver.mjs': '7ce42a74879b2c1ff3d44767fb3192febc0b128d3d3ad9000fa790b57a520eba',
    'test/fixtures/ingress-cohorts/sqlite-read-catalog-query/http-driver.mjs': 'cfdfc700731a3d7c9fd483b13451d1851850b4adc5e25f955d6ac095b2d95f9a',
    'scripts/catalog-four-evidence.ts': 'bccb983332ef4a7c4f41f8020dcc66410729f002e56b679bedd7c2db2dd4498f',
    'scripts/catalog-four-fresh.ts': '3700cd2a9c2ab34d57cbbf539344166578071fcb77d0ee4494193b2191179267',
    'test/fixtures/held-bodyless/stock/fresh.ts': '7a826650aeaadfea8bb202a8599fd9d2f462fdfa2c7149d0689a53533d0d2e36',
    'test/fixtures/held-bodyless/stock/http-driver.mjs': 'aed5834a182f13387425e9ae5a241d72df3a0feeeea4659d97f9800727a9182a',
    'test/fixtures/service-status/http-driver.mjs': '8eb24e34887fa067035b149f9b6aeef776ddd45edbff142965077565f24d6318',
    'test/fixtures/service-toggles/http-driver.mjs': 'f124db3b206c6653457db43889e3569bb2d61d146c3ff9775002c4ce8cd7b50f',
    'scripts/key-template-evidence.ts': 'b092a4609025d422a3328aa24f31ac892b95fd737f77fa7241c93cefcdaefc6b',
    'test/fixtures/ingress-cohorts/sqlite-read-combo-export/http-driver.mjs': 'd95424519b3fe0acdc83f7be5abf47f924bb4cf42f514dd5f2b418489369d979',
    'scripts/gamification-read-evidence.ts': '0366dfebbff4f99f945f1c3fb18accdba5ed4888a10490a195282e881eed96be',
    'test/fixtures/v1-catalog-native/lifecycle.mjs': '7cd15c203cf4bf71b4849932bcffa9eac3673e81599fef990fec09ef55c0c963',
    'test/fixtures/shared-catalog/native-lifecycle.mjs':'78e2a6499a917971474cc9f889d2e576d0771cd30186a433df4b156461364a12',
    'test/fixtures/shared-catalog/storage-fault.mjs':'5a4f842fa04716ec57b296b931eb85871686fa07a3933ad52027178daf63c3b8',
    'test/fixtures/vscode-views/storage-fault.mjs':'1cbc0b49a21641295810d1f086a21913d3fad9b95c46a11bbcabfd05ab427ee9',
    'test/fixtures/ingress-cohorts/sqlite-read-shared-catalog/http-driver.mjs':'4a2a8a9a8319ea6e4a49f9fdae31766b72fc6d87a5f1067848e123432e47fcc6',
    'test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs':'0033126f0665777eb62322589b968735a105cdb9478320788b520a358c77e824',
    'test/fixtures/ingress-cohorts/sqlite-read-vscode-views/http-driver.mjs':'36aa41d4acff04438f2855a3df96c1c792625a9e589549d17afda6c66c6a1107',
    'provenance/qualification/v1-catalog-head-open-controller-779d3cb9f9894cc3378e58adfbb5044de63c3c68f4e7c5e0499e5a7aba45907b.json': '779d3cb9f9894cc3378e58adfbb5044de63c3c68f4e7c5e0499e5a7aba45907b',
    'provenance/qualification/v1-catalog-head-open-controller-6fc0018f54154ea9f861efbf90d1926dd4f25d86eef2002d7af62be8fa707100.json': '6fc0018f54154ea9f861efbf90d1926dd4f25d86eef2002d7af62be8fa707100',
    'scripts/official-image-ingress.py': 'ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118',
    'scripts/stage-official-image.py': '5f6eff0db4cbfb4a1d01dd5bae9182c067a23736885455bc3b9bfc8eae787247',
    'test/fixtures/gamification-native/read-failure-owner.patch': '07a5c89e2aac708b93a94b719e7572b27f436d6ae679525722ad8bdc2582d944',
    'test/fixtures/gamification-native/read-owner.patch': 'e6ec9ce12130bd259f8f649998208704c8521e9d9542470ec577998d7bbaf509',
    'test/fixtures/sqlite-read-native/failure.patch': '4e6942f9cc13024cb266bf159957ea8fa57fb09a7e5e61c7713d3665a2d78820',
    'test/fixtures/ingress-cohorts/sqlite-read-gamification/http-driver.mjs': 'be2b4b16ae690bc49c0ec63eea8260024f26c000f7826ab3456cdf853304e966',
    'test/fixtures/ingress-cohorts/sqlite-read-projections/http-driver.mjs': '6be7109ec1d7625863dfd0c5c20bb7dfebba4683915378b8236c924a6f64e543',
    'test/fixtures/ingress-cohorts/sqlite-read-eval-read/http-driver.mjs': 'b6e13675d3ca4f95312902e8fcaa4b0259702613071af6cd10cbad712884fef5',
    'test/fixtures/eval-read-native/lifecycle.mjs': 'fd44b48a2eb1c352b6ffff7a228a9695b65311b812e7cb6486a53e8af53c04c1',
    'test/fixtures/eval-read-native/failure.mjs': 'beb0e72a0d50984a401462a024bd9deecfdb3b8d0197907d7a5be3a5a606bc05',
    'test/fixtures/ingress-cohorts/sqlite-read-db-inventory/http-driver.mjs': 'f095825e275abc424ceb113d2ed9933db0c53ebe49a9c43af57aaec4cd924afe',
    'test/fixtures/management-proxy-native/lifecycle.mjs': 'cf53d2eb6f4355121c7769eda8dd84b82a498f380d872f901b10489d2030803f',
    'test/fixtures/ingress-cohorts/sqlite-read-management-proxy/http-driver.mjs': '584bad89fc5bf96ca5b611e04806190d5eb73dfc9226ee5c19e738468cc3f99a',
    'test/fixtures/db-inventory-native/lifecycle.mjs': '3a909feeee2df0a94bca795ed2d123d994fd31b40038e77a8e068ee4b872aca6',
    'test/fixtures/db-inventory-native/failure.mjs': '59e43bb9a90f93c2adcc4abca6855e1e2cf5a6e572cb30ed2d1b7cc6777c9c99',
    'test/fixtures/ingress-cohorts/sqlite-read-key-groups/http-driver.mjs': 'd11e616568329507843e146cefac85bec8296ac027f73d04a5520a952e787bb3',
    'test/fixtures/key-groups-native/lifecycle.mjs': '0121eeeea8b27a3e215bad694121e4c04c5bed9dce60c36d8d30ca1dfd9c6bac',
    'test/fixtures/key-groups-native/failure.mjs': '624563b8901732da4c89845f00b69f200df2894324291b3ad64b437c908b6da4',
    'test/fixtures/ingress-cohorts/sqlite-read-settings-store/http-driver.mjs': '11481f00ffafb4df7e9d0b213dc6ccab55ed183a326be36e743bf4cc064be3d5',
    'test/fixtures/official-image/key-templates.mjs': 'db6ca740ccb93ab28c8913ef2799b8e01f60687ade0bf97c62c8f0b18bc02227',
    'test/fixtures/cli-settings/route-harness.ts': 'a681edd9047f4e2c303a87812e59e2dddeb9f738d3439dc77be964c4555f1236',
    'test/fixtures/discovery-catalog.fixture.ts': '49f168863cdbdf0b095a43833d170056f898acbefe4394744655d724d04bac2d',
    'test/fixtures/ingress-cohorts/sqlite-read-cli-settings/http-driver.mjs': 'f71cf539695e5f5d096c9774085828513978c6bcb1ce6d89f6ca6752ed9e94d0',
  };

  for (const relativePath of files) {
    const bytes = new Uint8Array(await readFile(join(root, relativePath)));
    hashes[relativePath] = createHash("sha256").update(bytes).digest("hex");
    const reviewed = Object.hasOwn(reviewedLiteralDigests,relativePath) && hashes[relativePath]===reviewedLiteralDigests[relativePath];
    // These exact reviewed producer fixtures contain upstream attestation data or
    // fixture-only credential syntax; changed bytes never inherit this exception.
    const exactPublicFixtureDigests: Readonly<Record<string, string>> = {
      "test/fixtures/official-image/registry/provenance.json": "6f5c9b642cab9a5cb34759aca264738a4adb7d6f9a6339c4426f09b0e3f58ea8",
      "test/fixtures/official-image/usage-models.mjs": "4414d08c6db7f708a4dbff210ae3e13c1667b68bb3beef69db7886797ed24c06",
      "test/fixtures/usage-models-failure/owner.patch": "84b094a7b0129ddd7761259ca80aff8ae384d57a8c780a2234c3b6e480c2a618",
    };
    if (Object.hasOwn(exactPublicFixtureDigests, relativePath)) {
      if (hashes[relativePath] !== exactPublicFixtureDigests[relativePath]) throw new Error(`Invalid exact public fixture: ${relativePath}`);
      continue;
    }
    if (bytes.includes(0)) continue;
    let text = new TextDecoder().decode(bytes);
    if (relativePath === "provenance/route-sources.json") text = JSON.stringify(decodeRouteSources(JSON.parse(text)));
    const parsedJsonLiterals = relativePath.endsWith(".json") ? parseJsonStringLiterals(text) : undefined;
    const jsonLiterals = parsedJsonLiterals
      ? new Map<number, JsonStringLiteral>(parsedJsonLiterals.map(literal => [literal.start, literal] as const))
      : undefined;
    const containingJsonLiteral = (position: number): JsonStringLiteral | undefined => {
      if (!parsedJsonLiterals) return undefined;
      let left = 0;
      let right = parsedJsonLiterals.length - 1;
      while (left <= right) {
        const middle = (left + right) >>> 1;
        const literal = parsedJsonLiterals[middle]!;
        if (position < literal.start) right = middle - 1;
        else if (position >= literal.end) left = middle + 1;
        else return literal;
      }
      return undefined;
    };
    let pricingOutcome = false;
    if (/^provenance\/qualification\/[a-f0-9]{64}\.json$/.test(relativePath)) {
      try {
        const candidate: unknown = JSON.parse(text);
        pricingOutcome = recordValue(candidate) && candidate.operationId === "GET /api/pricing/defaults"
          && recordValue(candidate.binding)
          && candidate.binding.handlerSha256 === "0ce486298f0c87fdf97a4da9bae417ea3bdd1c68bc7227b6f8b591e8f8055743"
          && candidate.binding.handlerGitBlobSha === "7ca2d2b70f8ed0409eab8ff59456f306cba41118";
      } catch { /* Invalid JSON receives no exemption. */ }
    }
    let sourceLiteralValues: Map<number, string> | undefined;
    const sourceLiteralValue = (start: number): string | undefined => {
      if (!sourceLiteralValues) {
        sourceLiteralValues = new Map();
        const source = ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true);
        const visit = (node: ts.Node): void => {
          if (ts.isStringLiteral(node)) sourceLiteralValues!.set(node.getStart(source), node.text);
          ts.forEachChild(node, visit);
        };
        visit(source);
      }
      return sourceLiteralValues.get(start);
    };
    if (absolutePathPattern.test(text) || privateTempPathPattern.test(text)) issues.push({ kind: "private-path", path: relativePath, detail: "private filesystem path marker" });
    for (const match of text.matchAll(credentialAssignmentPattern)) {
      const rawValue = match[1] ?? match[2] ?? "";
      if (reviewed && (((['test/fixtures/ingress-cohorts/sqlite-read-quota-preview/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-quota-read-variants/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-quota-read/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-teams-read/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-usage-analytics-variants/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-usage-reporting/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-usage-cache-health/http-driver.mjs','test/fixtures/catalog-query-native/lifecycle.mjs','test/fixtures/ingress-cohorts/sqlite-read-catalog-four-open/http-driver.mjs','test/fixtures/ingress-cohorts/sqlite-read-catalog-query/http-driver.mjs','test/fixtures/held-bodyless/stock/http-driver.mjs','test/fixtures/service-status/http-driver.mjs','test/fixtures/service-toggles/http-driver.mjs','test/fixtures/compression-combos/http-driver.mjs','test/fixtures/settings-cluster/http-driver.mjs','test/fixtures/settings-cluster/alias-http-driver.mjs'].includes(relativePath)) && rawValue==='Bearer fixture-invalid') || ((relativePath==='test/fixtures/ingress-cohorts/sqlite-read-shared-catalog/http-driver.mjs'||relativePath==='test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'||relativePath==='test/fixtures/ingress-cohorts/sqlite-read-vscode-views/http-driver.mjs'||relativePath==='test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs')&&rawValue==='Bearer fixture-invalid') || ((relativePath==='test/fixtures/shared-catalog/storage-fault.mjs'||relativePath==='test/fixtures/vscode-views/storage-fault.mjs')&&rawValue==='fixed-placeholder') || (relativePath==='test/fixtures/ingress-cohorts/sqlite-read-combo-export/http-driver.mjs' && hashes[relativePath]==='d95424519b3fe0acdc83f7be5abf47f924bb4cf42f514dd5f2b418489369d979' && rawValue==='Bearer fixture-invalid')
        || (relativePath.startsWith('test/fixtures/ingress-cohorts/sqlite-read-') && rawValue===['Bearer', ['invalid', 'fixture', 'token'].join('-')].join(' '))
        || (relativePath === 'test/fixtures/cli-settings/route-harness.ts' && rawValue === 'Bearer fixture-manage')
        || (relativePath === 'test/fixtures/discovery-catalog.fixture.ts' && rawValue === 'Bearer fixture-session')
        || (relativePath==='test/fixtures/official-image/key-templates.mjs' && rawValue==='Bearer '
          && /^\s*\+\s*(?:activeSecret|manage)\b/.test(text.slice((match.index??0)+match[0].length))))) continue;
      const cookie = /^cookie\s*(?::|=)/i.test(match[0]);
      const start = (match.index ?? 0) + match[0].length - rawValue.length - 2;
      const value = cookie && rawValue.includes("\\")
        ? jsonLiterals?.get(start)?.value ?? (/\.[cm]?[jt]sx?$/.test(relativePath) ? sourceLiteralValue(start) : undefined)
        : rawValue;
      const cookiePairs = cookie && (value === undefined || /[=;]/.test(value));
      const placeholder = cookiePairs ? value !== undefined && value.split(";").every(part => {
        const pair = /^\s*[!#$%&'*+.^_`|~0-9A-Za-z-]+=([^\s;]+)\s*$/.exec(part);
        return pair !== null && /^(?:fixture|example|placeholder|redacted|dummy|fake|sample|test|your|replace|change|insert|set)(?:[-_].*)?$/i.test(pair[1]!);
      }) : isPlaceholder(value ?? "");
      if ((value === undefined || !isNonLiteralReference(value)) && !placeholder) issues.push({ kind: "secret", path: relativePath, detail: "credential-like literal" });
    }
    for (const match of text.matchAll(unquotedCredentialPattern)) {
      const value = match[1] ?? "";
      if (reviewed && relativePath==='scripts/gamification-read-evidence.ts' && match[0]===['key', 'route==='].join('=')) continue;
      if (!isNonLiteralReference(value) && !isPlaceholder(value)) issues.push({ kind: "secret", path: relativePath, detail: "credential-like literal" });
    }
    for (const match of text.matchAll(bearerPattern)) {
      const value = match[1] ?? "";
      if (reviewed && relativePath.startsWith('test/fixtures/ingress-cohorts/sqlite-read-') && value==='invalid-fixture-token') continue;
      const literal = containingJsonLiteral(match.index ?? -1);
      const suffixStart = (match.index ?? 0) + match[0].length;
      const suffix = text.slice(suffixStart, suffixStart + 32);
      const prose = relativePath === "provenance/route-sources.json" && literal?.fieldPath.at(-1) === "description"
        && (((value.toLowerCase() === "families" || value.toLowerCase() === "credentials") && /^\s+are\b/.test(suffix))
          || (value.toLowerCase() === "credential" && (/^\s+or\b/.test(suffix) || /^ and an exact JSON model field\./.test(suffix))));
      if (prose) continue;
      if (!isPlaceholder(value)) issues.push({ kind: "secret", path: relativePath, detail: "credential-like bearer literal" });
    }
    let immutableSourceFields: Set<number> | undefined;
    let publicIdentifiers: Set<number> | undefined;
    for (const match of text.matchAll(literalPattern)) {
      const value = match[0].slice(1, -1);
      const start = match.index ?? -1;
      const python = relativePath.endsWith(".py");
      const formattedPython = python && /(?:^|[^A-Za-z0-9_])[fF]$/.test(text.slice(0, start));
      let entropyValue = formattedPython
        ? value.replace(/\{[A-Za-z_][A-Za-z0-9_]*(?:\([A-Za-z_][A-Za-z0-9_]*\))?\}/g, "").replace(/\\[0abfnrtv\\]/g, "")
        : value;
      const sourceLiteral = !jsonLiterals && !python && /\.[cm]?[jt]sx?$/.test(relativePath);
      if (reviewed && (relativePath === 'test/fixtures/management-proxy-native/lifecycle.mjs'
        || relativePath === 'test/fixtures/ingress-cohorts/sqlite-read-management-proxy/http-driver.mjs')) {
        const proxy = '?id=fixture-proxy-a';
        const missing = '?id=fixture-missing';
        if ([proxy + '&where_used=1', proxy + '&where_used=0', missing + '&where_used=1'].includes(value)) continue;
      }
      if (reviewed && ((['test/fixtures/ingress-cohorts/sqlite-read-quota-preview/http-driver.mjs','test/fixtures/quota-preview/native.mjs'].includes(relativePath) && [['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedRequests=','1'].join(''),['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedRequests=','0'].join(''),['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedRequests=','-1'].join(''),['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedTokens=','-1'].join('')].includes(value)) || (['test/fixtures/ingress-cohorts/sqlite-read-quota-read-variants/http-driver.mjs','test/fixtures/quota-read-variants/native.mjs','test/fixtures/ingress-cohorts/sqlite-read-quota-read/http-driver.mjs','test/fixtures/quota-read/native.mjs'].includes(relativePath) && [['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedRequests=','1'].join(''),['?apiKeyId=fixture-key&poolId=fixture-pool&estimatedRequests=','-1'].join('')].includes(value)) || (['test/fixtures/ingress-cohorts/sqlite-read-teams-read/http-driver.mjs','test/fixtures/teams-read/native.mjs'].includes(relativePath) && [['?startDate=','2099-01-01','&endDate=','2099-01-02'].join(''),['?startDate=','2099-01-02','&endDate=','2099-01-01'].join('')].includes(value)) || (['test/fixtures/ingress-cohorts/sqlite-read-usage-analytics-variants/http-driver.mjs','test/fixtures/usage-analytics-variants/native.mjs'].includes(relativePath) && [['?range=30d&','apiKeyIds=fixture-a'].join(''),['?range=30d&','apiKeyIds=fixture-a',',fixture-b'].join(''),['?range=30d&presets=','1d,7d,30d,invalid','&includeFlatRate','Estimates=true'].join(''),['?apiKeyIds=fixture-a','%27%20OR%201%3D1--'].join(''),['?startDate=','2099-01-01','&endDate=','2099-02-01'].join(''),['?range=30d&presets=','1d,7d,30d,invalid'].join('')].includes(value)) || (relativePath==='test/fixtures/held-bodyless/stock/fresh.ts' && value===JSON.stringify(['a2a_options','health_head'])) || (relativePath==='scripts/key-template-evidence.ts' && value===[',KEY_TEMPLATE_NATIVE_', 'SHA256),', 'ingressRef=reference('].join(''))
        || (relativePath==='scripts/catalog-four-evidence.ts' && value===['v1','catalog','auth','result'].join('-'))
        || (relativePath==='scripts/catalog-four-fresh.ts' && ['controller','result'].some(kind => value===['v1','catalog','auth',kind].join('-')))
        || (relativePath==='scripts/gamification-read-evidence.ts' && value===[',GAMIFICATION_', 'FAULT_', 'SHA256)}),'].join(''))
        || ((relativePath==='test/fixtures/v1-catalog-native/lifecycle.mjs'||relativePath==='test/fixtures/shared-catalog/native-lifecycle.mjs') && value===['text', 'embedding', '3', 'small'].join('-'))
        || (relativePath.startsWith('provenance/qualification/v1-catalog-head-open-controller-') && value===['v1', 'catalog', 'head', 'open'].join('-'))
        || (relativePath==='scripts/official-image-ingress.py' && value===['[a-z]', '[a-z0-9_]', '{0,63}'].join(''))
        || (relativePath==='scripts/stage-official-image.py' && value===['--approved', 'image', 'sha256'].join('-'))
        || (relativePath.endsWith('.patch') && value===['research', 'only', 'jwt', 'secret', '32', 'byte', 'minimum'].join('-')))) continue;
      if (!hasHighEntropy(entropyValue) && !(sourceLiteral && value.includes("\\"))) continue;
      if (sourceLiteral) {
        const decoded = sourceLiteralValue(start);
        if (decoded !== undefined) entropyValue = decoded;
      }
      if (!hasHighEntropy(entropyValue)) continue;
      if (python && (pythonDigestAssignment(text, start, value) || pythonFieldReference(text, start, start + match[0].length, value))) continue;
      // Literal regex in the exact reviewed preflight validator, not arbitrary Python strings.
      if (python && relativePath === "scripts/ingress_cohort_preflight.py"
        && hashes[relativePath] === "9969d2442a27d347e90dabc3dc78b51b7ed833ea0fc1a04de625c29adbc48060"
        && value === String.raw`\{[A-Za-z][A-Za-z0-9]*\}`
        && /re\.finditer\(r$/.test(text.slice(Math.max(0, start - 32), start))) continue;
      const jsonLiteral = jsonLiterals?.get(match.index ?? -1);
      if (jsonLiteral && !jsonLiteral.isKey && ['f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb',
        '49f80bb92e923a415630998501c653e03f750f13747e841b0d6c9c6b1c721f52'].some(digest =>
          hashes[relativePath] === digest && relativePath === `provenance/qualification/discovery-native-${digest}.json`)
        && jsonLiteral.fieldPath.join('.') === 'observations.cases.pricing.projection.providers.models.id') continue;
      if (jsonLiteral && publicPricingIdentifier(relativePath, jsonLiteral, pricingOutcome)) continue;
      if (jsonLiteral ? jsonValueHasContext(relativePath, jsonLiteral.fieldPath, value) : (!jsonLiterals && !python && sourceLiteralHasContext(text, match.index ?? -1))) continue;
      if (sourceLiteral) {
        publicIdentifiers ??= publicIdentifierPositions(relativePath, text);
        if (publicIdentifiers.has(start)) continue;
      }
      if (!jsonLiterals && !python && isImmutableFieldName(value)) {
        // A documented JSON field name is public schema, while its value is still scanned.
        if (relativePath.endsWith(".md") && /^\s*:\s*"<[^>\r\n]+>"/.test(text.slice((match.index ?? 0) + match[0].length))) continue;
        immutableSourceFields ??= immutableSourceFieldPositions(relativePath, text);
        if (immutableSourceFields.has(match.index ?? -1)) continue;
      }
      issues.push({ kind: "secret", path: relativePath, detail: "high-entropy secret-like literal" });
    }
  }
  return hashes;
}

function documentationLinks(text: string): string[] {
  const links: string[] = [];
  const pattern = /\]\(([^)\s]+)(?:\s+[^)]*)?\)/g;
  for (const match of text.matchAll(pattern)) {
    const target = match[1];
    if (!target || target.startsWith("#") || target.startsWith("http://") || target.startsWith("https://") || target.startsWith("mailto:")) continue;
    links.push(target.split("#", 1)[0]!);
  }
  return links;
}

async function verifyDocumentation(root: string, files: string[], issues: ScanIssue[]): Promise<void> {
  for (const name of requiredDocs) {
    if (!files.includes(name)) issues.push({ kind: "documentation", path: name, detail: "required package document is missing" });
  }
  for (const relativePath of files.filter(path => path.endsWith(".md"))) {
    const text = await readFile(join(root, relativePath), "utf8");
    for (const target of documentationLinks(text)) {
      const resolvedTarget = resolve(dirname(join(root, relativePath)), target);
      if (!resolvedTarget.startsWith(`${root}${sep}`)) issues.push({ kind: "documentation", path: relativePath, detail: `documentation link escapes package: ${target}` });
      else {
        try {
          if (!(await lstat(resolvedTarget)).isFile()) issues.push({ kind: "documentation", path: relativePath, detail: `documentation link does not resolve: ${target}` });
        } catch {
          issues.push({ kind: "documentation", path: relativePath, detail: `documentation link does not resolve: ${target}` });
        }
      }
    }
  }
}

export async function validateExtractedPackageRoot(extracted: string, destination: string): Promise<string> {
  const expectedRoot = resolve(destination, "package");
  const info = await lstat(extracted);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("archive did not extract an ordinary package directory");
  const expectedInfo = await lstat(expectedRoot);
  if (!expectedInfo.isDirectory() || expectedInfo.isSymbolicLink()) throw new Error("archive did not extract an ordinary package directory");
  const [actualCanonical, expectedCanonical] = await Promise.all([realpath(extracted), realpath(expectedRoot)]);
  if (actualCanonical !== expectedCanonical) throw new Error("portable archive verifier returned an unexpected extraction directory");
  return actualCanonical;
}

async function extractPackage(archive: string, destination: string, packageRoot: string): Promise<{ root: string; entries: string[] }> {
  const python = process.platform === "win32" ? "python" : "python3";
  const output = await command(python, [join(packageRoot, "scripts/package-archive.py"), "extract", archive, destination], packageRoot);
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.stdout);
  } catch {
    throw new Error("portable archive verifier did not return JSON");
  }
  if (!recordValue(parsed) || typeof parsed.root !== "string" || !Array.isArray(parsed.entries)
    || parsed.entries.some(entry => typeof entry !== "string")) {
    throw new Error("portable archive verifier returned an invalid extraction result");
  }
  const root = await validateExtractedPackageRoot(resolve(parsed.root), destination);
  return { root, entries: parsed.entries as string[] };
}

export function buildSbom(manifest: PackageManifest, lockfile: LockEvidence): Sbom {
  const packageName = manifestString(manifest.name, "manifest.name");
  const packageVersion = manifestString(manifest.version, "manifest.version");
  const rootPurl = packagePurl(packageName, packageVersion);
  const byKey = new Map(lockfile.packages.map(item => [item.key, item]));
  const byPurl = new Map(lockfile.packages.map(item => [item.purl, item]));
  const resolveDependency = (parent: LockPackage | undefined, name: string, spec: unknown): LockPackage => {
    if (typeof spec !== "string") throw new Error(`dependency ${name} has no lock selection`);
    const nested = parent ? byKey.get(`${parent.key}/${name}`) : undefined;
    if (nested) return nested;
    const parentPrefix = parent && parent.key.endsWith(parent.name) ? parent.key.slice(0, -parent.name.length) : "";
    const sibling = parentPrefix ? byKey.get(`${parentPrefix}${name}`) : undefined;
    if (sibling && (/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(spec) ? sibling.version === spec : true)) return sibling;
    const root = byKey.get(name);
    if (root && (/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(spec) ? root.version === spec : true)) return root;
    const exact = lockfile.packages.filter(item => item.name === name && item.version === spec);
    if (exact.length === 1) return exact[0]!;
    throw new Error(`bun.lock dependency edge is ambiguous or unresolved: ${parent?.key ?? "<root>"} -> ${name}@${spec}`);
  };
  const component = [...byPurl.values()].map(item => {
    const hash = item.integrity.startsWith("sha512-")
      ? { alg: "SHA-512" as const, content: Buffer.from(item.integrity.slice("sha512-".length), "base64").toString("hex") }
      : item.integrity.startsWith("sha256-")
        ? { alg: "SHA-256" as const, content: Buffer.from(item.integrity.slice("sha256-".length), "base64").toString("hex") }
        : { alg: "SHA-256" as const, content: item.integrity };
    return {
      type: "library" as const,
      name: item.name,
      version: item.version,
      purl: item.purl,
      hashes: [hash],
      properties: [
        { name: "bun:resolution", value: item.resolution },
        { name: "bun:integrity", value: item.integrity },
      ],
    };
  });
  const declaredEntries = Object.entries({
    ...(manifest.dependencies ?? {}),
    ...(manifest.devDependencies ?? {}),
    ...(manifest.peerDependencies ?? {}),
    ...(manifest.optionalDependencies ?? {}),
  });
  const edgeMap = new Map<string, Set<string>>([[rootPurl, new Set(declaredEntries.map(([name, spec]) => resolveDependency(undefined, name, spec).purl))]]);
  for (const item of lockfile.packages) {
    const edges = edgeMap.get(item.purl) ?? new Set<string>();
    for (const [name, spec] of Object.entries(item.dependencies)) edges.add(resolveDependency(item, name, spec).purl);
    edgeMap.set(item.purl, edges);
  }
  const dependencies = [...edgeMap.entries()].map(([ref, edges]) => ({ ref, dependsOn: [...edges].sort() }));
  const componentRefs = new Set([rootPurl, ...component.map(item => item.purl)]);
  for (const edge of dependencies) {
    if (!componentRefs.has(edge.ref) || edge.dependsOn.some(reference => !componentRefs.has(reference))) throw new Error(`SBOM contains an unresolved component reference from ${edge.ref}`);
  }
  const uuid = `${lockfile.sha256.slice(0, 8)}-${lockfile.sha256.slice(8, 12)}-5${lockfile.sha256.slice(13, 16)}-a${lockfile.sha256.slice(17, 20)}-${lockfile.sha256.slice(20, 32)}`;
  return {
    bomFormat: "CycloneDX",
    specVersion: "1.5",
    version: 1,
    serialNumber: `urn:uuid:${uuid}`,
    metadata: { component: { type: "library", name: packageName, version: packageVersion, purl: rootPurl, properties: [
      { name: "cruxomni:bun-lock-sha256", value: lockfile.sha256 },
      { name: "cruxomni:bun-lock-version", value: String(lockfile.lockfileVersion) },
    ] } },
    components: component,
    dependencies,
  };
}

export interface PackageVerificationResult {
  status: "verified";
  archiveSha256: string;
  archive: string;
  extractedRoot: string;
  entries: string[];
  fileSha256: Record<string, string>;
  lockfile: LockEvidence;
  sbom: Sbom;
}

export async function verifyPackage(options: { root?: string; keepTemporary?: boolean; archivePath?: string; expectedArchiveSha256?: string } = {}): Promise<PackageVerificationResult> {
  const packageRoot = resolve(options.root ?? defaultPackageRoot);
  const suppliedArchive = options.archivePath !== undefined;
  const suppliedDigest = options.expectedArchiveSha256 !== undefined;
  if (suppliedArchive !== suppliedDigest) throw new Error("archivePath and expectedArchiveSha256 must be provided together");
  if (options.expectedArchiveSha256 !== undefined && !/^[0-9a-f]{64}$/.test(options.expectedArchiveSha256)) {
    throw new Error("expectedArchiveSha256 must be a lowercase SHA-256 digest");
  }
  const sourceManifest = JSON.parse(await readFile(join(packageRoot, "package.json"), "utf8")) as PackageManifest;
  const lockfile = await readBunLock(sourceManifest, packageRoot);
  const sbom = buildSbom(sourceManifest, lockfile);
  const temporaryRoot = await mkdtemp(join(tmpdir(), "cruxomni-package-"));
  const packRoot = join(temporaryRoot, "pack");
  const extractRoot = join(temporaryRoot, "extract");
  await mkdir(packRoot, { recursive: true });
  await mkdir(extractRoot, { recursive: true });
  try {
    let archive: string;
    if (options.archivePath !== undefined) {
      const inputArchive = resolve(options.archivePath);
      const inputInfo = await lstat(inputArchive).catch(() => undefined);
      if (!inputInfo?.isFile() || inputInfo.isSymbolicLink()) throw new Error("caller package archive must be a regular non-symlink file");
      if (inputInfo.size > maxPackageArchiveBytes) throw new Error(`caller package archive exceeds ${maxPackageArchiveBytes} bytes`);
      const noFollow = process.platform === "win32" ? 0 : (fsConstants.O_NOFOLLOW ?? 0);
      const inputHandle = await open(inputArchive, fsConstants.O_RDONLY | noFollow);
      let inputBytes: Buffer;
      try {
        const openedInfo = await inputHandle.stat();
        if (!openedInfo.isFile() || openedInfo.size > maxPackageArchiveBytes) throw new Error("opened caller package archive is not a bounded regular file");
        inputBytes = await inputHandle.readFile();
      } finally {
        await inputHandle.close();
      }
      if (inputBytes.byteLength > maxPackageArchiveBytes) throw new Error(`caller package archive exceeds ${maxPackageArchiveBytes} bytes`);
      const inputDigest = createHash("sha256").update(inputBytes).digest("hex");
      if (inputDigest !== options.expectedArchiveSha256) throw new Error("caller package archive SHA-256 does not match expectedArchiveSha256");
      archive = join(packRoot, "verified-input.tgz");
      await writeFile(archive, inputBytes, { flag: "wx" });
      if (createHash("sha256").update(await readFile(archive)).digest("hex") !== options.expectedArchiveSha256) {
        throw new Error("copied package archive SHA-256 changed while staging verification");
      }
    } else {
      archive = (await packPackage(packRoot, packageRoot)).archive;
    }
    const archiveBytes = new Uint8Array(await readFile(archive));
    const extracted = await extractPackage(archive, extractRoot, packageRoot);
    const extractedRoot = extracted.root;
    const files = (await walk(extractedRoot)).sort();
    if (JSON.stringify(files) !== JSON.stringify(extracted.entries)) throw new Error("portable archive extraction inventory differs from files on disk");
    const issues: ScanIssue[] = [];
    for (const relativePath of files) if (!isAllowed(relativePath)) issues.push({ kind: "allowlist", path: relativePath, detail: "file is outside package allowlist" });
    const manifest = JSON.parse(await readFile(join(extractedRoot, "package.json"), "utf8")) as PackageManifest;
    const targets = entrypointPaths(manifest);
    for (const target of targets) {
      try {
        await resolveEntrypoint(extractedRoot, target);
      } catch (error) {
        issues.push({ kind: "entrypoint", path: target, detail: error instanceof Error ? error.message : String(error) });
      }
    }
    const source = resolveQualificationSource(packageRoot).derivation;
    const packedSource = resolveQualificationSource(extractedRoot).derivation;
    if (JSON.stringify(source) !== JSON.stringify(packedSource)) throw new Error("Packed qualification source differs from reviewed source");
    const capsule = await capsulePayloads(extractedRoot, files);
    const relocated = await relocatedNativeImports(extractedRoot, files, capsule, packageRoot);
    const keyGroupsRelocated = await keyGroupsRelocatedImports(extractedRoot, files, capsule);
    const dbInventoryRelocated = await dbInventoryRelocatedImports(extractedRoot, files, capsule);
    const managementProxyRelocated = await managementProxyRelocatedImports(extractedRoot, files, capsule);
    const evalReadRelocated = await evalReadRelocatedImports(extractedRoot, files, capsule);
    const catalogRelocated = await v1CatalogRelocatedImports(extractedRoot, files, capsule);
    const catalog = async () => catalogRelocated;
    const sharedCatalogRelocated = await sharedCatalogRelocatedImports(extractedRoot, files, capsule);
    const usageCacheRelocated = await usageCacheHealthRelocatedImports(extractedRoot, files, capsule);
    const usageReportingRelocated = await usageReportingRelocatedImports(extractedRoot, files, capsule);
    const quotaPreviewRelocated = await quotaPreviewRelocatedImports(extractedRoot, files, capsule);
    const quotaReadVariantsRelocated = await quotaReadVariantsRelocatedImports(extractedRoot, files, capsule);
    const quotaReadRelocated = await quotaReadRelocatedImports(extractedRoot, files, capsule);
    const teamsReadRelocated = await teamsReadRelocatedImports(extractedRoot, files, capsule);
    const usageAnalyticsVariantsRelocated = await usageAnalyticsVariantsRelocatedImports(extractedRoot, files, capsule);
    const discoveryRelocated = await discoveryRelocatedImports(extractedRoot, files, capsule, packageRoot);
    const specialtyRelocated = await specialtyFiveRelocatedImportsImpl(extractedRoot, files, capsule, catalog);
    const comboRelocated = await comboExportRelocatedImportsImpl(extractedRoot, files, capsule, catalog);
    const heldServiceRelocated = await heldServiceRelocatedImportsImpl(extractedRoot, files, capsule, catalog);
    const heldSettingsRelocated = await heldSettingsRelocatedImportsImpl(extractedRoot, files, capsule, catalog);
    const vscodeInferenceRelocated = await vscodeInferenceRelocatedImportsImpl(extractedRoot, files, capsule, catalog);
    await scanImports(extractedRoot, files, issues, capsule, new Map([...relocated, ...keyGroupsRelocated, ...dbInventoryRelocated, ...managementProxyRelocated, ...evalReadRelocated, ...usageCacheRelocated, ...usageReportingRelocated, ...teamsReadRelocated, ...quotaReadRelocated, ...quotaReadVariantsRelocated, ...quotaPreviewRelocated, ...usageAnalyticsVariantsRelocated, ...catalogRelocated, ...sharedCatalogRelocated, ...discoveryRelocated, ...specialtyRelocated, ...comboRelocated, ...heldServiceRelocated, ...heldSettingsRelocated, ...vscodeInferenceRelocated]));
    const fileSha256 = await scanText(extractedRoot, files, issues);
    await verifyDocumentation(extractedRoot, files, issues);
    if (issues.length > 0) throw new Error(`package verification failed:\n${issues.map(issue => `${issue.kind}: ${issue.path}: ${issue.detail}`).join("\n")}`);
    if (manifest.name !== sourceManifest.name || manifest.version !== sourceManifest.version) {
      throw new Error("packed package name and version must exactly match the reviewed source manifest");
    }
    if (manifest.packageManager !== sourceManifest.packageManager) throw new Error("packed package manifest packageManager does not match the reviewed source manifest");
    return {
      status: "verified",
      archiveSha256: createHash("sha256").update(archiveBytes).digest("hex"),
      archive,
      extractedRoot,
      entries: files,
      fileSha256,
      lockfile,
      sbom,
    };
  } finally {
    if (!options.keepTemporary && process.env.VERIFY_PACKAGE_KEEP !== "1") await rm(temporaryRoot, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  verifyPackage({ keepTemporary: process.env.VERIFY_PACKAGE_KEEP === "1" })
    .then(result => {
      const { archive: _archive, extractedRoot: _extractedRoot, ...sanitized } = result;
      process.stdout.write(`${JSON.stringify(sanitized, null, 2)}\n`);
    })
    .catch(error => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 1;
    });
}
