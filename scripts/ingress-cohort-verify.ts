import preflight from "../test/fixtures/ingress-cohorts/api-preflight.json";
import { preflightOperation } from "../src/admin/preflight-operations.ts";
import { readIngressCohortProfiles } from "./ingress-cohort-evidence.ts";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { lstatSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

type JsonRecord = Record<string, unknown>;
const REQUIRED_ENV = [
  "PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE",
  "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP",
] as const;

function record(value: unknown): JsonRecord {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid ingress cohort record");
  }
  return value as JsonRecord;
}

function hash(value: Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function normalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(normalize);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => [key, normalize(child)]));
}

function equalRecords(left: unknown, right: unknown): boolean {
  return JSON.stringify(normalize(left)) === JSON.stringify(normalize(right));
}

function readProfiles(root: string): Map<string, Set<string>> {
  const profiles = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const [id, profile] of readIngressCohortProfiles(root)) {
    if (!Array.isArray(profile.operations)) throw new Error("Invalid cohort profile");
    const operations = new Set<string>();
    profiles.set(id, operations);
    for (const value of profile.operations) {
      const operation = record(value);
      if (typeof operation.method !== "string" || typeof operation.path !== "string") {
        throw new Error("Invalid cohort operation");
      }
      const key = `${operation.method} ${operation.path}`;
      if (seen.has(key)) throw new Error("Ambiguous cohort operation");
      seen.add(key);
      operations.add(key);
    }
  }
  const preflightIds = new Set<string>();
  for (const operation of preflight.operations) {
    const entry = preflightOperation(operation.operationId);
    if (!entry || entry.pathTemplate !== operation.template || entry.source.file !== operation.source
      || entry.routeClass !== operation.routeClass || seen.has(operation.operationId) || preflightIds.has(operation.operationId)) {
      throw new Error("Invalid or ambiguous preflight cohort operation");
    }
    preflightIds.add(operation.operationId);
  }
  if (preflightIds.size !== 142) throw new Error("Invalid preflight cohort count");
  profiles.set("api-preflight", preflightIds);
  return profiles;
}

function readRetainedReceipt(root: string, value: unknown): JsonRecord {
  const evidence = record(value);
  const artifact = evidence.artifact;
  if (typeof artifact !== "string" || !/^provenance\/qualification\/ingress-[a-f0-9]{64}\.json$/.test(artifact)) {
    throw new Error("Missing cohort ingress evidence");
  }
  const path = resolve(root, artifact);
  const stat = lstatSync(path);
  const bytes = readFileSync(path);
  const sha256 = hash(bytes);
  if (!stat.isFile() || stat.isSymbolicLink() || evidence.sha256 !== sha256
    || artifact !== `provenance/qualification/ingress-${sha256}.json`) {
    throw new Error("Invalid cohort ingress evidence digest");
  }
  return record(JSON.parse(bytes.toString("utf8")));
}

function selectReceipts(entries: readonly unknown[], root: string, profiles: Map<string, Set<string>>): Map<string, JsonRecord> {
  const byOperation = new Map<string, string>();
  for (const [profile, operations] of profiles) {
    for (const operation of operations) byOperation.set(operation, profile);
  }
  const selected = new Map<string, JsonRecord>();
  const selectedOperations = new Map<string, Set<string>>();
  for (const value of entries) {
    const entry = record(value);
    if (entry.status !== "verified" || typeof entry.operationId !== "string") continue;
    const profile = byOperation.get(entry.operationId);
    if (entry.ingressEvidence === undefined) {
      if (profile) throw new Error("Catalog operation missing cohort ingress evidence");
      continue;
    }
    const receipt = readRetainedReceipt(root, entry.ingressEvidence);
    if (receipt.producer !== "ingress-cohort") {
      if (profile) throw new Error("Catalog operation has non-cohort ingress evidence");
      continue;
    }
    if (!profile || receipt.profile !== profile || receipt.classification !== "research-only-not-qualification") {
      throw new Error("Cohort receipt is not bound to a declared profile and operation");
    }
    const previous = selected.get(profile);
    if (previous && !equalRecords(previous, receipt)) throw new Error("Conflicting cohort receipts");
    selected.set(profile, receipt);
    if (!selectedOperations.has(profile)) selectedOperations.set(profile, new Set());
    selectedOperations.get(profile)!.add(entry.operationId);
  }
  for (const [profile, receipt] of selected) {
    void receipt;
    const declared = profiles.get(profile)!;
    const found = selectedOperations.get(profile)!;
    if (found.size !== declared.size || [...declared].some(operation => !found.has(operation))) {
      throw new Error("Incomplete cohort eligibility association");
    }
  }
  return selected;
}

/** Compare the complete fresh, input-bound replay with its retained reference. */
export function assertFreshCohortMatches(fresh: unknown, expected: unknown, profile: string): void {
  if (!equalRecords(fresh, expected)) {
    throw new Error(`Fresh ingress cohort differs from retained evidence: ${profile}`);
  }
}

/** Called by the normal release verification entrypoint after direct case tests. */
export function verifyFreshIngressCohorts(entries: readonly unknown[], root: string): number {
  const selected = selectReceipts(entries, root, readProfiles(root));
  if (!selected.size) return 0;
  const paths = REQUIRED_ENV.map(name => {
    const value = process.env[name];
    if (!value) throw new Error(`Fresh ingress cohort replay requires ${name}`);
    return value;
  });
  const parent = mkdtempSync(resolve(tmpdir(), "ingress-cohort-"));
  let complete = false;
  try {
    const rows = [...selected].map(([profile, expected], index) => ({
      profile, expected, output: resolve(parent, `capture-${index}`),
    }));
    const commands = rows.map(({ profile, output }) => [
      "python3", resolve(root, "scripts/ingress-cohort.py"), "--profile", profile,
      "--node", paths[0]!, "--source-archive", paths[1]!,
      "--dependency-dir", paths[2]!, "--bwrap", paths[3]!, "--output-dir", output,
    ]);
    const child = spawnSync("python3", [resolve(root, "scripts/ingress-cohort-lanes.py")], {
      cwd: root, input: JSON.stringify(commands), encoding: "utf8", maxBuffer: 1024 * 1024,
    });
    if (child.status !== 0) throw new Error("Ingress cohort replay failed");
    for (const { profile, expected, output } of rows) {
      const fresh = record(JSON.parse(readFileSync(resolve(output, "ingress-cohort-replay.json"), "utf8")));
      assertFreshCohortMatches(fresh, expected, profile);
    }
    complete = true;
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error("Fresh ingress cohort replay failed");
    Object.defineProperty(error, "workspace", { value: parent, enumerable: false });
    throw error;
  } finally {
    if (complete) rmSync(parent, { recursive: true, force: true });
  }
  return selected.size;
}
