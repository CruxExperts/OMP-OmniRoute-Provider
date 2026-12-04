import { spawnSync } from "node:child_process";
import { afterAll, afterEach, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { assertFreshCohortMatches, verifyFreshIngressCohorts } from "../scripts/ingress-cohort-verify.ts";
const originalEnv = { ...process.env };
const root = mkdtempSync(resolve(tmpdir(), "cohort-verifier-test-"));
const base = resolve(root, "test/fixtures/ingress-cohorts");
const evidence = resolve(root, "provenance/qualification");
mkdirSync(base, { recursive: true }); mkdirSync(evidence, { recursive: true });
const actualBase = resolve(import.meta.dir, "fixtures/ingress-cohorts");
const catalog = readFileSync(resolve(actualBase, "catalog.json"));
for (const name of Object.keys(JSON.parse(catalog.toString()).profiles)) {
  copyFileSync(resolve(actualBase, name + ".json"), resolve(base, name + ".json"));
}
writeFileSync(resolve(base, "catalog.json"), catalog);
function entry(id: string, content: Record<string, unknown> = { producer: "ingress-cohort", profile: "public-lifecycle", classification: "research-only-not-qualification" }) {
  const bytes = Buffer.from(JSON.stringify(content)), digest = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(resolve(evidence, `ingress-${digest}.json`), bytes);
  return { status: "verified", operationId: id, ingressEvidence: { artifact: `provenance/qualification/ingress-${digest}.json`, sha256: digest } };
}
afterEach(() => { for (const key of ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"]) { if (originalEnv[key] === undefined) delete process.env[key]; else process.env[key] = originalEnv[key]; } writeFileSync(resolve(base, "catalog.json"), catalog); });
afterAll(() => rmSync(root, { recursive: true, force: true }));
test("cohort associations cannot skip a fresh replay", () => {
  for (const key of ["PINNED_INGRESS_NODE", "PINNED_INGRESS_ARCHIVE", "PINNED_INGRESS_DEPENDENCIES", "PINNED_INGRESS_BWRAP"]) delete process.env[key];
  const get = entry("GET /healthz"), head = entry("HEAD /healthz");
  expect(() => verifyFreshIngressCohorts([get, head], root)).toThrow(/requires PINNED_INGRESS_NODE/);
  expect(() => verifyFreshIngressCohorts([get], root)).toThrow(/Incomplete cohort/);
  const conflicting = entry("HEAD /healthz", { producer: "ingress-cohort", profile: "public-lifecycle", classification: "research-only-not-qualification", altered: true });
  expect(() => verifyFreshIngressCohorts([get, conflicting], root)).toThrow(/Conflicting/);
  const broken = structuredClone(head); broken.ingressEvidence.sha256 = "0".repeat(64);
  expect(() => verifyFreshIngressCohorts([get, broken], root)).toThrow(/digest/);
  writeFileSync(resolve(base, "catalog.json"), JSON.stringify({ schemaVersion: 1, profiles: {} }));
  expect(() => verifyFreshIngressCohorts([get, head], root)).toThrow(/not bound/);
});


test("fresh cohort comparison rejects stale observations", () => {
  const expected = { profile: "public-lifecycle", cases: [{ status: 200 }] };
  expect(() => assertFreshCohortMatches(structuredClone(expected), expected, "public-lifecycle")).not.toThrow();
  expect(() => assertFreshCohortMatches({ profile: "public-lifecycle", cases: [] }, expected, "public-lifecycle")).toThrow(/differs/);
  expect(() => assertFreshCohortMatches({ profile: "public-lifecycle", cases: [{ status: 503 }] }, expected, "public-lifecycle")).toThrow(/differs/);
});


test("shared Python adapter enforces profile and case boundaries", () => {
  const result = spawnSync("python3", [resolve(import.meta.dir, "ingress-cohort.test.py")], { encoding: "utf8" });
  expect(result.status).toBe(0);
});
