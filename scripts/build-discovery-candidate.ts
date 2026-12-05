/** Build two private, evidence-bound candidate records; never edit release inventory. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { canonicalJson, operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from './generate-contracts.ts';
import { DISCOVERY_INGRESS_SHA256, DISCOVERY_NATIVE_SHA256, validateDiscoveryReferences } from './discovery-evidence.ts';
import { discoveryCatalogContract } from '../src/admin/source-discovery-catalog-contracts.ts';
import { getOperation } from '../src/admin/registry.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';

const root = realpathSync(resolve(import.meta.dir, '..'));
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
function required(value: unknown, message: string): asserts value { if (!value) throw Error(`Discovery candidate: ${message}`); }
function object(value: unknown): Record<string, any> { required(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }

export function buildDiscoveryCandidate(outputDirectory: string): { status: 'held'; operations: number; baselineRevision: string } {
  const output = resolve(outputDirectory), allowed = resolve(root, '.agents/state/discovery-catalog'), local = relative(allowed, output);
  required(isAbsolute(outputDirectory) && local !== '' && local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local) && realpathSync(resolve(output, '..')) === resolve(output, '..'), 'invalid private output');
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_CONFIG_NOSYSTEM = '1'; env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null'; env.GIT_NO_REPLACE_OBJECTS = '1';
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, env, encoding: 'utf8' }).trim();
  required(/^[a-f0-9]{40}$/.test(revision), 'invalid baseline revision');
  const keyHome = mkdtempSync(resolve(tmpdir(), 'discovery-candidate-key-'));
  try {
    const verifyEnv = { ...env, GNUPGHOME: keyHome };
    execFileSync('gpg', ['--batch', '--no-options', '--import', resolve(root, '.github/crux-experts-release-signing-key.asc')], { env: verifyEnv, stdio: 'ignore', timeout: 120_000 });
    const signature = spawnSync('git', ['-c', 'gpg.program=gpg', 'verify-commit', '--raw', revision], { cwd: root, env: verifyEnv, encoding: 'utf8', timeout: 120_000 });
    const signers = [...(signature.stderr ?? '').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];
    required(signature.status === 0 && signers.length === 1 && signers[0]![1] === 'AF7968466B5B39C5E928FEFE716342D3EFBA5522', 'baseline signature mismatch');
  } finally { rmSync(keyHome, { recursive: true, force: true }); }
  const baselineBytes = execFileSync('git', ['show', `${revision}:contracts/release-eligibility.json`], { cwd: root, env, maxBuffer: 64 * 1024 * 1024 });
  const baseline = object(JSON.parse(baselineBytes.toString('utf8')));
  required(Array.isArray(baseline.operations), 'baseline operations missing');
  const existing = new Set(baseline.operations.map((value: unknown) => object(value).operationId));
  const lifecycle = object(baseline.operations.map((value: unknown) => object(value).lifecycleEvidence).find((value: unknown) => value !== undefined));
  required(typeof lifecycle.artifact === 'string' && /^provenance\/qualification\/core-lifecycle-[a-f0-9]{64}\.json$/.test(lifecycle.artifact)
    && typeof lifecycle.sha256 === 'string' && lifecycle.artifact.endsWith(`${lifecycle.sha256}.json`) && hash(readFileSync(resolve(root, lifecycle.artifact))) === lifecycle.sha256, 'baseline lifecycle mismatch');
  const effect = { artifact: `provenance/qualification/discovery-native-${DISCOVERY_NATIVE_SHA256}.json`, sha256: DISCOVERY_NATIVE_SHA256 };
  const ingress = { artifact: `provenance/qualification/ingress-${DISCOVERY_INGRESS_SHA256}.json`, sha256: DISCOVERY_INGRESS_SHA256 };
  const testId = 'test/discovery-catalog-candidates.test.ts', caseSha256 = testCaseSourceHash(testId);
  const outcomes: Array<{ name: string; bytes: Buffer }> = [];
  const operations = ['GET /api/pricing/models', 'GET /api/provider-models'].map(id => {
    required(!existing.has(id), `already qualified: ${id}`);
    const source = getOperation(id);
    required(source && source.coverage.status === 'unqualified', `source is not held: ${id}`);
    const contract = discoveryCatalogContract(id, operationContractTemplate(id) as unknown as OperationSourceContract);
    const full = operationEvidenceBinding(id, contract);
    validateDiscoveryReferences(effect, ingress, id, full, root);
    const { handlerSha256, handlerGitBlobSha, sideEffectSha256: _sideEffectSha256, ...binding } = full;
    required(source.source.sha256 === handlerSha256 && source.source.gitBlobSha === handlerGitBlobSha, `source mismatch: ${id}`);
    const path = resolve(root, outcomeArtifactPath(id)), info = lstatSync(path);
    required(info.isFile() && !info.isSymbolicLink() && realpathSync(path) === path && info.size <= 2_000_000, `outcome missing: ${id}`);
    const bytes = readFileSync(path), value = JSON.parse(bytes.toString('utf8'));
    const digest = hash(canonicalJson(value)), outcomeSha256 = testOutcomeHash(id, testId, caseSha256, full, contract, outcomeArtifactPath(id));
    outcomes.push({ name: `${digest}.json`, bytes });
    return { operationId: id, status: 'verified', reason: 'Source-bound private candidate pending final combined qualification.',
      source: { file: source.source.file, sha256: source.source.sha256, gitBlobSha: source.source.gitBlobSha }, contract, binding,
      test: { id: testId, caseSha256, outcomeSha256, observedOutcome: `provenance/qualification/${digest}.json` },
      evidence: [{ kind: 'native-handler-observation', detail: 'Cold and warm source-executed native observations.' }, { kind: 'offline-http-observation', detail: 'Stock image HTTP observations with synthetic input and bounded projections.' }, { kind: 'controlled-native-fault', detail: 'Database fault, redacted failure and full projection recovery.' }],
      lifecycleEvidence: lifecycle, effectEvidence: effect, ingressEvidence: ingress };
  });
  mkdirSync(output, { mode: 0o700 });
  const cases = resolve(output, 'cases'); mkdirSync(cases, { mode: 0o700 });
  for (const item of outcomes) writeFileSync(resolve(cases, item.name), item.bytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(output, 'candidate.json'), `${JSON.stringify({ status: 'held-not-production-qualification', baselineRevision: revision, baselineEligibilitySha256: hash(baselineBytes), operations }, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  return { status: 'held', operations: operations.length, baselineRevision: revision };
}
if (import.meta.main) {
  if (process.argv.length !== 3 || !process.argv[2]) throw Error('usage: bun scripts/build-discovery-candidate.ts <absolute-private-output-directory>');
  console.log(JSON.stringify(buildDiscoveryCandidate(process.argv[2])));
}
