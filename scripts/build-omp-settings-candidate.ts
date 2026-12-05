/** Build one private OMP settings record, without changing release inventory. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { canonicalJson, operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from './generate-contracts.ts';
import { CLI_SETTINGS_SOURCE_SHA256 } from './cli-settings-evidence.ts';
import { CLI_OMP_INGRESS_SHA256, validateCliOmpReferences } from './cli-settings-omp-evidence.ts';
import { ompSettingsContract } from '../src/admin/source-omp-settings-contract.ts';
import { OMP_SETTINGS_ID } from '../src/admin/source-omp-settings.ts';
import { getOperation } from '../src/admin/registry.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';

const root = realpathSync(resolve(import.meta.dir, '..'));
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
function required(value: unknown, message: string): asserts value { if (!value) throw Error(`OMP candidate: ${message}`); }
function object(value: unknown): Record<string, any> { required(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }
export function buildOmpSettingsCandidate(outputDirectory: string): { status: 'held'; operations: 1; baselineRevision: string } {
  const output = resolve(outputDirectory), allowed = resolve(root, '.agents/state/omp-settings'), local = relative(allowed, output);
  required(isAbsolute(outputDirectory) && local !== '' && local !== '..' && !local.startsWith(`..${sep}`) && !isAbsolute(local) && realpathSync(resolve(output, '..')) === resolve(output, '..'), 'invalid private output');
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_CONFIG_NOSYSTEM = '1'; env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null'; env.GIT_NO_REPLACE_OBJECTS = '1';
  const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, env, encoding: 'utf8' }).trim();
  required(/^[a-f0-9]{40}$/.test(revision), 'invalid baseline revision');
  const keyHome = mkdtempSync(resolve(tmpdir(), 'omp-candidate-key-'));
  try {
    const verifyEnv = { ...env, GNUPGHOME: keyHome };
    execFileSync('gpg', ['--batch', '--no-options', '--import', resolve(root, '.github/crux-experts-release-signing-key.asc')], { env: verifyEnv, stdio: 'ignore', timeout: 120_000 });
    const signature = spawnSync('git', ['-c', 'gpg.program=gpg', 'verify-commit', '--raw', revision], { cwd: root, env: verifyEnv, encoding: 'utf8', timeout: 120_000 });
    const signers = [...(signature.stderr ?? '').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)];
    required(signature.status === 0 && signers.length === 1 && signers[0]![1] === 'AF7968466B5B39C5E928FEFE716342D3EFBA5522', 'baseline signature mismatch');
  } finally { rmSync(keyHome, { recursive: true, force: true }); }
  const baselineBytes = execFileSync('git', ['show', `${revision}:contracts/release-eligibility.json`], { cwd: root, env, maxBuffer: 64 * 1024 * 1024 });
  const baseline = object(JSON.parse(baselineBytes.toString('utf8')));
  required(Array.isArray(baseline.operations) && !baseline.operations.some((item: unknown) => object(item).operationId === OMP_SETTINGS_ID), 'baseline already contains OMP');
  const lifecycle = object(baseline.operations.map((value: unknown) => object(value).lifecycleEvidence).find((value: unknown) => value !== undefined));
  required(typeof lifecycle.artifact === 'string' && /^provenance\/qualification\/core-lifecycle-[a-f0-9]{64}\.json$/.test(lifecycle.artifact)
    && typeof lifecycle.sha256 === 'string' && lifecycle.artifact.endsWith(`${lifecycle.sha256}.json`) && hash(readFileSync(resolve(root, lifecycle.artifact))) === lifecycle.sha256, 'baseline lifecycle mismatch');
  const source = getOperation(OMP_SETTINGS_ID);
  required(source && source.coverage.status === 'unqualified', 'OMP source is not held');
  const contract = ompSettingsContract(OMP_SETTINGS_ID, operationContractTemplate(OMP_SETTINGS_ID) as unknown as OperationSourceContract);
  const full = operationEvidenceBinding(OMP_SETTINGS_ID, contract);
  const effect = { artifact: `provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`, sha256: CLI_SETTINGS_SOURCE_SHA256 };
  const ingress = { artifact: `provenance/qualification/ingress-${CLI_OMP_INGRESS_SHA256}.json`, sha256: CLI_OMP_INGRESS_SHA256 };
  validateCliOmpReferences(effect, ingress, OMP_SETTINGS_ID, full, root);
  const { handlerSha256, handlerGitBlobSha, sideEffectSha256: _sideEffectSha256, ...binding } = full;
  required(source.source.sha256 === handlerSha256 && source.source.gitBlobSha === handlerGitBlobSha, 'source identity mismatch');
  const testId = 'test/cli-settings-omp-detection.test.ts', caseSha256 = testCaseSourceHash(testId), path = resolve(root, outcomeArtifactPath(OMP_SETTINGS_ID)), info = lstatSync(path);
  required(info.isFile() && !info.isSymbolicLink() && realpathSync(path) === path && info.size <= 2_000_000, 'direct outcome missing');
  const bytes = readFileSync(path), digest = hash(canonicalJson(JSON.parse(bytes.toString('utf8'))));
  const outcomeSha256 = testOutcomeHash(OMP_SETTINGS_ID, testId, caseSha256, full, contract, outcomeArtifactPath(OMP_SETTINGS_ID));
  const operation = { operationId: OMP_SETTINGS_ID, status: 'verified', reason: 'Source-bound private candidate pending final combined qualification.',
    source: { file: source.source.file, sha256: source.source.sha256, gitBlobSha: source.source.gitBlobSha }, contract, binding,
    test: { id: testId, caseSha256, outcomeSha256, observedOutcome: `provenance/qualification/${digest}.json` },
    evidence: [{ kind: 'native-handler-observation', detail: 'Pinned source with an inert which fixture and isolated home.' }, { kind: 'offline-http-observation', detail: 'Stock image denial, detection, malformed data, fault and recovery.' }],
    lifecycleEvidence: lifecycle, effectEvidence: effect, ingressEvidence: ingress };
  mkdirSync(output, { mode: 0o700 });
  const cases = resolve(output, 'cases'); mkdirSync(cases, { mode: 0o700 });
  writeFileSync(resolve(cases, `${digest}.json`), bytes, { flag: 'wx', mode: 0o600 });
  writeFileSync(resolve(output, 'candidate.json'), `${JSON.stringify({ status: 'held-not-production-qualification', baselineRevision: revision, baselineEligibilitySha256: hash(baselineBytes), operations: [operation] }, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  return { status: 'held', operations: 1, baselineRevision: revision };
}
if (import.meta.main) {
  if (process.argv.length !== 3 || !process.argv[2]) throw Error('usage: bun scripts/build-omp-settings-candidate.ts <absolute-private-output-directory>');
  console.log(JSON.stringify(buildOmpSettingsCandidate(process.argv[2])));
}
