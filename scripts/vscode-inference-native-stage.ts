/** Stage the pinned native owner with the isolated VS Code inference fixture. */
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageV1Catalog } from './v1-catalog-native-stage.ts';

const root=realpathSync(process.cwd());
const state=resolve(root,'.agents/state/vscode-inference-native');
mkdirSync(state,{recursive:true,mode:0o700});
const parent=mkdtempSync(resolve(state,'native-'));
const result=stageV1Catalog(root,parent);
copyFileSync(resolve(root,'test/fixtures/vscode-inference-native/lifecycle.mjs'),resolve(result.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
process.stdout.write(JSON.stringify(result)+'\n');
