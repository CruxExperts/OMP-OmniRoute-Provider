/** Fresh replay for the source-reviewed SQLite read family; never promotes records itself. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { sqliteReadIdentity } from "../src/admin/source-sqlite-settings-usage-contracts.ts";
import { replaySqliteReadNative } from "./sqlite-read-native-replay.ts";
import { SQLITE_NATIVE_SHA256, SQLITE_FAULT_SHA256, validateSqliteReadReferences } from "./sqlite-read-evidence.ts";

const hash = (data: Uint8Array): string => createHash("sha256").update(data).digest("hex");
function required(value: unknown, message: string): asserts value { if (!value) throw new Error(`SQLite fresh replay: ${message}`); }
function object(value: unknown): Record<string, unknown> { required(value && typeof value === "object" && !Array.isArray(value), "invalid object"); return value as Record<string, unknown>; }
const same = (a: unknown, b: unknown) => canonicalizeJson(a) === canonicalizeJson(b);

/** Verify the separately produced controller against exact source, group and output bytes. */
export function validateFreshSqliteController(value: unknown, expected: { producer: string; driver: string; native: string; group: string; result: string }): void {
  const item = object(value);
  required(item.schemaVersion === 1 && item.backend === "rootless-podman" && item.profile === "sqlite-read" && item.group === "projections"
    && item.manifest === "sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32"
    && item.config === "sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680"
    && item.platform === "linux/amd64" && item.readonlyBind === true && item.readonlyRoot === true && item.uid === 1000 && item.network === "none"
    && item.memoryBytes === 4294967296 && item.cpuQuota === 200000 && item.isolatedNamespaceChecksPassed === true && item.removed === true && item.freshData === true && item.completed === true
    && item.producerSha256 === expected.producer && item.driverSha256 === expected.driver && item.nativeCapsuleSha256 === expected.native
    && item.groupSha256 === expected.group && item.resultSha256 === expected.result, "image controller identity mismatch");
}

/** Two isolated native lanes followed by one reviewed offline image run. */
export function verifyFreshSqliteReads(entries: readonly unknown[], root: string): number {
  const selected = entries.map(object).filter(item => typeof item.operationId === "string" && sqliteReadIdentity(item.operationId));
  if (!selected.length) return 0;
  required(selected.length === 6 && new Set(selected.map(item => item.operationId)).size === 6 && selected.every(item => item.status === "verified"), "incomplete candidate group");
  for (const item of selected) validateSqliteReadReferences(item.effectEvidence, item.ingressEvidence);
  const base = realpathSync(root); required(base === root, "invalid source root");
  const nativePath = resolve(base, `provenance/qualification/sqlite-read-native-${SQLITE_NATIVE_SHA256}.json`);
  const retainedNative = JSON.parse(readFileSync(nativePath, "utf8"));
  const retainedFault = JSON.parse(readFileSync(resolve(base, `provenance/qualification/sqlite-read-native-failure-${SQLITE_FAULT_SHA256}.json`), "utf8"));
  const replay = replaySqliteReadNative(base);
  required(same(replay.native, retainedNative) && same(replay.failure, retainedFault), "native observation or source identity changed");
  const parent = mkdtempSync(resolve(tmpdir(), "sqlite-read-image-replay-")); let complete = false;
  try {
    const output = resolve(parent, "official-image");
    execFileSync("python3", [resolve(base, "scripts/official-image-ingress.py"), "--profile", "sqlite-read", "--group", "projections", "--native-capsule", nativePath, "--output-dir", output], { cwd: base, stdio: ["ignore", "pipe", "ignore"], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const freshBytes = readFileSync(resolve(output, "result.json")), fresh = JSON.parse(freshBytes.toString("utf8"));
    const retained = JSON.parse(readFileSync(resolve(base, "provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json"), "utf8"));
    required(same(fresh, retained), "official-image observation changed");
    const group = object(JSON.parse(readFileSync(resolve(base, "test/fixtures/official-image/sqlite-read-groups/projections.json"), "utf8")));
    validateFreshSqliteController(JSON.parse(readFileSync(resolve(output, "controller.json"), "utf8")), {
      producer: hash(readFileSync(resolve(base, "scripts/official-image-ingress.py"))),
      driver: hash(readFileSync(resolve(base, "test/fixtures/ingress-cohorts/sqlite-read-projections/http-driver.mjs"))),
      native: hash(readFileSync(nativePath)), group: hash(Buffer.from(canonicalizeJson(group))), result: hash(freshBytes),
    });
    complete = true;
    return selected.length;
  } catch {
    const error = new Error("SQLite official-image replay failed; its private workspace was retained");
    Object.defineProperty(error, "workspace", { value: parent, enumerable: false });
    throw error;
  } finally { if (complete) rmSync(parent, { recursive: true, force: true }); }
}
