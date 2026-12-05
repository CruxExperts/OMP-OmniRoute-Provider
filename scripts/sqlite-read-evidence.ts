/** Validate retained, source-bound research evidence. This does not grant eligibility. */
import { createHash } from "node:crypto";
import { lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, sep } from "node:path";
import { SQLITE_READ_IDENTITIES } from "../src/admin/source-sqlite-settings-usage-reads.ts";
import { canonicalizeJson } from "../src/admin/registry.ts";
import { stageSqliteReadNative, validateSqliteReadNativeReceipt } from "./sqlite-read-native-replay.ts";

const fixture = "test/fixtures/ingress-cohorts/sqlite-read-projections";
const root = resolve(import.meta.dir, "..");
export const SQLITE_NATIVE_SHA256 = "1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a";
export const SQLITE_FAULT_SHA256 = "76f0bf963cb5acf48ea4d638ad3cc57a88f65a22bfb4f4126277cd77f6e0bc58";
export const SQLITE_INGRESS_SHA256 = "d87e5b9eb57867cf23e86166b11821350350ec6ea650221e951c4177dd2670ca";
const controllerDigest = "25306774db5eca20c4041aa59e3403f5d8b7c36b3f00d8cb910ef22fc5366e3e";
const routeNames = ["database", "wakeups", "pii", "filters", "dates", "utilization"] as const;
const ids = ["GET /api/settings/database", "GET /api/settings/codex-wakeups", "GET /api/settings/pii", "GET /api/usage/call-logs/filters", "GET /api/usage/requests-by-provider-date", "GET /api/usage/utilization"] as const;
const hash = (value: Uint8Array): string => createHash("sha256").update(value).digest("hex");
function requireEvidence(value: unknown, message: string): asserts value { if (!value) throw new Error(`SQLite read evidence: ${message}`); }
function object(value: unknown): Record<string, unknown> { requireEvidence(value && typeof value === "object" && !Array.isArray(value), "invalid object"); return value as Record<string, unknown>; }
function file(path: string, limit = 2_000_000): Buffer {
  const base = realpathSync(root), absolute = resolve(base, path), info = lstatSync(absolute);
  requireEvidence(absolute.startsWith(`${base}${sep}`) && info.isFile() && !info.isSymbolicLink() && realpathSync(absolute) === absolute && info.size <= limit, `invalid ${path}`);
  return readFileSync(absolute);
}
const same = (a: unknown, b: unknown): boolean => canonicalizeJson(a) === canonicalizeJson(b);

export function validateSqliteReadEvidence(): { classification: "research-only"; operations: number; warmUtilization: "held" } {
  const read = (name: string) => file(`${fixture}/${name}`);
  const controllerBytes = file("provenance/qualification/sqlite-read-http-controller-25306774db5eca20c4041aa59e3403f5d8b7c36b3f00d8cb910ef22fc5366e3e.json"), nativeBytes = file("provenance/qualification/sqlite-read-native-1a42ed417bebfce6d7050a9eb4f5a65ebe2ccfea0e83450919c4bc45cf38a07a.json"), resultBytes = file("provenance/qualification/sqlite-read-http-result-67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d.json"), driverBytes = read("http-driver.mjs");
  requireEvidence(hash(controllerBytes) === controllerDigest, "controller digest mismatch");
  const controller = object(JSON.parse(controllerBytes.toString())), native = object(JSON.parse(nativeBytes.toString())), result = object(JSON.parse(resultBytes.toString()));
  requireEvidence(controller.backend === "rootless-podman" && controller.manifest === "sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32"
    && controller.config === "sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680" && controller.platform === "linux/amd64"
    && controller.profile === "sqlite-read" && controller.group === "projections" && controller.completed === true && controller.freshData === true
    && controller.producerSha256 === hash(file("scripts/official-image-ingress.py"))
    && controller.groupSha256 === hash(Buffer.from(canonicalizeJson(JSON.parse(file("test/fixtures/official-image/sqlite-read-groups/projections.json").toString())))) && controller.readonlyBind === true && controller.readonlyRoot === true && controller.uid === 1000 && controller.network === "none"
    && controller.memoryBytes === 4294967296 && controller.cpuQuota === 200000 && controller.isolatedNamespaceChecksPassed === true && controller.removed === true
    && controller.driverSha256 === hash(driverBytes) && controller.nativeCapsuleSha256 === hash(nativeBytes) && controller.resultSha256 === hash(resultBytes), "controller identity or input mismatch");
  const faultBytes = file(`provenance/qualification/sqlite-read-native-failure-${SQLITE_FAULT_SHA256}.json`);
  requireEvidence(hash(nativeBytes) === SQLITE_NATIVE_SHA256 && hash(faultBytes) === SQLITE_FAULT_SHA256, "native capsule digest mismatch");
  const fault = object(JSON.parse(faultBytes.toString())), faultInputs = object(fault.inputSha256), faultSource = object(fault.sourceIdentity), faultCases = object(fault.cases);
  const staged = mkdtempSync(resolve(tmpdir(), "sqlite-read-retained-check-"));
  try {
    for (const [lane, receipt] of [["native", native], ["failure", fault]] as const) {
      const prepared = stageSqliteReadNative(realpathSync(root), staged, lane);
      validateSqliteReadNativeReceipt(receipt, prepared.stage, lane);
    }
  } finally { rmSync(staged, { recursive: true, force: true }); }
  requireEvidence(fault.status === "research-observed" && fault.qualification === false && fault.driver === "node:sqlite"
    && faultSource.coreOriginalSha256 === hash(file("provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts"))
    && faultSource.coreExecutedSha256 === "ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5"
    && faultInputs["test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs"] === hash(file("test/fixtures/sqlite-read-native/failure.mjs")), "native fault source or fixture mismatch");
  const faultTables: Record<string, string[]> = { dates: ["usage_history", "daily_usage_summary", "hourly_usage_summary", "key_value"], filters: ["call_logs", "api_keys", "key_value"], utilization: ["quota_snapshots", "provider_connections"], wakeups: ["codex_wakeup_tasks", "codex_wakeup_runs", "key_value"], pii: ["key_value"], database: ["key_value"] };
  requireEvidence(Object.keys(faultCases).length === routeNames.length, "fault case count");
  for (const name of routeNames) {
    const row = object(faultCases[name]);
    requireEvidence(row.status === 500 && row.threw === false && typeof row.faultCalls === "number" && row.faultCalls > 0 && row.leaked === (name === "dates")
      && row.errorKind === (name === "dates" ? "leaked-marker" : "source-error") && row.recoveredStatus === 200
      && row.unchanged === true && row.recoveryUnchanged === true && same(row.tables, faultTables[name]), `native fault mismatch for ${name}`);
  }
  requireEvidence(native.status === "research-observed" && native.qualification === false && Array.isArray(native.observations) && native.observations.length === 2, "native capsule identity");
  const nativeInputs = object(native.inputSha256), source = object(native.sourceIdentity), sourceFiles = object(source.sourceFilesSha256);
  requireEvidence(source.sourceArchiveSha256 === "263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0"
    && source.effectiveTreeSha256 === "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4"
    && nativeInputs["test/fixtures/pinned-ingress/sqlite-read-projection.ts"] === hash(file("src/admin/source-sqlite-settings-usage-reads.ts"))
    && nativeInputs["test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs"] === hash(file("test/fixtures/sqlite-read-native/lifecycle.mjs")), "native fixture input mismatch");
  const cold = object(native.observations[0]), warm = object(native.observations[1]);
  requireEvidence(cold.phase === "cold" && warm.phase === "warm" && cold.countsUnchanged === true && warm.countsUnchanged === true, "native phases");
  const coldCases = object(cold.cases), warmCases = object(warm.cases), cases = object(result.cases);
  requireEvidence(result.classification === "research-only-not-qualification" && result.stage === "complete" && result.invalidRangeStatus === 400 && result.rowsUnchanged === true && Object.keys(cases).length === ids.length, "HTTP observation identity");
  for (const [index, id] of ids.entries()) {
    const path = `src/app${id.slice(4)}/route.ts`, identity = SQLITE_READ_IDENTITIES[id], row = object(cases[String(index)]), checks = object(row.stateChecks);
    requireEvidence(identity && sourceFiles[path] === identity[0] && row.anonymousStatus === 401 && row.invalidStatus === 403 && row.seededStatus === 200
      && checks.anonymous === true && checks.invalid === true && checks.seeded === true && row.nativeColdMatched === true
      && same(row.seeded, object(coldCases[routeNames[index]!]).projection), `source, HTTP or native cold mismatch for ${id}`);
    if (index !== 5) requireEvidence(row.nativeWarmMatched === true && same(row.seeded, object(warmCases[routeNames[index]!]).projection), `native warm mismatch for ${id}`);
    else requireEvidence(row.nativeWarmMatched === null && checks.invalidRange === true, "warm utilization must remain held");
    if (index !== 3) requireEvidence(checks.empty === true, `empty observation missing for ${id}`);
  }
  const filters = object(cases["3"]), cache = object(filters.cache);
  requireEvidence(filters.rawContainedSyntheticPrivateValues === true && filters.modelProjectionExcludedSyntheticPrivateValues === true && object(filters.stateChecks).cachedAfterUpdate === true
    && cache.seededBeforeFirstRead === true && cache.updateObservedInDatabase === true && cache.cachedResponseBeforeExpiry === true && cache.syntheticUpdateRestored === true, "filter redaction or cache evidence");
  requireEvidence(!/fixture-private|Bearer |redis:\/\/|\/home\//.test(resultBytes.toString()), "private HTTP output");
  return { classification: "research-only", operations: ids.length, warmUtilization: "held" };
}

/** Bind a caller's operation and lifecycle to the exact native source. */
export function validateSqliteReadBinding(operationId: string, value: unknown): void {
  const expected = Object.hasOwn(SQLITE_READ_IDENTITIES, operationId) ? SQLITE_READ_IDENTITIES[operationId] : undefined;
  const binding = object(value), derivation = object(binding.sourceDerivation);
  requireEvidence(expected && binding.handlerSha256 === expected[0] && binding.handlerGitBlobSha === expected[1]
    && binding.sideEffect === "lifecycle" && binding.databaseInitializationRequired === true
    && derivation.record === "provenance/derivations/omniroute-3.8.54-startup/manifest.json"
    && derivation.sha256 === "f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07"
    && binding.effectiveTreeSha256 === "1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4", "operation source binding mismatch");
}

/** Require the exact retained family artifacts; this does not authorize publication. */
export function validateSqliteReadReferences(effectValue: unknown, ingressValue: unknown): void {
  const effect = object(effectValue), ingress = object(ingressValue);
  requireEvidence(Object.keys(effect).sort().join(",") === "artifact,sha256" && effect.sha256 === SQLITE_NATIVE_SHA256
    && effect.artifact === `provenance/qualification/sqlite-read-native-${SQLITE_NATIVE_SHA256}.json`, "native reference mismatch");
  requireEvidence(Object.keys(ingress).sort().join(",") === "artifact,sha256" && ingress.sha256 === SQLITE_INGRESS_SHA256
    && ingress.artifact === `provenance/qualification/ingress-${SQLITE_INGRESS_SHA256}.json`, "ingress reference mismatch");
  const bytes = file(String(ingress.artifact));
  requireEvidence(hash(bytes) === SQLITE_INGRESS_SHA256, "ingress digest mismatch");
  const envelope = object(JSON.parse(bytes.toString()));
  const expected = (prefix: string, digest: string) => ({ artifact: `provenance/qualification/${prefix}-${digest}.json`, sha256: digest });
  requireEvidence(envelope.schemaVersion === 1 && envelope.classification === "research-only-not-qualification" && envelope.profile === "sqlite-read-projections"
    && Object.keys(envelope).sort().join(",") === "classification,controller,fault,profile,result,schemaVersion"
    && same(envelope.controller, expected("sqlite-read-http-controller", controllerDigest))
    && same(envelope.result, expected("sqlite-read-http-result", "67cdb9bbfcc33ae75858ef47a457c7d0efeecbd6c67de263d1dc3e025a6ae43d"))
    && same(envelope.fault, expected("sqlite-read-native-failure", SQLITE_FAULT_SHA256)), "ingress envelope mismatch");
  validateSqliteReadEvidence();
}
if (import.meta.main) console.log(JSON.stringify(validateSqliteReadEvidence()));
