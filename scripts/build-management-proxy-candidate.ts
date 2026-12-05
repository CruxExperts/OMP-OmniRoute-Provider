/** Produce held, source-bound candidate records; never edit the release management proxy. */
import { spawnSync, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { canonicalJson, operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from "./generate-contracts.ts";
import { MANAGEMENT_PROXY_INGRESS, MANAGEMENT_PROXY_NATIVE, validateManagementProxyReferences } from "./management-proxy-evidence.ts";
import { getOperation } from "../src/admin/registry.ts";
import { managementProxyContract } from "../src/admin/source-management-proxy-contracts.ts";
import { MANAGEMENT_PROXY_IDENTITIES } from "../src/admin/source-management-proxy-views.ts";
import type { OperationSourceContract } from "../src/admin/eligibility.ts";

const root = realpathSync(resolve(import.meta.dir, ".."));
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

function requireCandidate(value: unknown, message: string): asserts value {
  if (!value) throw new Error(`DB management proxy candidate: ${message}`);
}

function object(value: unknown): Record<string, unknown> {
  requireCandidate(value && typeof value === "object" && !Array.isArray(value), "invalid object");
  return value as Record<string, unknown>;
}

export function buildManagementProxyCandidate(outputDirectory: string): { status: "held"; operations: number; baselineRevision: string } {
  const output = resolve(outputDirectory);
  const allowed = resolve(root, ".agents/state/management-proxy");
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
  requireCandidate(execFileSync("git",["status","--porcelain","--untracked-files=all"],{cwd:root,env,encoding:"utf8"}).trim()==="", "candidate source must be clean");
  const keyHome = mkdtempSync(resolve(tmpdir(), "management proxy-candidate-signature-"));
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
  const lifecycle = baseline.operations.map(value => object(value).lifecycleEvidence).find(value => value !== undefined);
  const life = object(lifecycle);
  requireCandidate(typeof life.artifact === "string" && /^provenance\/qualification\/core-lifecycle-[a-f0-9]{64}\.json$/.test(life.artifact)
    && typeof life.sha256 === "string" && life.artifact.endsWith(`${life.sha256}.json`)
    && hash(readFileSync(resolve(root, life.artifact))) === life.sha256, "baseline lifecycle evidence mismatch");
  const effect = { artifact: `provenance/qualification/management-proxy-native-${MANAGEMENT_PROXY_NATIVE}.json`, sha256: MANAGEMENT_PROXY_NATIVE };
  const ingress = { artifact: `provenance/qualification/ingress-${MANAGEMENT_PROXY_INGRESS}.json`, sha256: MANAGEMENT_PROXY_INGRESS };
  const testId = "test/management-proxy-candidates.test.ts";
  const caseSha256 = testCaseSourceHash(testId);
  const outcomes: Array<{ name: string; bytes: Buffer }> = [];
  const operations = Object.keys(MANAGEMENT_PROXY_IDENTITIES).map(id => {
    requireCandidate(!existing.has(id), `baseline already has ${id}`);
    const original = getOperation(id);
    requireCandidate(original && original.coverage.status === "unqualified", `operation is not held: ${id}`);
    const contract = managementProxyContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const fullBinding = operationEvidenceBinding(id, contract);
    const { handlerSha256, handlerGitBlobSha, sideEffectSha256: _sideEffectSha256, ...binding } = fullBinding;
    requireCandidate(original.source.sha256 === handlerSha256 && original.source.gitBlobSha === handlerGitBlobSha, `source identity mismatch: ${id}`);
    const directPath = outcomeArtifactPath(id);
    validateManagementProxyReferences(effect, ingress, id, fullBinding, directPath, root);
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
        { kind: "native-handler-observation", detail: "Cold and warm source-executed management proxy reads over disposable storage." },
        { kind: "offline-http-observation", detail: "Source-bound, isolated official-image HTTP observation with synthetic data and bounded projections." },
        { kind: "controlled-native-fault", detail: "Counted native storage faults show source errors and thrown failures, unchanged rows and recovery; client transport suppresses the synthetic marker." },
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
    throw new Error("usage: bun scripts/build-management proxy-candidate.ts <absolute-private-output-directory>");
  }
  console.log(JSON.stringify(buildManagementProxyCandidate(process.argv[2])));
}
