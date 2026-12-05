/** Produce held, source-bound candidate records; never edit the release inventory. */
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { canonicalJson, operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "./generate-contracts.ts";
import { COMPRESSION_COMBOS_INGRESS, COMPRESSION_COMBOS_NATIVE, validateCompressionCombosReferences } from "./compression-combos-evidence.ts";
import { getOperation } from "../src/admin/registry.ts";
import { COMPRESSION_COMBO_IDENTITIES, compressionComboContract } from "../src/admin/source-compression-combos.ts";

import type { OperationSourceContract } from "../src/admin/eligibility.ts";

const root = realpathSync(resolve(import.meta.dir, ".."));
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

function requireCandidate(value: unknown, message: string): asserts value {
  if (!value) throw new Error(`Settings-store candidate: ${message}`);
}

function object(value: unknown): Record<string, unknown> {
  requireCandidate(value && typeof value === "object" && !Array.isArray(value), "invalid object");
  return value as Record<string, unknown>;
}

export function buildCompressionCombosCandidate(outputDirectory: string): { status: "held"; operations: number; baselineRevision: string } {
  const output = resolve(outputDirectory);
  const allowed = resolve(root, ".agents/state/compression-combos");
  const local = relative(allowed, output);
  requireCandidate(isAbsolute(outputDirectory) && !isAbsolute(local) && local !== "" && local !== ".."
    && !local.startsWith(`..${sep}`) && realpathSync(resolve(output, "..")) === resolve(output, ".."),
  "output must be a fresh private task directory");

  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  env.GIT_CONFIG_NOSYSTEM = "1";
  env.GIT_CONFIG_GLOBAL = process.platform === "win32" ? "NUL" : "/dev/null";
  env.GIT_NO_REPLACE_OBJECTS = "1";
  const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, env, encoding: "utf8" }).trim();
  requireCandidate(/^[a-f0-9]{40}$/.test(revision), "invalid baseline revision");
  requireCandidate(execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: root, env, encoding: "utf8" }).trim() === "", "source must be clean");
  const keyHome = mkdtempSync(resolve(tmpdir(), "compression-combos-signature-"));
  try {
    const verifyEnv = { ...env, GNUPGHOME: keyHome };
    execFileSync("gpg", ["--batch", "--no-options", "--import", resolve(root, ".github/crux-experts-release-signing-key.asc")],
      { env: verifyEnv, stdio: "ignore", timeout: 120_000 });
    const signature = spawnSync("git", ["-c", "gpg.program=gpg", "verify-commit", "--raw", revision],
      { cwd: root, env: verifyEnv, encoding: "utf8", timeout: 120_000 });
    const signers = [...(signature.stderr ?? "").matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];
    requireCandidate(signature.status === 0 && signers.length === 1
      && signers[0]![1] === "AF7968466B5B39C5E928FEFE716342D3EFBA5522", "baseline commit signature mismatch");
  } finally {
    rmSync(keyHome, { recursive: true, force: true });
  }

  const baselineBytes = execFileSync("git", ["show", `${revision}:contracts/release-eligibility.json`],
    { cwd: root, env, maxBuffer: 64 * 1024 * 1024 });
  const baseline = object(JSON.parse(baselineBytes.toString("utf8")));
  requireCandidate(Array.isArray(baseline.operations), "baseline operations missing");
  const existing = new Set(baseline.operations.map(value => object(value).operationId));
  const lifecycleSha256 = "f6a59b181d29993517c9370db9eed08f0afb12109c89abdecb7efa971b0104c4";
  const life = { artifact: `provenance/qualification/core-lifecycle-${lifecycleSha256}.json`, sha256: lifecycleSha256 };
  const lifecycleBytes = readFileSync(resolve(root, life.artifact));
  requireCandidate(hash(lifecycleBytes) === life.sha256, "lifecycle receipt digest mismatch");
  const inputs = object(object(JSON.parse(lifecycleBytes.toString("utf8"))).inputSha256);
  for (const [name, expected] of Object.entries(inputs)) {
    requireCandidate(typeof expected === "string" && hash(readFileSync(resolve(root, name))) === expected,
      `lifecycle input changed: ${name}`);
  }
  const effect = { artifact: `provenance/qualification/compression-combos-native-${COMPRESSION_COMBOS_NATIVE}.json`, sha256: COMPRESSION_COMBOS_NATIVE };
  const ingress = { artifact: `provenance/qualification/ingress-${COMPRESSION_COMBOS_INGRESS}.json`, sha256: COMPRESSION_COMBOS_INGRESS };
  const testId = "test/compression-combos.test.ts";
  const caseSha256 = testCaseSourceHash(testId);
  const outcomes: Array<{ name: string; bytes: Buffer }> = [];
  const operations = Object.keys(COMPRESSION_COMBO_IDENTITIES).map(id => {
    requireCandidate(!existing.has(id), `baseline already has ${id}`);
    const original = getOperation(id);
    requireCandidate(original && original.coverage.status === "unqualified", `operation is not held: ${id}`);
    const contract = compressionComboContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const fullBinding = operationEvidenceBinding(id, contract);
    const { handlerSha256, handlerGitBlobSha, sideEffectSha256: _sideEffectSha256, ...binding } = fullBinding;
    requireCandidate(original.source.sha256 === handlerSha256 && original.source.gitBlobSha === handlerGitBlobSha, `source identity mismatch: ${id}`);
    const directPath = outcomeArtifactPath(id);
    validateCompressionCombosReferences(effect, ingress, id, fullBinding, directPath, root);
    const path = resolve(root, directPath);
    const info = lstatSync(path);
    requireCandidate(info.isFile() && !info.isSymbolicLink() && realpathSync(path) === path && info.size <= 2_000_000, `direct observation missing: ${id}`);
    const bytes = readFileSync(path);
    const value = JSON.parse(bytes.toString("utf8"));
    const digest = hash(canonicalJson(value));
    const outcomeSha256 = testOutcomeHash(id, testId, caseSha256, fullBinding, contract, outcomeArtifactPath(id));
    outcomes.push({ name: `${digest}.json`, bytes });
    return {
      operationId: id,
      status: "verified",
      reason: "Source-bound candidate with independently captured native and offline HTTP research; final combined replay and review are required.",
      source: { file: original.source.file, sha256: original.source.sha256, gitBlobSha: original.source.gitBlobSha },
      contract,
      binding,
      test: { id: testId, caseSha256, outcomeSha256, observedOutcome: `provenance/qualification/${digest}.json` },
      evidence: [
        { kind: "native-handler-observation", detail: "Cold and warm source-executed compression combo reads over disposable storage." },
        { kind: "offline-http-observation", detail: "Isolated official-image requests use synthetic SQLite rows and a bounded identifier projection." },
        { kind: "controlled-native-fault", detail: "Missing and seeded rows and a controlled storage fault are observed; the transport discards error bodies." },
      ],
      lifecycleEvidence: life,
      effectEvidence: effect,
      ingressEvidence: ingress,
    };
  });

  mkdirSync(output, { mode: 0o700 });
  const cases = resolve(output, "cases");
  mkdirSync(cases, { mode: 0o700 });
  for (const outcome of outcomes) {
    writeFileSync(resolve(cases, outcome.name), outcome.bytes, { flag: "wx", mode: 0o600 });
  }
  const candidate = { status: "held-not-production-qualification", baselineRevision: revision, baselineEligibilitySha256: hash(baselineBytes), operations };
  writeFileSync(resolve(output, "candidate.json"), `${JSON.stringify(candidate, null, 2)}\n`, { flag: "wx", mode: 0o600 });
  return { status: "held", operations: operations.length, baselineRevision: revision };
}

if (import.meta.main) {
  if (process.argv.length !== 3 || !process.argv[2]) {
    throw new Error("usage: bun scripts/build-compression-combos-candidate.ts <absolute-private-output-directory>");
  }
  console.log(JSON.stringify(buildCompressionCombosCandidate(process.argv[2])));
}
