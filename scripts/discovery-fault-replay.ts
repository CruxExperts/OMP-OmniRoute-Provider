/** Replay real source handlers using the reviewed isolated SQLite failure seam. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { stageDiscoveryFault } from './discovery-fault-stage.ts';

export function replayDiscoveryFault(root: string): unknown {
  if (realpathSync(root) !== root) throw Error('Invalid source root');
  const state = resolve(root, '.agents/state/discovery-catalog');
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const parent = mkdtempSync(resolve(state, 'fault-replay-'));
  let complete = false;
  try {
    const { stage, output } = stageDiscoveryFault(root, parent);
    const names = ['PINNED_INGRESS_NODE', 'PINNED_INGRESS_ARCHIVE', 'PINNED_INGRESS_DEPENDENCIES', 'PINNED_INGRESS_BWRAP'] as const;
    const values = names.map(name => { const value = process.env[name]; if (!value || realpathSync(value) !== value) throw Error(`Invalid ${name}`); return value; });
    const raw = execFileSync('python3', [resolve(stage, 'scripts/pinned-ingress.py'), '--real-core', '--node', values[0]!, '--source-archive', values[1]!, '--dependency-dir', values[2]!, '--bwrap', values[3]!, '--output-dir', output], { cwd: stage, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const result = JSON.parse(raw) as { output: string; exitCode: number; researchOnly: boolean };
    if (result.exitCode !== 0 || result.researchOnly !== true || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, result.output))) throw Error('Invalid fault owner result');
    const receipt = JSON.parse(readFileSync(resolve(result.output, 'export/sqlite-read-native-failure.json'), 'utf8'));
    validateDiscoveryFault(receipt, stage);
    complete = true;
    return receipt;
  } catch {
    const error = new Error('Discovery native fault replay failed; private workspace retained');
    Object.defineProperty(error, 'workspace', { value: parent, enumerable: false });
    throw error;
  } finally { if (complete) rmSync(parent, { recursive: true, force: true }); }
}

export function validateDiscoveryFault(receipt: any, stage: string): void {
  const declaration = JSON.parse(readFileSync(resolve(stage, 'test/pinned-ingress.test.ts.inputs.json'), 'utf8'));
  const paths: string[] = ['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declaration.files];
  if (receipt?.status !== 'research-observed' || receipt.qualification !== false || receipt.driver !== 'node:sqlite'
      || JSON.stringify(Object.keys(receipt.inputSha256).sort()) !== JSON.stringify([...paths].sort())) throw Error('Fault input closure mismatch');
  for (const path of paths) if (receipt.inputSha256[path] !== createHash('sha256').update(readFileSync(resolve(stage, path))).digest('hex')) throw Error('Fault input mismatch');
  if (receipt.sourceIdentity?.coreOriginalSha256 !== 'f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e' || receipt.sourceIdentity?.coreExecutedSha256 !== 'ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5') throw Error('Fault seam identity mismatch');
  if (JSON.stringify(Object.keys(receipt.cases).sort()) !== '["pricing","provider"]') throw Error('Fault cases mismatch');
  for (const name of ['pricing', 'provider']) {
    const row = receipt.cases[name];
    if (row.status !== 500 || row.threw !== false || row.faultCalls < 1 || row.leaked !== false || row.faultProjectionMatchesBaseline !== null || row.recoveredStatus !== 200 || row.recoveredProjectionMatchesBaseline !== true || row.faultChangedTables.length || row.recoveryChangedTables.length) throw Error(`Incomplete fault observation: ${name}`);
  }
}

if (import.meta.main) console.log(JSON.stringify(replayDiscoveryFault(realpathSync(process.cwd()))));
