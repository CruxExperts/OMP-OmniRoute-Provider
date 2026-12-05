/** Stage the existing isolated native owner with reviewed discovery inputs. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { stageDiscoveryNative } from './discovery-native-stage.ts';
import { DISCOVERY_CATALOG_IDENTITIES } from '../src/admin/source-discovery-catalog.ts';

export function replayDiscoveryNative(root: string): unknown {
  if (realpathSync(root) !== root) throw Error('Invalid source root');
  const parentRoot = resolve(root, '.agents/state/discovery-catalog');
  mkdirSync(parentRoot, { recursive: true, mode: 0o700 });
  const parent = mkdtempSync(resolve(parentRoot, 'native-replay-'));
  let complete = false;
  try {
    const { stage, output } = stageDiscoveryNative(root, parent);
    const names = ['PINNED_INGRESS_NODE', 'PINNED_INGRESS_ARCHIVE', 'PINNED_INGRESS_DEPENDENCIES', 'PINNED_INGRESS_BWRAP'] as const;
    const values = names.map(name => { const value = process.env[name]; if (!value || realpathSync(value) !== value) throw Error(`Invalid ${name}`); return value; });
    const result = execFileSync('python3', [resolve(stage, 'scripts/pinned-ingress.py'), '--real-core', '--node', values[0]!, '--source-archive', values[1]!, '--dependency-dir', values[2]!, '--bwrap', values[3]!, '--output-dir', output], { cwd: stage, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 900_000, maxBuffer: 1024 * 1024 });
    const summary = JSON.parse(result) as { output: string; exitCode: number; researchOnly: boolean };
    if (summary.exitCode !== 0 || summary.researchOnly !== true || !/^ingress-run-[a-f0-9]{12}$/.test(relative(output, summary.output))) throw Error('Invalid native owner result');
    const receipt = JSON.parse(readFileSync(resolve(summary.output, 'export/sqlite-read-native.json'), 'utf8'));
    validateDiscoveryNative(receipt, stage);
    complete = true;
    return receipt;
  } catch {
    const error = new Error('Discovery native replay failed; private workspace retained');
    Object.defineProperty(error, 'workspace', { value: parent, enumerable: false });
    throw error;
  } finally { if (complete) rmSync(parent, { recursive: true, force: true }); }
}

export function validateDiscoveryNative(receipt: any, stage: string): void {
  const declared = JSON.parse(readFileSync(resolve(stage, 'test/pinned-ingress.test.ts.inputs.json'), 'utf8'));
  const paths = ['test/pinned-ingress.test.ts', 'test/pinned-ingress.test.ts.inputs.json', ...declared.files] as string[];
  if (JSON.stringify(Object.keys(receipt.inputSha256).sort()) !== JSON.stringify([...paths].sort())) throw Error('Native input closure mismatch');
  for (const path of paths) {
    const digest = createHash('sha256').update(readFileSync(resolve(stage, path))).digest('hex');
    if (receipt.inputSha256[path] !== digest) throw Error('Native input digest mismatch');
  }
  for (const [id, identity] of Object.entries(DISCOVERY_CATALOG_IDENTITIES)) {
    if (receipt.sourceIdentity.sourceFilesSha256[`src/app${id.slice(4)}/route.ts`] !== identity[0]) throw Error('Native source digest mismatch');
  }
  if (receipt.status !== 'research-observed' || receipt.qualification !== false || receipt.observations?.length !== 2) throw Error('Invalid native receipt');
  for (const [index, phase] of receipt.observations.entries()) {
    if (phase.phase !== (index ? 'warm' : 'cold') || phase.driver !== 'node:sqlite') throw Error('Invalid native phase');
    for (const name of ['alias', 'catalog', 'pricing', 'provider']) {
      const observed = phase.cases?.[name];
      if (observed?.status !== 200 || !Number.isSafeInteger(observed.changes) || !Array.isArray(observed.changedTables) || !observed.projection || (['alias', 'provider'].includes(name) && observed.denied !== 401)) throw Error(`Native ${name} observation is incomplete`);
    }
  }
}

if (import.meta.main) console.log(JSON.stringify(replayDiscoveryNative(realpathSync(process.cwd()))));
