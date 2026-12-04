import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import type { OperationEvidenceBinding } from "../src/admin/eligibility.ts";

const CATALOG_DIR = "test/fixtures/ingress-cohorts/";
const SOURCE_COMMIT = "1c880c5c95b3f0240d5e4c6c8f0947ec46b5d25e";
const PATCHED_OWNER = "5163375b4a51257248eb1f2ce41d933bdb1ba6639d0f8bc000117938d542d3c4";
const TRUSTED_INPUTS: Record<string, string> = {
  "scripts/pinned-ingress.py": "903a27bceb8cc358cae5ccc764b1888f96c6aa17f7e1facfce80c7a883a24c63",
  [`${CATALOG_DIR}owner.patch`]: "0a3cca98910200315066296785c52a7c09c3a540bc817ffb176598ebb59d8a1d",
  "scripts/ingress-cohort-driver.mjs": "56218ffe7e53b980aefe3b6f2efb54b7d3af32ae126dba8347606539d784a865",
  "scripts/ingress-cohort-bootstrap.mjs": "cf171b569f70f0b0273fbdb843359f8b7411ef4450865ec9b1e53b2af80b8575",
};

type JsonRecord = Record<string, unknown>;
function requireCondition(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`ingress cohort ${message}`);
}
function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function keys(value: unknown, expected: readonly string[]): asserts value is JsonRecord {
  requireCondition(isRecord(value) && Object.keys(value).sort().join("\0") === [...expected].sort().join("\0"), "unexpected fields");
}
function same(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length
      && left.every((item, index) => same(item, right[index]));
  }
  if (isRecord(left) || isRecord(right)) {
    return isRecord(left) && isRecord(right) && Object.keys(left).length === Object.keys(right).length
      && Object.keys(left).every(key => Object.hasOwn(right, key) && same(left[key], right[key]));
  }
  return left === right;
}
function fileHash(root: string, name: string): string {
  requireCondition(name.length > 0 && !name.startsWith("/") && !name.split("/").includes("..")
    && !name.includes("\\"), "unsafe input path");
  const file = resolve(root, name);
  const relativePath = relative(root, file);
  const info = lstatSync(file);
  requireCondition(!relativePath.startsWith(`..${sep}`) && relativePath !== ".."
    && info.isFile() && !info.isSymbolicLink() && realpathSync(file) === file, "invalid input file");
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function readProfile(root: string, id: string): JsonRecord {
  requireCondition(/^[a-z][a-z0-9-]{0,63}$/.test(id), "invalid profile id");
  const catalog = JSON.parse(readFileSync(resolve(root, `${CATALOG_DIR}catalog.json`), "utf8")) as unknown;
  keys(catalog, ["schemaVersion", "profiles"]);
  requireCondition(catalog.schemaVersion === 1 && isRecord(catalog.profiles), "catalog mismatch");
  const registration = catalog.profiles[id];
  keys(registration, ["manifestSha256", "lane"]);
  const name = `${CATALOG_DIR}${id}.json`;
  requireCondition(registration.lane === "lifecycle-read" && registration.manifestSha256 === fileHash(root, name), "profile hash mismatch");
  const profile = JSON.parse(readFileSync(resolve(root, name), "utf8")) as unknown;
  keys(profile, ["schemaVersion", "id", "lane", "sourceCommit", "sources", "operations", "phases"]);
  requireCondition(profile.schemaVersion === 1 && profile.id === id && profile.lane === registration.lane
    && profile.sourceCommit === SOURCE_COMMIT && isRecord(profile.sources)
    && Array.isArray(profile.operations) && profile.operations.length > 0 && profile.operations.length <= 128,
  "profile identity mismatch");
  const sourceEntries = Object.entries(profile.sources);
  requireCondition(sourceEntries.length > 0 && sourceEntries.length <= 1024, "source count mismatch");
  for (const [name, identity] of sourceEntries) {
    requireCondition(/^src\/[A-Za-z0-9_./\[\]-]+$/.test(name) && !name.split("/").includes("..")
      && Array.isArray(identity) && identity.length === 2
      && typeof identity[0] === "string" && /^[a-f0-9]{64}$/.test(identity[0])
      && typeof identity[1] === "string" && /^[a-f0-9]{40}$/.test(identity[1]), "invalid source identity");
  }
  return profile;
}

/** Read every catalog-bound profile using the same identity checks as evidence validation. */
export function readIngressCohortProfiles(root: string): Map<string, JsonRecord> {
  const catalog = JSON.parse(readFileSync(resolve(root, `${CATALOG_DIR}catalog.json`), "utf8")) as unknown;
  keys(catalog, ["schemaVersion", "profiles"]);
  requireCondition(catalog.schemaVersion === 1 && isRecord(catalog.profiles), "catalog mismatch");
  return new Map(Object.keys(catalog.profiles).map(id => [id, readProfile(root, id)]));
}

/** Validates retained evidence from a fixed runner and a signed, data-only cohort profile. */
export function validateIngressCohortReceipt(value: unknown, binding: OperationEvidenceBinding, operationId: string, root: string): void {
  keys(value, ["schemaVersion", "classification", "producer", "profile", "inputs", "export"]);
  requireCondition(value.schemaVersion === 1 && value.classification === "research-only-not-qualification"
    && value.producer === "ingress-cohort" && typeof value.profile === "string", "cohort identity mismatch");
  const profile = readProfile(root, value.profile);
  requireCondition(isRecord(profile.sources) && Array.isArray(profile.operations), "invalid profile");
  keys(profile.phases, ["starting", "ready", "stopping"]);
  const operations = profile.operations.map(item => {
    keys(item, ["method", "path", "source"]);
    requireCondition((item.method === "GET" || item.method === "HEAD") && typeof item.path === "string"
      && /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(item.path) && typeof item.source === "string"
      && Object.hasOwn(profile.sources as object, item.source), "invalid operation");
    return item;
  });
  requireCondition(new Set(operations.map(op => `${op.method} ${op.path}`)).size === operations.length,
    "duplicate operation");
  const matches = operations.filter(op => `${op.method} ${op.path}` === operationId);
  requireCondition(matches.length === 1 && same(profile.sources[matches[0]!.source as string],
    [binding.handlerSha256, binding.handlerGitBlobSha]) && binding.sideEffect === "read", "handler binding mismatch");

  const sidecar = JSON.parse(readFileSync(resolve(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")) as { files?: unknown };
  requireCondition(Array.isArray(sidecar.files) && sidecar.files.every(item => typeof item === "string"), "input manifest mismatch");
  const extra = ["scripts/ingress-cohort.py", "scripts/ingress-cohort-driver.mjs", "scripts/ingress-cohort-bootstrap.mjs",
    `${CATALOG_DIR}catalog.json`, `${CATALOG_DIR}owner.patch`, `${CATALOG_DIR}${value.profile}.json`];
  const names = [...new Set(["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...sidecar.files as string[], ...extra])];
  keys(value.inputs, names);
  for (const name of names) {
    const digest = fileHash(root, name);
    requireCondition(value.inputs[name] === digest && (!TRUSTED_INPUTS[name] || TRUSTED_INPUTS[name] === digest), `input mismatch: ${name}`);
  }
  const output = value.export;
  keys(output, ["inputs", "sourceIdentity", "observation"]);
  requireCondition(same(output.sourceIdentity, profile.sources), "source identity mismatch");
  const baseline = names.filter(name => !extra.includes(name));
  keys(output.inputs, baseline);
  for (const name of baseline) {
    const expected = name === "scripts/pinned-ingress.py" ? PATCHED_OWNER : value.inputs[name];
    requireCondition(output.inputs[name] === expected, `producer mismatch: ${name}`);
  }

  const observed = output.observation;
  keys(observed, ["schemaVersion", "classification", "profile", "lane", "matcher", "lifecycleControl", "phases"]);
  requireCondition(observed.schemaVersion === 1 && observed.classification === "research-only-not-qualification"
    && observed.profile === value.profile && observed.lane === profile.lane && observed.matcher === "not-matched"
    && observed.lifecycleControl === "fixture signal sets source lifecycle global", "observation identity mismatch");
  keys(observed.phases, ["starting", "ready", "stopping"]);
  for (const phase of ["starting", "ready", "stopping"]) {
    const expectedPhase = profile.phases[phase];
    keys(expectedPhase, ["status", "body"]);
    requireCondition((expectedPhase.status === 200 || expectedPhase.status === 503)
      && typeof expectedPhase.body === "string" && expectedPhase.body.length <= 64
      && /^[\x00-\x7f]*$/.test(expectedPhase.body), "phase identity mismatch");
    const rows: unknown[] = [];
    for (const operation of operations) {
      for (const credential of ["anonymous", "invalidCredential"]) {
        const result = { status: expectedPhase.status, body: operation.method === "GET" ? expectedPhase.body : "",
          contentType: "text/plain; charset=utf-8", cacheControl: "no-store",
          contentLength: String(expectedPhase.body.length), routeClass: null };
        rows.push({ method: operation.method, path: operation.path, credential, result });
      }
    }
    requireCondition(same(observed.phases[phase], rows), "case mismatch");
  }
}
