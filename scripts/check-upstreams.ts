import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { RUNTIME_ACTIONS } from "../src/runtime-actions.ts";

type JsonObject = Record<string, unknown>;
type ReleaseRecord = {
  id: string;
  repository: string;
  release: JsonObject;
  sourceHashes: JsonObject[];
};

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
type PinnedVerificationOptions = {
  packageRoot?: string;
  provenance?: unknown;
};

const packageRoot = resolve(import.meta.dir, "..");
const provenancePath = resolve(packageRoot, "provenance/upstreams.json");
const githubApi = "https://api.github.com";
const timeoutMs = 20_000;

function record(value: unknown, label: string): JsonObject {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} must be an object`);
  return value as JsonObject;
}

function stringValue(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(`${label} must be a non-empty string`);
  return value;
}

function arrayValue(value: unknown, label: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array`);
  return value;
}

function hex(value: string, label: string, length: number): string {
  if (!new RegExp(`^[0-9a-f]{${length}}$`).test(value)) throw new Error(`${label} must be a lowercase ${length}-character hash`);
  return value;
}

async function requestJson(url: string, fetchImpl: FetchLike = fetch): Promise<JsonObject> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = new URL(url);
    for (let redirects = 0; redirects <= 5; redirects += 1) {
      if (current.origin !== githubApi || current.username || current.password) {
        throw new Error("GitHub API request rejected a non-API URL");
      }
      const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
      let response: Response;
      try {
        response = await fetchImpl(current.href, {
          headers: {
            accept: "application/vnd.github+json",
            "user-agent": "cruxexperts-cruxomni-upstream-check",
            "x-github-api-version": "2022-11-28",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          redirect: "manual",
          signal: controller.signal,
        });
      } catch {
        throw new Error("GitHub API request failed");
      }
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        if (redirects === 5) throw new Error("GitHub API request exceeded the redirect limit");
        const location = response.headers.get("location");
        if (!location) throw new Error("GitHub API redirect has no location");
        try {
          current = new URL(location, current);
        } catch {
          throw new Error("GitHub API redirect has an invalid location");
        }
        continue;
      }
      if (!response.ok) throw new Error(`GitHub API request returned HTTP ${response.status}`);
      let parsed: unknown;
      try {
        parsed = await response.json();
      } catch {
        throw new Error(`GitHub API request returned non-JSON HTTP ${response.status}`);
      }
      return record(parsed, "GitHub API response");
    }
    throw new Error("GitHub API request exceeded the redirect limit");
  } finally {
    clearTimeout(timer);
  }
}

async function requestBytes(url: string, fetchImpl: FetchLike = fetch): Promise<Uint8Array> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers: { accept: "application/octet-stream", "user-agent": "cruxexperts-cruxomni-upstream-check" },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

function gitBlobSha1(bytes: Uint8Array): string {
  const header = new TextEncoder().encode(`blob ${bytes.byteLength}\0`);
  const payload = new Uint8Array(header.byteLength + bytes.byteLength);
  payload.set(header);
  payload.set(bytes, header.byteLength);
  return createHash("sha1").update(payload).digest("hex");
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function repositoryParts(repository: string): { owner: string; name: string } {
  const match = /^([^/]+)\/([^/]+)$/.exec(repository);
  if (!match) throw new Error(`invalid GitHub repository: ${repository}`);
  return { owner: match[1]!, name: match[2]! };
}

function apiUrl(repository: string, path: string): string {
  const { owner, name } = repositoryParts(repository);
  return `${githubApi}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}${path}`;
}

async function resolvePeeledCommit(repository: string, tag: string, fetchImpl: FetchLike): Promise<{ ref: string; tagObject: string; peeledCommit: string }> {
  let ref = await requestJson(apiUrl(repository, `/git/ref/tags/${encodeURIComponent(tag)}`), fetchImpl);
  const resolvedRef = stringValue(ref.ref, "tag ref.ref");
  let object = record(ref.object, "tag ref object");
  const tagObject = hex(stringValue(object.sha, "tag ref object.sha"), "tag ref object.sha", 40);
  let sha = tagObject;
  let type = stringValue(object.type, "tag ref object.type");
  for (let depth = 0; depth < 5; depth += 1) {
    if (type === "commit") return { ref: resolvedRef, tagObject, peeledCommit: hex(sha, "peeled commit", 40) };
    if (type !== "tag") throw new Error(`tag ${tag} resolves to unsupported Git object type ${type}`);
    const tagData = await requestJson(apiUrl(repository, `/git/tags/${sha}`), fetchImpl);
    object = record(tagData.object, "annotated tag object");
    sha = hex(stringValue(object.sha, "annotated tag object.sha"), "annotated tag object.sha", 40);
    type = stringValue(object.type, "annotated tag object.type");
  }
  throw new Error(`tag ${tag} has too many annotated tag indirections`);
}

async function selectorTag(selectorUrl: string, fetchImpl: FetchLike): Promise<{ tag: string; redirectedUrl: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(selectorUrl, {
      headers: { accept: "text/html,application/xhtml+xml", "user-agent": "cruxexperts-cruxomni-upstream-check" },
      redirect: "follow",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`${selectorUrl} returned HTTP ${response.status}`);
    const finalUrl = response.url;
    const match = /\/releases\/tag\/([^/?#]+)(?:[?#].*)?$/.exec(new URL(finalUrl).pathname + new URL(finalUrl).search);
    if (!match) throw new Error(`${selectorUrl} did not redirect to a release tag (final URL ${finalUrl})`);
    return { tag: decodeURIComponent(match[1]!), redirectedUrl: finalUrl };
  } finally {
    clearTimeout(timer);
  }
}

async function checkSourceHash(repository: string, commit: string, source: JsonObject, fetchImpl: FetchLike): Promise<JsonObject> {
  const path = stringValue(source.path, "source hash path");
  const algorithm = stringValue(source.algorithm, `${path}.algorithm`);
  const expected = stringValue(source.hash, `${path}.hash`);
  if (path === "commit-tree" && algorithm === "git-tree-sha1") {
    hex(expected, `${path}.hash`, 40);
    const commitData = await requestJson(apiUrl(repository, `/git/commits/${commit}`), fetchImpl);
    const tree = record(commitData.tree, "commit tree");
    const observed = hex(stringValue(tree.sha, "commit tree.sha"), "commit tree.sha", 40);
    return { path, algorithm, expected, observed, matches: expected === observed };
  }
  if (algorithm !== "git-blob-sha1") throw new Error(`unsupported source hash algorithm ${algorithm} for ${path}`);
  hex(expected, `${path}.hash`, 40);
  const { owner, name } = repositoryParts(repository);
  const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/${commit}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const observed = gitBlobSha1(await requestBytes(rawUrl, fetchImpl));
  return { path, algorithm, expected, observed, matches: expected === observed };
}

async function sourceContract(recordValue: ReleaseRecord, observedCommit: string, fetchImpl: FetchLike): Promise<JsonObject[]> {
  const results: JsonObject[] = [];
  for (const source of recordValue.sourceHashes) results.push(await checkSourceHash(recordValue.repository, observedCommit, source, fetchImpl));
  return results;
}

function readUpstreamRecords(parsed: unknown): ReleaseRecord[] {
  const root = record(parsed, "provenance root");
  const values = arrayValue(root.upstreams, "provenance upstreams");
  return values.map((value, index) => {
    const entry = record(value, `upstreams[${index}]`);
    return {
      id: stringValue(entry.id, `upstreams[${index}].id`),
      repository: stringValue(entry.repository, `upstreams[${index}].repository`),
      release: record(entry.release, `upstreams[${index}].release`),
      sourceHashes: arrayValue(entry.source_hashes, `upstreams[${index}].source_hashes`).map((item, sourceIndex) => record(item, `upstreams[${index}].source_hashes[${sourceIndex}]`)),
    };
  });
}

function diffEntry(path: string, expected: unknown, observed: unknown): JsonObject {
  return { path, expected, observed, changed: JSON.stringify(expected) !== JSON.stringify(observed) };
}

function integerValue(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a non-negative integer`);
  return value;
}

async function packageSourceContract(root: JsonObject, packageBase: string): Promise<{ hashes: JsonObject[]; changed: boolean }> {
  const hashes: JsonObject[] = [];
  let changed = false;
  for (const value of arrayValue(root.package_source_hashes, "package_source_hashes")) {
    const hash = record(value, "package source hash");
    const path = stringValue(hash.path, "package source hash.path");
    if (path.startsWith("/") || path.includes("\\") || path.split("/").some(part => part === ".." || part.length === 0)) {
      throw new Error(`unsafe package source hash path: ${path}`);
    }
    const algorithm = stringValue(hash.algorithm, `${path}.algorithm`);
    if (algorithm !== "sha256") throw new Error(`unsupported package hash algorithm ${algorithm} for ${path}`);
    const expected = hex(stringValue(hash.hash, `${path}.hash`), `${path}.hash`, 64);
    const bytes = new Uint8Array(await readFile(resolve(packageBase, path)));
    const observed = sha256(bytes);
    const matches = expected === observed;
    hashes.push({ path, algorithm, expected, observed, matches });
    if (!matches) changed = true;
  }
  return { hashes, changed };
}

async function loadProvenance(packageBase: string, supplied?: unknown): Promise<unknown> {
  if (supplied !== undefined) return supplied;
  return JSON.parse(await readFile(resolve(packageBase, "provenance/upstreams.json"), "utf8")) as unknown;
}

/** Verify the locally pinned upstream release identities and their recorded source hashes. */
export async function verifyPinnedUpstreams(
  fetchImpl: FetchLike = fetch,
  options: PinnedVerificationOptions = {},
): Promise<JsonObject> {
  const packageBase = resolve(options.packageRoot ?? packageRoot);
  const provenance = await loadProvenance(packageBase, options.provenance);
  const root = record(provenance, "provenance root");
  const records = readUpstreamRecords(provenance);
  const upstreamResults: JsonObject[] = [];
  let changed = false;

  for (const expectedRecord of records) {
    const expectedRelease = expectedRecord.release;
    const expectedTag = stringValue(expectedRelease.tag, `${expectedRecord.id}.release.tag`);
    const expectedTagRef = stringValue(expectedRelease.tag_ref, `${expectedRecord.id}.release.tag_ref`);
    if (expectedTagRef !== `refs/tags/${expectedTag}`) throw new Error(`${expectedRecord.id}.release.tag_ref does not match its pinned tag`);
    const expectedVersion = stringValue(expectedRelease.version, `${expectedRecord.id}.release.version`);
    const expectedReleaseId = integerValue(expectedRelease.release_id, `${expectedRecord.id}.release.release_id`);
    const expectedPublishedAt = stringValue(expectedRelease.published_at, `${expectedRecord.id}.release.published_at`);
    const expectedCommit = hex(stringValue(expectedRelease.peeled_commit, `${expectedRecord.id}.release.peeled_commit`), `${expectedRecord.id}.release.peeled_commit`, 40);
    const tagObjectValue = expectedRelease.annotated_tag_object;
    const expectedTagObject = tagObjectValue === null
      ? null
      : hex(stringValue(tagObjectValue, `${expectedRecord.id}.release.annotated_tag_object`), `${expectedRecord.id}.release.annotated_tag_object`, 40);

    const release = await requestJson(apiUrl(expectedRecord.repository, `/releases/tags/${encodeURIComponent(expectedTag)}`), fetchImpl);
    const releaseTag = stringValue(release.tag_name, `${expectedRecord.id}.release.tag_name`);
    const releaseId = integerValue(release.id, `${expectedRecord.id}.release.id`);
    const publishedAt = stringValue(release.published_at, `${expectedRecord.id}.release.published_at`);
    const resolved = await resolvePeeledCommit(expectedRecord.repository, expectedTag, fetchImpl);
    const observedTagObject = resolved.tagObject === resolved.peeledCommit ? null : resolved.tagObject;
    const diffs = [
      diffEntry("release.tag", expectedTag, releaseTag),
      diffEntry("release.version", expectedVersion, releaseTag.replace(/^v/, "")),
      diffEntry("release.release_id", expectedReleaseId, releaseId),
      diffEntry("release.published_at", expectedPublishedAt, publishedAt),
      diffEntry("release.tag_ref", expectedTagRef, resolved.ref),
      diffEntry("release.annotated_tag_object", expectedTagObject, observedTagObject),
      diffEntry("release.peeled_commit", expectedCommit, resolved.peeledCommit),
    ];
    // Check source material at the recorded commit even when the observed tag moved.
    const sourceHashes = await sourceContract(expectedRecord, expectedCommit, fetchImpl);
    for (const hash of sourceHashes) {
      if (hash.matches !== true) diffs.push(diffEntry(`source_hash.${String(hash.path)}`, hash.expected, hash.observed));
    }
    const recordResult = {
      id: expectedRecord.id,
      repository: expectedRecord.repository,
      pinned: { tag: expectedTag, tagRef: expectedTagRef, version: expectedVersion, releaseId: expectedReleaseId, peeledCommit: expectedCommit },
      api: { tag: releaseTag, id: releaseId, publishedAt },
      resolved: { ref: resolved.ref, tagObject: resolved.tagObject, peeledCommit: resolved.peeledCommit },
      sourceHashes,
      diffs,
    } satisfies JsonObject;
    upstreamResults.push(recordResult);
    if (diffs.some(item => item.changed === true)) changed = true;
  }

  const packageHashes = await packageSourceContract(root, packageBase);
  if (packageHashes.changed) changed = true;
  return {
    schema_version: 1,
    checked_at: new Date().toISOString(),
    policy: "read_only_pinned_upstream_verification",
    changed,
    status: changed ? "drift" : "verified",
    upstreams: upstreamResults,
    packageSourceHashes: packageHashes.hashes,
  } satisfies JsonObject;
}

export async function recheckUpstreams(fetchImpl: FetchLike = fetch): Promise<JsonObject> {
  const provenance = JSON.parse(await readFile(provenancePath, "utf8")) as unknown;
  const root = record(provenance, "provenance root");
  const selectorPolicy = record(root.selector_policy, "selector_policy");
  const selectorUrls = arrayValue(selectorPolicy.selector_urls, "selector_policy.selector_urls").map((value, index) => stringValue(value, `selector_urls[${index}]`));
  const records = readUpstreamRecords(provenance);
  if (records.length !== selectorUrls.length) throw new Error("selector policy and upstream record counts differ");

  const upstreamResults: JsonObject[] = [];
  let changed = false;
  for (const [index, expectedRecord] of records.entries()) {
    const expectedRelease = expectedRecord.release;
    const selectorUrl = selectorUrls[index]!;
    const selector = await selectorTag(selectorUrl, fetchImpl);
    const api = await requestJson(apiUrl(expectedRecord.repository, "/releases/latest"), fetchImpl);
    const apiTag = stringValue(api.tag_name, `${expectedRecord.id}.latest.tag_name`);
    const resolved = await resolvePeeledCommit(expectedRecord.repository, apiTag, fetchImpl);
    const expectedTag = stringValue(expectedRelease.tag, `${expectedRecord.id}.release.tag`);
    const expectedCommit = stringValue(expectedRelease.peeled_commit, `${expectedRecord.id}.release.peeled_commit`);
    const expectedVersion = stringValue(expectedRelease.version, `${expectedRecord.id}.release.version`);
    const observedVersion = apiTag.replace(/^v/, "");
    const diffs = [
      diffEntry("release.version", expectedVersion, observedVersion),
      diffEntry("release.tag", expectedTag, apiTag),
      diffEntry("selector.redirect.tag", expectedTag, selector.tag),
      diffEntry("selector.redirect.url", expectedRelease.release_url, selector.redirectedUrl.replace(/#.*$/, "")),
      diffEntry("release.release_id", expectedRelease.release_id, api.id),
      diffEntry("release.peeled_commit", expectedCommit, resolved.peeledCommit),
      diffEntry("release.annotated_tag_object", expectedRelease.annotated_tag_object ?? null, resolved.tagObject === resolved.peeledCommit ? null : resolved.tagObject),
      diffEntry("selector_and_api_agree", true, selector.tag === apiTag),
    ];
    const sourceHashes = await sourceContract(expectedRecord, resolved.peeledCommit, fetchImpl);
    for (const hash of sourceHashes) if (hash.matches !== true) diffs.push(diffEntry(`source_hash.${String(hash.path)}`, hash.expected, hash.observed));
    const recordResult = {
      id: expectedRecord.id,
      repository: expectedRecord.repository,
      selector: { url: selectorUrl, redirectedUrl: selector.redirectedUrl, tag: selector.tag },
      api: { tag: apiTag, id: api.id, releaseUrl: api.html_url ?? null },
      resolved: { tagObject: resolved.tagObject, peeledCommit: resolved.peeledCommit },
      sourceHashes,
      diffs,
    } satisfies JsonObject;
    upstreamResults.push(recordResult);
    if (diffs.some(item => item.changed === true)) changed = true;
  }

  const packageHashes = await packageSourceContract(root, packageRoot);
  if (packageHashes.changed) changed = true;
  const result = {
    schema_version: 1,
    checked_at: new Date().toISOString(),
    policy: "read_only_latest_selector_recheck",
    changed,
    status: changed ? "drift" : "verified",
    upstreams: upstreamResults,
    packageSourceHashes: packageHashes.hashes,
  } satisfies JsonObject;
  return result;
}

const runtimeRepository = "cheaper-inference/OmniRoute";
const runtimeTag = "v3.8.55";
const runtimeCommit = "07315b10ac3293c54187b125a8041b097937bd19";
const runtimeTree = "2b1684cdda9d5a750b81aab611978a3bff0f8a43";
const runtimeTagObject = "dc272bfe1baa8171a375fb98dbb0a10e47d8e069";
const runtimeFiles = ["src/app/api/cloud/auth/route.ts", "src/app/api/models/catalog/route.ts", "src/shared/constants/modelSupportedEndpoints.ts", "src/shared/validation/schemas/apiV1.ts", "src/shared/schemas/selfUsage.ts", "src/lib/modelMetadataRegistry.ts", "open-sse/config/audioRegistry.ts", "open-sse/services/decision/native/openaiDecisions.ts", "open-sse/handlers/mediaGeneration/elevenLabsSchemas.ts"];
type TreeEntry = { path: string; sha: string; type: "tree" | "blob" };

/** Compare the reviewed runtime surface with the current stable upstream release. */
export async function checkRuntimeSurface(fetchImpl: FetchLike = fetch): Promise<JsonObject> {
  const selector = await selectorTag(`https://github.com/${runtimeRepository}/releases/latest`, fetchImpl);
  const release = await requestJson(apiUrl(runtimeRepository, "/releases/latest"), fetchImpl);
  const tag = stringValue(release.tag_name, "latest tag");
  const releaseUrl = `https://github.com/${runtimeRepository}/releases/tag/${tag}`;
  if (!Number.isSafeInteger(release.id) || Number(release.id) < 1 || !/^v\d+\.\d+\.\d+$/.test(tag) || selector.tag !== tag || selector.redirectedUrl !== releaseUrl || release.html_url !== releaseUrl || release.draft !== false || release.prerelease !== false) throw new Error("latest release selectors disagree or are not stable");
  const resolved = await resolvePeeledCommit(runtimeRepository, tag, fetchImpl);
  if (resolved.ref !== `refs/tags/${tag}`) throw new Error("tag ref disagrees with release");
  const commitData = await requestJson(apiUrl(runtimeRepository, `/git/commits/${resolved.peeledCommit}`), fetchImpl);
  if (commitData.sha !== resolved.peeledCommit) throw new Error("commit identity mismatch");
  const observedTree = hex(stringValue(record(commitData.tree, "commit tree").sha, "commit tree sha"), "commit tree sha", 40);
  if (resolved.peeledCommit === runtimeCommit && observedTree !== runtimeTree) throw new Error("reviewed tree identity mismatch");
  const cache = new Map<string, Promise<TreeEntry[]>>();
  const tree = (sha: string, recursive = false): Promise<TreeEntry[]> => {
    const key = `${sha}:${recursive}`;
    let pending = cache.get(key);
    if (!pending) {
      pending = (async () => {
        const body = await requestJson(apiUrl(runtimeRepository, `/git/trees/${sha}${recursive ? "?recursive=1" : ""}`), fetchImpl);
        if (body.sha !== sha || body.truncated !== false) throw new Error("invalid or truncated tree");
        const seen = new Set<string>();
        return arrayValue(body.tree, "tree entries").map(value => {
          const entry = record(value, "tree entry");
          const path = stringValue(entry.path, "tree entry path");
          if (!/^[A-Za-z0-9._@()\[\]\/-]+$/.test(path) || path.split("/").some(part => !part || part === "." || part === "..") || (!recursive && path.includes("/")) || seen.has(path)) throw new Error("invalid tree path");
          seen.add(path);
          if (entry.type !== "tree" && entry.type !== "blob") throw new Error("invalid tree entry type");
          return { path, sha: hex(stringValue(entry.sha, "tree entry sha"), "tree entry sha", 40), type: entry.type };
        });
      })();
      cache.set(key, pending);
    }
    return pending;
  };
  const lookup = async (root: string, path: string): Promise<TreeEntry | undefined> => {
    let sha = root;
    const parts = path.split("/");
    for (let index = 0; index < parts.length; index++) {
      const entry = (await tree(sha)).find(item => item.path === parts[index]);
      if (!entry) return undefined;
      if (index === parts.length - 1) return entry;
      if (entry.type !== "tree") throw new Error("invalid tree ancestry");
      sha = entry.sha;
    }
    return undefined;
  };
  const surface = async (root: string, baseline: boolean): Promise<Map<string, string>> => {
    const result = new Map<string, string>();
    for (const path of runtimeFiles) {
      const entry = await lookup(root, path);
      if (!entry) { if (baseline) throw new Error("missing reviewed runtime file"); continue; }
      if (entry.type !== "blob") throw new Error("invalid runtime file type");
      result.set(path, entry.sha);
    }
    const v1 = await lookup(root, "src/app/api/v1");
    if (!v1) { if (baseline) throw new Error("missing reviewed runtime tree"); return result; }
    if (v1.type !== "tree") throw new Error("invalid runtime tree type");
    const routes = await tree(v1.sha, true);
    if (!routes.length) throw new Error("missing runtime tree entries");
    for (const entry of routes) {
      if (entry.type !== "blob") {
        if (entry.path.endsWith(".ts")) throw new Error("invalid handler type");
        continue;
      }
      if (entry.path === "route.ts" || entry.path.endsWith("/route.ts") || /^models\/[^/]+\.ts$/.test(entry.path) || /^_shared\/[^/]+\.ts$/.test(entry.path)) result.set(`src/app/api/v1/${entry.path}`, entry.sha);
    }
    if (baseline) {
      for (const action of Object.values(RUNTIME_ACTIONS)) {
        for (const path of [action.path, ...("alternate" in action ? [action.alternate] : [])]) {
          if (!result.has(`src/app/api/v1/${path}/route.ts`)) throw new Error("missing reviewed runtime handler");
        }
      }
      for (const path of ["models", "systemone/models", "me/usage", "responses", "chat/completions"]) if (!result.has(`src/app/api/v1/${path}/route.ts`)) throw new Error("missing reviewed runtime handler");
    }
    return result;
  };
  const [reviewed, observed] = await Promise.all([surface(runtimeTree, true), surface(observedTree, false)]);
  const added = [...observed.keys()].filter(path => !reviewed.has(path)).sort();
  const removed = [...reviewed.keys()].filter(path => !observed.has(path)).sort();
  const changedFiles = [...reviewed.keys()].filter(path => observed.has(path) && reviewed.get(path) !== observed.get(path)).sort();
  const changed = tag !== runtimeTag || release.id !== 471264753 || resolved.tagObject !== runtimeTagObject || resolved.peeledCommit !== runtimeCommit || observedTree !== runtimeTree || added.length > 0 || removed.length > 0 || changedFiles.length > 0;
  return { schema_version: 1, policy: "read_only_runtime_surface", status: changed ? "drift" : "verified", changed, reviewed: { version: runtimeTag, sha: runtimeCommit }, observed: { version: tag, sha: resolved.peeledCommit }, added, removed, changedFiles };
}

function printResult(result: JsonObject): void {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const latest = args.length === 1 && args[0] === "--latest";
  const runtime = args.length === 1 && args[0] === "--runtime";
  const help = args.length === 1 && ["-h", "--help", "-?", "--?"].includes(args[0]!);
  const policy = runtime ? "read_only_runtime_surface" : latest ? "read_only_latest_selector_recheck" : "read_only_pinned_upstream_verification";
  const check = args.length === 0 ? () => verifyPinnedUpstreams() : latest ? () => recheckUpstreams() : runtime ? () => checkRuntimeSurface() : null;
  if (help || !check) {
    process.stdout.write("Usage: bun run check:upstreams [--latest | --runtime]\n");
    if (!help) process.exitCode = 2;
  } else check().then(result => {
    printResult(result);
    if (result.status !== "verified") process.exitCode = 1;
  }).catch(error => {
    const message = runtime ? "runtime surface evidence unavailable" : error instanceof Error ? error.message : String(error);
    printResult({ schema_version: 1, policy, status: "error", changed: true, error: message });
    process.exitCode = 1;
  });
}
