import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { operationEvidenceBinding } from "../scripts/generate-contracts.ts";
import { validateSettingsReadNativeEvidence } from "../scripts/settings-read-native-evidence.ts";
import { validateIngressCohortReceipt } from "../scripts/ingress-cohort-evidence.ts";
import { operationRequiresIngressEvidence } from "../src/admin/eligibility.ts";
import { localSettingsReadContract } from "./fixtures/local-settings-read-contract.fixture.ts";
import type { SettingsRead } from "./fixtures/local-settings-reads.fixture.ts";

const root = process.cwd();
const native = JSON.parse(readFileSync("provenance/qualification/settings-read-native-55e1e92f1eb43fe263a9aca734345fedda4d9508a391fb2cee91c059e30e700e.json", "utf8"));
const ingress = JSON.parse(readFileSync("provenance/qualification/ingress-b267e8173a408c617fcd17d6829083b4b1c86b025b8cec00b00e493fe504a024.json", "utf8"));
// The archived four-route capture must be refreshed when its bound runner/catalog change.
// This local synthetic wrapper tests association only; it is never qualification evidence.
const legacyPreview = structuredClone(ingress);
for (const path of ["scripts/ingress-cohort.py", "test/fixtures/ingress-cohorts/catalog.json"]) legacyPreview.inputs[path] = createHash("sha256").update(readFileSync(path)).digest("hex");
const names: SettingsRead[] = ["auto-disable-accounts", "combo-defaults", "system-prompt", "payload-rules"];

test("exact native and matched ingress receipts independently bind four lifecycle settings reads", () => {
  for (const name of names) {
    const id = `GET /api/settings/${name}`, binding = operationEvidenceBinding(id, localSettingsReadContract(name));
    expect(operationRequiresIngressEvidence(id)).toBe(true);
    expect(binding.sideEffect).toBe("lifecycle");
    expect(binding.databaseInitializationRequired).toBe(true);
    expect(() => validateSettingsReadNativeEvidence(native, binding, id, root)).not.toThrow();
    expect(() => validateIngressCohortReceipt(legacyPreview, binding, id, root)).not.toThrow();
  }
  expect(operationRequiresIngressEvidence("GET /api/settings/thinking-budget")).toBe(true);
  const id = "GET /api/settings/thinking-budget", binding = operationEvidenceBinding(id, localSettingsReadContract("thinking-budget"));
  expect(() => validateSettingsReadNativeEvidence(native, binding, id, root)).not.toThrow();
  expect(() => validateIngressCohortReceipt(ingress, binding, id, root)).toThrow();
  expect(operationRequiresIngressEvidence("HEAD /api/settings/system-prompt")).toBe(false);
});

test("native evidence rejects drift, omitted cases and unreviewed effects", () => {
  const id = "GET /api/settings/system-prompt", binding = operationEvidenceBinding(id, localSettingsReadContract("system-prompt"));
  for (const mutate of [
    (v: any) => { v.observations[0].afterGet.databasePresent = false; },
    (v: any) => { v.observations.pop(); },
    (v: any) => { v.inputSha256["scripts/pinned-ingress.py"] = "0".repeat(64); },
    (v: any) => { v.sourceIdentity.nodeSha256 = "0".repeat(64); },
    (v: any) => { v.observations[6].projection.prefixPrompt = "private"; },
  ]) { const changed = structuredClone(native); mutate(changed); expect(() => validateSettingsReadNativeEvidence(changed, binding, id, root)).toThrow(); }
  expect(() => validateSettingsReadNativeEvidence(native, { ...binding, sideEffect: "read" }, id, root)).toThrow();
  expect(() => validateSettingsReadNativeEvidence(native, binding, "HEAD /api/settings/thinking-budget", root)).toThrow();
  expect(() => validateIngressCohortReceipt(ingress, { ...binding, sideEffect: "mutation" }, id, root)).toThrow();
});

test("fresh qualification selects exactly one native settings replay", async () => {
  const { selectSettingsReadNative, verifyFreshSettingsReadNative } = await import("../scripts/settings-read-native-verify.ts");
  const sha = "55e1e92f1eb43fe263a9aca734345fedda4d9508a391fb2cee91c059e30e700e";
  const entries = names.map(name => ({ operationId: `GET /api/settings/${name}`, status: "verified", contract: localSettingsReadContract(name), effectEvidence: { artifact: `provenance/qualification/settings-read-native-${sha}.json`, sha256: sha } }));
  expect(selectSettingsReadNative([], root)).toBeUndefined();
  expect(verifyFreshSettingsReadNative([], root)).toBe(0);
  expect(selectSettingsReadNative(entries, root)?.entries).toHaveLength(4);
  const fifth = { operationId: "GET /api/settings/thinking-budget", status: "verified", contract: localSettingsReadContract("thinking-budget"), effectEvidence: { artifact: `provenance/qualification/settings-read-native-${sha}.json`, sha256: sha } };
  expect(selectSettingsReadNative([...entries, fifth], root)?.entries).toHaveLength(5);
  expect(() => selectSettingsReadNative([fifth, ...entries.slice(1)], root)).toThrow();
  expect(() => selectSettingsReadNative(entries.slice(1), root)).toThrow();
  expect(() => selectSettingsReadNative([...entries, entries[0]], root)).toThrow();
  const invalid = structuredClone(entries); invalid[1]!.effectEvidence.sha256 = "0".repeat(64);
  expect(() => selectSettingsReadNative(invalid, root)).toThrow();
});
