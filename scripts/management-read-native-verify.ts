import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { operationEvidenceBinding } from "./generate-contracts.ts";
import { validateManagementReadNativeEvidence } from "./management-read-native-evidence.ts";
import { managementConfigIdentity } from "../src/admin/source-management-config.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue { if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid native management record"); return value as RecordValue; }
function safeFile(root: string, name: string): string {
  if (isAbsolute(name) || name.includes("\\") || name.split("/").some(part => !part || part === "." || part === "..")) throw new Error("Invalid native management input name");
  const file = resolve(root, name), rel = relative(root, file), info = lstatSync(file);
  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel) || !info.isFile() || info.isSymbolicLink() || realpathSync(file) !== file) throw new Error("Invalid native management input file");
  return file;
}
function digest(bytes: Uint8Array): string { return createHash("sha256").update(bytes).digest("hex"); }

/** Select one shared, content-addressed native receipt for the four legacy operations and optional thinking-budget. */
export function selectManagementReadNative(entries: readonly unknown[], root: string): { receipt: unknown; entries: RecordValue[] } | undefined {
  const selected = entries.map(record).filter(item => typeof item.operationId === "string" && managementConfigIdentity(item.operationId));
  if (!selected.length) return undefined;
  const ids = new Set(selected.map(item => item.operationId));
  if (selected.length !== 5 || ids.size !== 5 || Object.keys(managementConfigIdentityMap()).some(id => !ids.has(id))) throw new Error("Incomplete native management qualification");
  let prior: string | undefined;
  let receipt: unknown;
  for (const entry of selected) {
    if (entry.status !== "verified" || typeof entry.operationId !== "string") throw new Error("Invalid native management operation");
    const effect = record(entry.effectEvidence);
    if (typeof effect.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(effect.sha256)
      || effect.artifact !== `provenance/qualification/management-read-native-${effect.sha256}.json`) throw new Error("Invalid native management reference");
    if (prior && prior !== effect.sha256) throw new Error("Conflicting native management receipts");
    prior = effect.sha256;
    const bytes = readFileSync(safeFile(root, effect.artifact));
    if (bytes.byteLength > 2 * 1024 * 1024 || digest(bytes) !== effect.sha256) throw new Error("Native management receipt digest mismatch");
    receipt = JSON.parse(bytes.toString("utf8"));
    validateManagementReadNativeEvidence(receipt, operationEvidenceBinding(entry.operationId, entry.contract), entry.operationId, root);
  }
  return { receipt, entries: selected };
}
function managementConfigIdentityMap(): Record<string, true> {
  return Object.fromEntries(["task-routing", "background-degradation", "cli-versions", "ip-filter", "tier-config"].map(name => [`GET /api/settings/${name}`, true]));
}

/** One exact sandboxed producer replay per release verification, never a retained-file-only check. */
export function verifyFreshManagementReadNative(entries: readonly unknown[], root: string): number {
  const selected = selectManagementReadNative(entries, root);
  if (!selected) return 0;
  const env = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"].map(name => {
    const value = process.env[name];
    if (!value || !isAbsolute(value)) throw new Error(`Fresh native management replay requires absolute ${name}`);
    return value;
  });
  const parent = mkdtempSync(resolve(tmpdir(), "management-native-replay-"));
  try {
    const stage = resolve(parent, "stage"), output = resolve(parent, "runs");
    mkdirSync(stage, { mode: 0o700 }); mkdirSync(output, { mode: 0o700 });
    const declaration = record(JSON.parse(readFileSync(safeFile(root, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
    if (declaration.schemaVersion !== 1 || !Array.isArray(declaration.files) || !declaration.files.every(item => typeof item === "string")) throw new Error("Invalid native management declaration");
    const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declaration.files as string[]];
    if (new Set(names).size !== names.length) throw new Error("Duplicate native management input");
    for (const name of names) {
      const target = resolve(stage, name); mkdirSync(resolve(target, ".."), { recursive: true, mode: 0o700 });
      copyFileSync(safeFile(root, name), target);
    }
    const targetFixture = resolve(stage, "test/fixtures/pinned-ingress/management-read-lifecycle.mjs");
    copyFileSync(safeFile(root, "test/fixtures/management-config-native/lifecycle.mjs"), targetFixture);
    execFileSync("patch", ["--batch", "--forward", "-p1", "-i", safeFile(root, "test/fixtures/management-config-native/owner.patch")], { cwd: stage, stdio: "ignore", timeout: 120_000 });
    if (digest(readFileSync(resolve(stage, "scripts/pinned-ingress.py"))) !== "6974dffda583f382cd6f5284c39011301f65f5ecf76d568c17ecd231d2a58dea"
      || digest(readFileSync(resolve(stage, "test/pinned-ingress.test.ts.inputs.json"))) !== "e3c67a919750bbfd7e8e9d1c63b4504bcd554db578959982cf49069c48dc2164") throw new Error("Native management owner patch mismatch");
    const result = execFileSync("python3", [resolve(stage, "scripts/pinned-ingress.py"), "--real-core", "--node", env[0]!, "--source-archive", env[1]!, "--dependency-dir", env[2]!, "--bwrap", env[3]!, "--output-dir", output], { cwd: stage, encoding: "utf8", timeout: 900_000, maxBuffer: 1024 * 1024 });
    const run = record(JSON.parse(result)).output;
    if (typeof run !== "string" || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, run)) || realpathSync(run) !== run) throw new Error("Invalid native management replay output");
    const fresh = JSON.parse(readFileSync(resolve(run, "export/management-read-native.json"), "utf8"));
    for (const entry of selected.entries) validateManagementReadNativeEvidence(fresh, operationEvidenceBinding(entry.operationId as string, entry.contract), entry.operationId as string, root);
    if (canonicalizeJson(fresh) !== canonicalizeJson(selected.receipt)) throw new Error("Fresh native management observation or identity changed");
    return 1;
  } finally { rmSync(parent, { recursive: true, force: true }); }
}
