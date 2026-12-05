/** Emit a private, explicitly held draft; never edit production eligibility. */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { getOperation } from '../../../src/admin/registry.ts';
import { operationEvidenceBinding } from '../../../scripts/generate-contracts.ts';
import { HELD_BODYLESS_IDS, heldBodylessContract } from './family.ts';
import { validateHeldBodylessStock } from './stock/fresh.ts';
const root = realpathSync(resolve(import.meta.dir, '../../..'));
const sha = (value: Uint8Array) => createHash('sha256').update(value).digest('hex');
function need(value: unknown): asserts value { if (!value) throw Error('Invalid held bodyless builder input'); }
export function buildHeldBodyless(outputDirectory: string): { status: string; operations: number; baselineRevision: string } {
  const output = resolve(outputDirectory), base = resolve(root, '.agents/state/held-bodyless'), rel = relative(base, output);
  need(isAbsolute(outputDirectory) && rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel) && realpathSync(resolve(output, '..')) === resolve(output, '..'));
  const env: NodeJS.ProcessEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  env.GIT_CONFIG_NOSYSTEM = '1'; env.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null'; env.GIT_NO_REPLACE_OBJECTS = '1';
  const baselineRevision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, env, encoding: 'utf8' }).trim();
  need(/^[a-f0-9]{40}$/.test(baselineRevision) && execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: root, env, encoding: 'utf8' }).trim() === '');
  const keyHome = mkdtempSync(resolve(tmpdir(), 'held-bodyless-signature-'));
  try { const keyEnv = { ...env, GNUPGHOME: keyHome }; execFileSync('gpg', ['--batch', '--no-options', '--import', resolve(root, '.github/crux-experts-release-signing-key.asc')], { env: keyEnv, stdio: 'ignore', timeout: 120000 });
    const verified = spawnSync('git', ['-c', 'gpg.program=gpg', 'verify-commit', '--raw', baselineRevision], { cwd: root, env: keyEnv, encoding: 'utf8', timeout: 120000 });
    const signers = [...(verified.stderr ?? '').matchAll(/^\[GNUPG:\] VALIDSIG ([A-F0-9]{40})\b/gm)]; need(verified.status === 0 && signers.length === 1 && signers[0]![1] === 'AF7968466B5B39C5E928FEFE716342D3EFBA5522');
  } finally { rmSync(keyHome, { recursive: true, force: true }); }
  const dir = resolve(import.meta.dir, 'stock'), result = readFileSync(resolve(dir, 'result.json')), controller = JSON.parse(readFileSync(resolve(dir, 'controller.json'), 'utf8')), driver = readFileSync(resolve(dir, 'http-driver.mjs'));
  validateHeldBodylessStock(controller, result, sha(driver));
  const baseline = execFileSync('git', ['show', `${baselineRevision}:contracts/release-eligibility.json`], { cwd: root, env, maxBuffer: 64 * 1024 * 1024 });
  const entries = JSON.parse(baseline.toString()).operations; need(Array.isArray(entries));
  const sources = [
    ['26b7bad55620e8e408c548838922c24df04623465f5b3ca83332e31b6eb0279b', '2d0b1d45a9dd7876677ef1a3f77ccc9a6609c643'],
    ['423292df8776d56cee1bbb2323a3f677c41f6bcc0d5b027e8a4ca3a2ed67d8d1', '544b586dc259a75a31d78c906a625c9d6c974f8f'],
  ];
  const operations = HELD_BODYLESS_IDS.map((id, index) => {
    const original = getOperation(id); need(original && original.coverage.status === 'unqualified' && !entries.some((row: { operationId: string }) => row.operationId === id));
    need(original.source.sha256 === sources[index]![0] && original.source.gitBlobSha === sources[index]![1]);
    const contract = heldBodylessContract(id), binding = id === HELD_BODYLESS_IDS[0] ? operationEvidenceBinding(id, contract) : null;
    if (binding) need(binding.handlerSha256 === original.source.sha256 && binding.handlerGitBlobSha === original.source.gitBlobSha);
    return { operationId: id, status: 'held', source: original.source, contract, binding,
      stockEvidence: { resultSha256: sha(result), controllerSha256: sha(readFileSync(resolve(dir, 'controller.json'))), driverSha256: sha(driver) },
      directTest: { path: 'test/held-bodyless-family.test.ts', sha256: sha(readFileSync(resolve(root, 'test/held-bodyless-family.test.ts'))) },
      missing: ['operation-specific retained direct outcome and effect evidence', 'validated lifecycle and ingress admission for this route', 'production generator and fresh verifier integration'],
    };
  });
  mkdirSync(output, { mode: 0o700 }); writeFileSync(resolve(output, 'candidate.json'), JSON.stringify({ status: 'held-not-production-qualification', baselineRevision, baselineEligibilitySha256: sha(baseline), operations }, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  return { status: 'held', operations: operations.length, baselineRevision };
}
if (import.meta.main) { if (process.argv.length !== 3 || !process.argv[2]) throw Error('usage: bun test/fixtures/held-bodyless/build.ts ABSOLUTE_PRIVATE_OUTPUT'); console.log(JSON.stringify(buildHeldBodyless(process.argv[2]))); }
