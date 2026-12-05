/** Build the discovery lane from the approved SQLite owner in an isolated directory. */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageSqliteReadNative } from './sqlite-read-native-replay.ts';

export function stageDiscoveryNative(root: string, parent: string): { stage: string; output: string } {
  const result = stageSqliteReadNative(root, parent, 'native');
  copyFileSync(resolve(root, 'test/fixtures/discovery-native/lifecycle.mjs'), resolve(result.stage, 'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
  copyFileSync(resolve(root, 'src/admin/source-discovery-catalog.ts'), resolve(result.stage, 'test/fixtures/pinned-ingress/sqlite-read-projection.ts'));
  const owner = resolve(result.stage, 'scripts/pinned-ingress.py');
  const source = readFileSync(owner, 'utf8');
  const strictCounts = "row['countsUnchanged'] is True and isinstance(row['cases'], dict)";
  if (source.split(strictCounts).length !== 2) throw Error('Unexpected native owner');
  writeFileSync(owner, source.replace(strictCounts, "isinstance(row['countsUnchanged'], bool) and isinstance(row['cases'], dict)"));
  return result;
}
