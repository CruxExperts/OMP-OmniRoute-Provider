/** Stage the existing offline image owner with a dedicated synthetic mutation driver. */
import {createHash} from 'node:crypto';
import {cpSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const sha=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
export function stageCliExtras(root:string,native:string){
 const owner=readFileSync(resolve(root,'scripts/official-image-ingress.py'));if(sha(owner)!=='ef60b41d82cdd36b16330351efeddb595b9c6fb1a2edf0f4ed14a9e564c4d118')throw Error('image owner changed');
 const state=resolve(root,'.agents/state/cli-settings-mutations');mkdirSync(state,{recursive:true,mode:0o700});const stage=mkdtempSync(resolve(state,'image-stage-'));mkdirSync(resolve(stage,'scripts'));mkdirSync(resolve(stage,'provenance'));const group='cli-settings-extra',fixture=resolve(stage,'test/fixtures/official-image');mkdirSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${group}`),{recursive:true});cpSync(resolve(root,'test/fixtures/official-image'),fixture,{recursive:true});cpSync(resolve(root,'provenance/route-sources.json'),resolve(stage,'provenance/route-sources.json'));writeFileSync(resolve(stage,'scripts/official-image-ingress.py'),owner);
 const driver=readFileSync(resolve(root,`test/fixtures/ingress-cohorts/sqlite-read-${group}/http-driver.mjs`));writeFileSync(resolve(stage,`test/fixtures/ingress-cohorts/sqlite-read-${group}/http-driver.mjs`),driver);const corpus=JSON.parse(readFileSync(resolve(root,'provenance/route-sources.json'),'utf8')).root;const binding={driverSha256:sha(driver),nativeSha256:sha(readFileSync(native)),sourceArchiveSha256:corpus.sourceArchiveSha256,effectiveTreeSha256:corpus.effectiveTreeSha256,seedCounts:{synthetic_home:0},caseKeys:['codex','droid','qwen']};const desc=JSON.stringify(binding,null,2)+'\n';writeFileSync(resolve(fixture,`sqlite-read-groups/${group}.json`),desc);writeFileSync(resolve(fixture,'sqlite-read-profiles.json'),JSON.stringify({schemaVersion:1,groups:{[group]:sha(desc)}},null,2)+'\n');return stage;
}
if(import.meta.main)console.log(stageCliExtras(process.cwd(),resolve(process.argv[2]!)));
