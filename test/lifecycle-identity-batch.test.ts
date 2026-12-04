import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createLifecycleIdentityBatch } from "../scripts/generate-contracts.ts";

test("lifecycle identities are reused only within a completed byte-validated batch", () => {
  let input = "authenticated-v1", reads = 0, runs = 0;
  const batch = createLifecycleIdentityBatch(() => { reads++; return input; }, () => { runs++; return { alpha: 1, beta: 2 }; });
  expect(batch.get().alpha).toBe(1);
  expect(batch.get().beta).toBe(2);
  expect({ reads, runs }).toEqual({ reads: 1, runs: 1 });
  batch.finish();
  expect({ reads, runs }).toEqual({ reads: 2, runs: 1 });
  expect(() => batch.get()).toThrow("closed");
  expect(() => batch.finish()).toThrow("closed");
  const another = createLifecycleIdentityBatch(() => { reads++; return input; }, () => { runs++; return {}; });
  another.get();
  another.finish();
  expect({ reads, runs }).toEqual({ reads: 4, runs: 2 });
  const stale = createLifecycleIdentityBatch(() => input, () => ({ safe: true }));
  stale.get();
  input = "authenticated-v2";
  expect(() => stale.finish()).toThrow("producer inputs changed");
  expect(() => stale.get()).toThrow("closed");
});

test("lifecycle batch fails closed on unreadable inputs and failed producers", () => {
  let available = true;
  const inaccessible = createLifecycleIdentityBatch(() => { if (!available) throw new Error("input unavailable"); return "one"; }, () => ({}));
  inaccessible.get();
  available = false;
  expect(() => inaccessible.finish()).toThrow("input unavailable");
  expect(() => inaccessible.get()).toThrow("closed");
  const failure = createLifecycleIdentityBatch(() => "one", () => { throw new Error("producer failed"); });
  expect(() => failure.get()).toThrow("producer failed");
  expect(() => failure.get()).toThrow("closed");
  const unused = createLifecycleIdentityBatch(() => { throw new Error("unneeded"); }, () => ({}));
  expect(() => unused.finish()).not.toThrow();
});


test("batch refuses changed or removed authenticated input bytes at finalization", async () => {
  const directory = await mkdtemp(resolve(import.meta.dir, ".lifecycle-batch-"));
  const file = join(directory, "input");
  const digest = () => createHash("sha256").update(readFileSync(file)).digest("hex");
  try {
    await writeFile(file, "one");
    const stale = createLifecycleIdentityBatch(digest, () => ({ value: 1 }));
    stale.get();
    await writeFile(file, "two");
    expect(() => stale.finish()).toThrow("producer inputs changed");
    const missing = createLifecycleIdentityBatch(digest, () => ({ value: 2 }));
    missing.get();
    await rm(file);
    expect(() => missing.finish()).toThrow();
    expect(() => missing.get()).toThrow("closed");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

// Exercise the public production entry point with a tiny controlled producer;
// this does not claim to execute or authenticate the real isolated producer.
(process.platform === "win32" ? test.skip : test)("public lifecycle validation rejects a producer input change before returning", async () => {
  const { validateCoreLifecycleEvidence } = await import("../scripts/generate-contracts.ts");
  const { chmod, mkdir } = await import("node:fs/promises");
  const directory = await mkdtemp(resolve(import.meta.dir, ".lifecycle-producer-"));
  const root = resolve(import.meta.dir, "..");
  const keyFile = join(directory, "key"), expectedFile = join(directory, "expected.json");
  const derivation = { record: "provenance/derivations/fixture.json", sha256: "a".repeat(64) };
  const binding = { sourceDerivation: derivation, effectiveTreeSha256: "b".repeat(64) };
  const phase = (name: "cold" | "warm") => ({ phase: name, driver: "node:sqlite", ping: true, healthWorker: true, healthy: true, settingsPersisted: true, databaseExistedBefore: name === "warm", runtimeSettingApplied: name === "cold", hotReloadFailure: false, tableCount: 2, migrationCount: 3, tableSha256: "c".repeat(64), migrationSha256: "d".repeat(64) });
  const authStatus = { cold: { invalidRejected: true, validAccepted: true, databaseExistedBefore: false, onboardingBefore: "absent", onboardingAfter: "persisted", invalidNoDatabase: true }, warm: { invalidRejected: true, validAccepted: true, databaseExistedBefore: true, onboardingBefore: "persisted", onboardingAfter: "persisted", cachedRevocation: true, revocationAfterExpiry: true, passwordCutoffAfterExpiry: true } };
  const artifact = { status: "research-observed", qualification: false, boundary: "Direct pinned core and settings in isolated Node processes; auth uses a separate persistent database and an explicit cookie boundary; no HTTP, authorization, packaged application or operation qualification.", identity: { ...binding, runnerSourceSha256: "e".repeat(64), runnerArguments: ["/runtime/node", "--import", "tsx/esm", "/work/app/src/lib/db/pinnedLifecycleFixture.mjs"] }, inputSha256: { [crypto.randomUUID()]: "f".repeat(64) }, isolation: { network: "private-loopback-only", capabilities: "dropped", source: "read-only", processes: "separate-cold-warm", startupRegressions: "passed" }, cold: phase("cold"), warm: phase("warm"), authStatus };
  const bytes = JSON.stringify(artifact), digest = createHash("sha256").update(bytes).digest("hex");
  const relative = `provenance/qualification/core-lifecycle-${digest}.json`;
  const target = resolve(root, relative);
  const names = ["PATH", "CASE_KEY_FILE", "CASE_EXPECTED_FILE", "CASE_MUTATE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_NODE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"] as const;
  const prior = Object.fromEntries(names.map(name => [name, process.env[name]]));
  try {
    await mkdir(resolve(root, "provenance/qualification"), { recursive: true });
    await writeFile(target, bytes, { flag: "wx" });
    await writeFile(expectedFile, bytes);
    await writeFile(keyFile, JSON.stringify("1".repeat(64)));
    const python = join(directory, "python3");
    await writeFile(python, '#!/bin/sh\nif [ "$4" = "expected_core_lifecycle_input_key" ]; then /bin/cat "$CASE_KEY_FILE"; else /bin/cat "$CASE_EXPECTED_FILE"; if [ "$CASE_MUTATE" = "1" ]; then printf \'"%064d"\' 2 > "$CASE_KEY_FILE"; fi; fi\n');
    await chmod(python, 0o700);
    Object.assign(process.env, { PATH: `${directory}:${prior.PATH ?? ""}`, CASE_KEY_FILE: keyFile, CASE_EXPECTED_FILE: expectedFile, CASE_MUTATE: "0", PINNED_INGRESS_ARCHIVE: join(directory, "archive"), PINNED_INGRESS_NODE: join(directory, "node"), PINNED_INGRESS_DEPENDENCIES: join(directory, "deps"), PINNED_INGRESS_BWRAP: join(directory, "bwrap") });
    expect(() => validateCoreLifecycleEvidence({ artifact: relative, sha256: digest }, binding)).not.toThrow();
    process.env.CASE_MUTATE = "1";
    expect(() => validateCoreLifecycleEvidence({ artifact: relative, sha256: digest }, binding)).toThrow("producer inputs changed");
  } finally {
    for (const name of names) { if (prior[name] === undefined) delete process.env[name]; else process.env[name] = prior[name]; }
    await rm(target, { force: true });
    await rm(directory, { recursive: true, force: true });
  }
});
