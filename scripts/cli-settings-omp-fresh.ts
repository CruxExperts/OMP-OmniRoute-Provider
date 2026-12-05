/** Replay the OMP-only offline stock observation after fresh direct outcomes exist. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { canonicalizeJson } from '../src/admin/registry.ts';
import { ompSettingsIdentity } from '../src/admin/source-omp-settings.ts';
import { operationEvidenceBinding } from './generate-contracts.ts';
import { CLI_SETTINGS_SOURCE_SHA256 } from './cli-settings-evidence.ts';
import { CLI_OMP_CONTROLLER_SHA256, CLI_OMP_RESULT_SHA256, validateCliOmpReferences } from './cli-settings-omp-evidence.ts';

function requireFresh(value: unknown, message: string): asserts value { if (!value) throw Error(`OMP settings fresh replay: ${message}`); }
function object(value: unknown): Record<string, any> { requireFresh(value && typeof value === 'object' && !Array.isArray(value), 'invalid object'); return value as Record<string, any>; }
const same = (a: unknown, b: unknown) => canonicalizeJson(a) === canonicalizeJson(b);

export function validateFreshCliOmpResult(controller: unknown, result: unknown, retainedController: unknown, retainedResult: unknown): void {
  requireFresh(same(controller, retainedController) && same(result, retainedResult), 'stock controller or result changed');
}
export function verifyFreshCliOmp(entries: readonly unknown[], root: string): number {
  const selected = entries.map(object).filter(item => typeof item.operationId === 'string' && ompSettingsIdentity(item.operationId));
  if (!selected.length) return 0;
  requireFresh(selected.length === 1 && selected[0]!.status === 'verified', 'invalid OMP candidate');
  const base = realpathSync(root); requireFresh(base === root, 'invalid source root');
  const item = selected[0]!;
  validateCliOmpReferences(item.effectEvidence, item.ingressEvidence, item.operationId, operationEvidenceBinding(item.operationId, item.contract), base);
  const native = resolve(base, `provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`);
  const expectedController = JSON.parse(readFileSync(resolve(base, `provenance/qualification/cli-settings-omp-controller-${CLI_OMP_CONTROLLER_SHA256}.json`), 'utf8'));
  const expectedResult = JSON.parse(readFileSync(resolve(base, `provenance/qualification/cli-settings-omp-result-${CLI_OMP_RESULT_SHA256}.json`), 'utf8'));
  const parent = mkdtempSync(resolve(realpathSync(tmpdir()), 'omp-settings-image-replay-'));
  let complete = false;
  try {
    const output = resolve(parent, 'case');
    const raw = execFileSync('python3', [resolve(base, 'scripts/official-image-ingress.py'), '--profile', 'sqlite-read', '--group', 'cli-settings-omp', '--native-capsule', native, '--output-dir', output], { cwd: base, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const completion = object(JSON.parse(raw)); requireFresh(completion.profile === 'sqlite-read' && completion.completed === true, 'image owner incomplete');
    validateFreshCliOmpResult(JSON.parse(readFileSync(resolve(output, 'controller.json'), 'utf8')), JSON.parse(readFileSync(resolve(output, 'result.json'), 'utf8')), expectedController, expectedResult);
    complete = true;
    return 1;
  } catch {
    const error = new Error('OMP settings image replay failed; private workspace retained');
    Object.defineProperty(error, 'workspace', { value: parent, enumerable: false });
    throw error;
  } finally { if (complete) rmSync(parent, { recursive: true, force: true }); }
}
