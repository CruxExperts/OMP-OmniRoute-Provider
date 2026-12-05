/** Fresh, offline paired replay for the complete held mutation group. */
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CLI_EXTRA_IDS,cliExtraIdentity} from '../src/admin/source-cli-settings-extra.ts';
import {resolveQualificationSource} from './route-source-store.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {CLI_EXTRA_NATIVE,CLI_EXTRA_HTTP,CLI_EXTRA_CONTROLLER,validateCliExtraReferences,validateCliExtraResearch} from './cli-settings-extra-evidence.ts';
import {stageCliExtras} from './cli-settings-extra-stage.ts';
const need=(v:unknown)=>{if(!v)throw Error('Invalid fresh CLI mutation evidence');};
export function verifyFreshCliExtras(entries:readonly any[],root:string):number{
 const rows=entries.filter(x=>x&&cliExtraIdentity(x.operationId));if(!rows.length)return 0;
 need(isAbsolute(root)&&realpathSync(root)===root&&rows.length===CLI_EXTRA_IDS.length&&new Set(rows.map(x=>x.operationId)).size===CLI_EXTRA_IDS.length&&rows.every(x=>x.status==='verified'));validateCliExtraResearch(root);
 for(const row of rows)validateCliExtraReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),root);
 const source=process.env.CLI_SETTINGS_SOURCE_ROOT??resolveQualificationSource(root).root,dependencies=process.env.PINNED_INGRESS_DEPENDENCIES,wrapper=process.env.PINNED_INGRESS_PODMAN;need(dependencies&&isAbsolute(dependencies)&&realpathSync(dependencies)===dependencies&&wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper&&isAbsolute(source)&&realpathSync(source)===source);
 const native=resolve(root,`provenance/qualification/cli-settings-extra-native-${CLI_EXTRA_NATIVE}.json`),http=resolve(root,`provenance/qualification/cli-settings-extra-http-${CLI_EXTRA_HTTP}.json`),priorController=JSON.parse(readFileSync(resolve(root,`provenance/qualification/cli-settings-extra-controller-${CLI_EXTRA_CONTROLLER}.json`),'utf8')),parent=mkdtempSync(resolve(realpathSync(tmpdir()),'cli-mutations-fresh-'));let stage:string|undefined;
 try{
  execFileSync(process.execPath,['test','test/fixtures/cli-settings-extra/source.test.ts'],{cwd:root,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:parent,TMPDIR:parent,LANG:'C.UTF-8',CLI_SETTINGS_SOURCE_ROOT:source,PINNED_INGRESS_DEPENDENCIES:dependencies!},stdio:'ignore',timeout:120000});need(canonicalizeJson(JSON.parse(readFileSync(resolve(root,'.agents/state/cli-settings-extra/native.json'),'utf8')))===canonicalizeJson(JSON.parse(readFileSync(native,'utf8'))));
  stage=stageCliExtras(root,native);const output=resolve(parent,'image'),result=JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','cli-settings-extra','--native-capsule',native,'--output-dir',output],{cwd:root,env:{...process.env,PINNED_INGRESS_PODMAN:wrapper!},encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024}));need(result.completed===true&&result.profile==='sqlite-read');
  const fresh=JSON.parse(readFileSync(resolve(output,'result.json'),'utf8')),controller=JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8'));need(canonicalizeJson(fresh)===canonicalizeJson(JSON.parse(readFileSync(http,'utf8')))&&canonicalizeJson(controller)===canonicalizeJson(priorController));rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return rows.length;
 }catch{const error=Error('Fresh CLI mutation replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(stage)Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
