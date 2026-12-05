/** Fresh, offline paired replay for the complete held mutation group. */
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {OMP_MUTATION_IDS,ompMutationIdentity} from '../src/admin/source-omp-mutations.ts';
import {resolveQualificationSource} from './route-source-store.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {OMP_MUTATIONS_NATIVE,OMP_MUTATIONS_HTTP,OMP_MUTATIONS_CONTROLLER,validateOmpMutationReferences,validateOmpMutationResearch} from './omp-mutations-evidence.ts';
import {stageOmpMutations} from './omp-mutations-stage.ts';
const need=(v:unknown)=>{if(!v)throw Error('Invalid fresh CLI mutation evidence');};
export function verifyFreshOmpMutations(entries:readonly any[],root:string):number{
 const rows=entries.filter(x=>x&&ompMutationIdentity(x.operationId));if(!rows.length)return 0;
 need(isAbsolute(root)&&realpathSync(root)===root&&rows.length===OMP_MUTATION_IDS.length&&new Set(rows.map(x=>x.operationId)).size===OMP_MUTATION_IDS.length&&rows.every(x=>x.status==='verified'));validateOmpMutationResearch(root);
 for(const row of rows)validateOmpMutationReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),root);
 const source=process.env.CLI_SETTINGS_SOURCE_ROOT??resolveQualificationSource(root).root,dependencies=process.env.PINNED_INGRESS_DEPENDENCIES,wrapper=process.env.PINNED_INGRESS_PODMAN;need(dependencies&&isAbsolute(dependencies)&&realpathSync(dependencies)===dependencies&&wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper&&isAbsolute(source)&&realpathSync(source)===source);
 const native=resolve(root,`provenance/qualification/omp-mutations-native-${OMP_MUTATIONS_NATIVE}.json`),http=resolve(root,`provenance/qualification/omp-mutations-http-${OMP_MUTATIONS_HTTP}.json`),priorController=JSON.parse(readFileSync(resolve(root,`provenance/qualification/omp-mutations-controller-${OMP_MUTATIONS_CONTROLLER}.json`),'utf8')),parent=mkdtempSync(resolve(realpathSync(tmpdir()),'cli-mutations-fresh-'));let stage:string|undefined;
 try{
  execFileSync(process.execPath,['test','test/fixtures/omp-mutations/source.test.ts'],{cwd:root,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:parent,TMPDIR:parent,LANG:'C.UTF-8',CLI_SETTINGS_SOURCE_ROOT:source,PINNED_INGRESS_DEPENDENCIES:dependencies!},stdio:'ignore',timeout:120000});need(canonicalizeJson(JSON.parse(readFileSync(resolve(root,'.agents/state/omp-mutations/native.json'),'utf8')))===canonicalizeJson(JSON.parse(readFileSync(native,'utf8'))));
  stage=stageOmpMutations(root,native);const output=resolve(parent,'image'),result=JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','omp-mutations','--native-capsule',native,'--output-dir',output],{cwd:root,env:{...process.env,PINNED_INGRESS_PODMAN:wrapper!},encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024}));need(result.completed===true&&result.profile==='sqlite-read');
  const fresh=JSON.parse(readFileSync(resolve(output,'result.json'),'utf8')),controller=JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8'));need(canonicalizeJson(fresh)===canonicalizeJson(JSON.parse(readFileSync(http,'utf8')))&&canonicalizeJson(controller)===canonicalizeJson(priorController));rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return rows.length;
 }catch{const error=Error('Fresh CLI mutation replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(stage)Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
