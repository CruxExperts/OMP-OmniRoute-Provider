/** Build the discovery fault lane from the reviewed isolated SQLite owner. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageSqliteReadNative } from './sqlite-read-native-replay.ts';

export function stageDiscoveryFault(root: string, parent: string): { stage: string; output: string } {
  const result = stageSqliteReadNative(root, parent, 'failure');
  copyFileSync(resolve(root, 'test/fixtures/discovery-native/failure.mjs'), resolve(result.stage, 'test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs'));
  copyFileSync(resolve(root, 'src/admin/source-discovery-catalog.ts'), resolve(result.stage, 'test/fixtures/pinned-ingress/discovery-projection.ts'));
  const declaration = resolve(result.stage, 'test/pinned-ingress.test.ts.inputs.json');
  const inputs = JSON.parse(readFileSync(declaration, 'utf8'));
  inputs.files.push('test/fixtures/pinned-ingress/discovery-projection.ts');
  writeFileSync(declaration, `${JSON.stringify(inputs, null, 2)}\n`);
  const owner = resolve(result.stage, 'scripts/pinned-ingress.py');
  const source = readFileSync(owner, 'utf8');
  const cases = "{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}";
  if (source.split(cases).length !== 2) throw Error('Unexpected failure owner');
  writeFileSync(owner, source.replace(cases, "{'pricing', 'provider'}"));
  return result;
}
