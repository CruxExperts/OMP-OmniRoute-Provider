/** Stage the existing isolated native owner with the health HEAD fixture. */
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageV1Catalog } from '../../../scripts/v1-catalog-native-stage.ts';
const root=realpathSync(process.cwd()), state=resolve(root,'.agents/state/health-head');
mkdirSync(state,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(state,'native-'));
const staged=stageV1Catalog(root,parent);
copyFileSync(resolve(root,'test/fixtures/health-head/native-lifecycle.mjs'),resolve(staged.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
console.log(JSON.stringify(staged));
