/** Stage and replay the reviewed synthetic settings storage failure. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { stageSqliteReadNative } from "./sqlite-read-native-replay.ts";

const hash = (value: Uint8Array) => createHash("sha256").update(value).digest("hex");
function required(value: unknown, message: string): asserts value {
  if (!value) throw Error(`Settings-store fault evidence: ${message}`);
}
function object(value: unknown): Record<string, unknown> {
  required(value && typeof value === "object" && !Array.isArray(value), "invalid object");
  return value as Record<string, unknown>;
}
function safeFile(root: string, name: string): string {
  required(!isAbsolute(name) && !name.includes("\\") && name.split("/").every(part => part && part !== "." && part !== ".."), "invalid path");
  const path = resolve(root, name);
  const local = relative(root, path);
  const info = lstatSync(path);
  required(local !== ".." && !local.startsWith(`..${sep}`) && !isAbsolute(local) && info.isFile()
    && !info.isSymbolicLink() && realpathSync(path) === path && info.size < 32_000_000, "invalid file");
  return path;
}

/** Add only the reviewed fixtures and bounded export case set to the existing failure owner. */
export function stageSettingsStoreFault(root: string, parent: string): { stage: string; output: string } {
  const { stage, output } = stageSqliteReadNative(root, parent, "failure");
  const fixture = resolve(stage, "test/fixtures/pinned-ingress");
  for (const [source, target] of [
    ["test/fixtures/settings-store-native/lifecycle.mjs", "sqlite-read-native-lifecycle.mjs"],
    ["src/admin/source-settings-store-reads.ts", "sqlite-read-projection.ts"],
    ["test/fixtures/settings-store-native/failure.mjs", "sqlite-read-native-failure.mjs"],
  ]) copyFileSync(safeFile(root, source!), resolve(fixture, target!));
  const owner = safeFile(stage, "scripts/pinned-ingress.py");
  const text = readFileSync(owner, "utf8");
  const before = "{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}";
  const after = "{'memory', 'qdrant', 'quota-store'}";
  required(text.split(before).length === 2, "unexpected source owner");
  writeFileSync(owner, text.replace(before, after));
  required(hash(readFileSync(owner)) === "8347b2ca6067e4828d194feb2a0ca1724c3a1709549cbc622d8d3cc586af605c", "changed producer");
  required(hash(readFileSync(resolve(fixture, "sqlite-read-native-failure.mjs"))) === "f37d09d2d9d147af1b7f0b3512f96eb073de3dcffd627136e9d8e807be9bc6d8", "changed fault fixture");
  return { stage, output };
}

/** Check exact staged inputs before considering bounded fault observations. */
export function validateSettingsStoreFault(receipt: unknown, stage: string): void {
  const data = object(receipt);
  const inputs = object(data.inputSha256);
  const identity = object(data.sourceIdentity);
  required(data.status === "research-observed" && data.qualification === false && data.driver === "node:sqlite", "invalid identity");
  const declaration = object(JSON.parse(readFileSync(safeFile(stage, "test/pinned-ingress.test.ts.inputs.json"), "utf8")));
  required(declaration.schemaVersion === 1 && Array.isArray(declaration.files) && declaration.files.every(item => typeof item === "string"), "invalid declaration");
  const names = ["test/pinned-ingress.test.ts", "test/pinned-ingress.test.ts.inputs.json", ...declaration.files as string[]];
  required(new Set(names).size === names.length && JSON.stringify(Object.keys(inputs).sort()) === JSON.stringify([...names].sort()), "input closure");
  for (const name of names) required(inputs[name] === hash(readFileSync(safeFile(stage, name))), `input mismatch: ${name}`);
  required(identity.coreOriginalSha256 === "f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e"
    && identity.coreExecutedSha256 === "ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5", "core identity");
  const cases = object(data.cases);
  required(JSON.stringify(Object.keys(cases).sort()) === JSON.stringify(["memory", "qdrant", "quota-store"]), "route set");
  const projections: Record<string, unknown> = {
    memory: { enabled: true },
    qdrant: { enabled: true, hasApiKey: true },
    "quota-store": { redisUrlConfigured: true },
  };
  for (const [name, expected] of Object.entries(projections)) {
    const row = object(cases[name]);
    required(JSON.stringify(Object.keys(row).sort()) === JSON.stringify(["faultCalls", "leaked", "projection", "recoveredStatus", "recoveryUnchanged", "status", "threw", "unchanged"])
      && row.status === 500 && row.threw === false && row.faultCalls === 1 && row.leaked === true
      && row.recoveredStatus === 200 && row.unchanged === true && row.recoveryUnchanged === true
      && JSON.stringify(row.projection) === JSON.stringify(expected), `fault observation: ${name}`);
  }
}

export function replaySettingsStoreFault(root: string): unknown {
  required(isAbsolute(root) && realpathSync(root) === root, "invalid source root");
  const names = ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"];
  const inputs = names.map(name => {
    const value = process.env[name];
    required(value && isAbsolute(value), `requires absolute ${name}`);
    return value;
  });
  const parent = mkdtempSync(resolve(realpathSync(tmpdir()), "settings-store-fault-"));
  try {
    const { stage, output } = stageSettingsStoreFault(root, parent);
    const text = execFileSync("python3", [safeFile(stage, "scripts/pinned-ingress.py"), "--real-core", "--node", inputs[0]!, "--source-archive", inputs[1]!, "--dependency-dir", inputs[2]!, "--bwrap", inputs[3]!, "--output-dir", output],
      { cwd: stage, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const result = object(JSON.parse(text));
    required(result.exitCode === 0 && result.researchOnly === true && result.scenario === "actual-core-cold-warm" && typeof result.output === "string", "invalid producer result");
    const run = result.output;
    required(/^ingress-run-[a-f0-9]{12}$/.test(relative(output, run)) && realpathSync(run) === run, "invalid run path");
    const receipt: unknown = JSON.parse(readFileSync(safeFile(run, "export/sqlite-read-native-failure.json"), "utf8"));
    validateSettingsStoreFault(receipt, stage);
    rmSync(parent, { recursive: true, force: true });
    return receipt;
  } catch {
    const error = Error("Settings-store fault replay failed; its private workspace was retained");
    Object.defineProperty(error, "workspace", { value: parent, enumerable: false });
    throw error;
  }
}
