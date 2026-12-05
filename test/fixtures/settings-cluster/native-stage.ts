import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageV1Catalog} from '../../../scripts/v1-catalog-native-stage.ts';
const root=realpathSync(process.cwd()),state=resolve(root,'.agents/state/settings-cluster');mkdirSync(state,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(state,'native-')),result=stageV1Catalog(root,parent),cases=JSON.parse(readFileSync(resolve(root,'test/fixtures/settings-cluster/cases.json'),'utf8')),script=readFileSync(resolve(root,'test/fixtures/settings-cluster/native-lifecycle.mjs'),'utf8');
writeFileSync(resolve(result.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'),`const CASES=${JSON.stringify(cases)};\n${script}`);console.log(JSON.stringify(result));
