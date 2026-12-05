/** Stage a research-only catalog group using the existing isolated native owner. */
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageV1Catalog } from './v1-catalog-native-stage.ts';
const root = realpathSync(process.cwd());
const state = resolve(root, '.agents/state/shared-catalog');
mkdirSync(state, { recursive: true, mode: 0o700 });
const parent = mkdtempSync(resolve(state, 'native-'));
const { stage, output } = stageV1Catalog(root, parent);
copyFileSync(resolve(root, 'test/fixtures/shared-catalog/native-lifecycle.mjs'), resolve(stage, 'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
process.stdout.write(JSON.stringify({ stage, output }) + '\n');
