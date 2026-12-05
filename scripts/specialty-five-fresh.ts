/** Replay the complete admitted specialty group in isolated native and stock-image lanes. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {SPECIALTY_FIVE_IDS} from '../src/admin/source-specialty-five.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {stageSpecialtyFive} from './specialty-five-native-stage.ts';
import {validateSpecialtyFiveNative,validateSpecialtyFiveReferences,validateSpecialtyFiveResearch,validateSpecialtyFiveStock} from './specialty-five-evidence.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex');
const need=(v:unknown)=>{if(!v)throw Error('Invalid fresh specialty-five observation');};
const object=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>;};
export function validateFreshSpecialtyStock(controllerValue:unknown,resultBytes:Uint8Array,nativeSha:string,driverSha:string,groupSha:string):void{
 const controller=object(controllerValue),result=JSON.parse(Buffer.from(resultBytes).toString());need(controller.resultSha256===hash(resultBytes));validateSpecialtyFiveStock(controller,result,nativeSha,driverSha,groupSha);
}
export function verifyFreshSpecialtyFive(entries:readonly unknown[],root:string):number{
 const selected=entries.map(object).filter(x=>SPECIALTY_FIVE_IDS.includes(x.operationId));if(!selected.length)return 0;
 need(selected.length===SPECIALTY_FIVE_IDS.length&&new Set(selected.map(x=>x.operationId)).size===SPECIALTY_FIVE_IDS.length&&selected.every(x=>x.status==='verified'));
 need(isAbsolute(root)&&realpathSync(root)===root);validateSpecialtyFiveResearch(root);for(const row of selected)validateSpecialtyFiveReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),row.test.observedOutcome,root);
 const names=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN'] as const,env=names.map(name=>{const v=process.env[name];need(v&&isAbsolute(v)&&realpathSync(v)===v);return v;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'specialty-five-fresh-'));let imageStage:string|undefined;
 try{
  const {stage,output}=stageSpecialtyFive(root,parent),completion=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!,'--source-archive',env[1]!,'--dependency-dir',env[2]!,'--bwrap',env[3]!,'--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));
  need(completion.exitCode===0&&completion.researchOnly===true&&typeof completion.output==='string'&&/^ingress-run-[a-f0-9]{12}$/.test(relative(output,completion.output))&&realpathSync(completion.output)===completion.output);
  const nativePath=resolve(completion.output,'export/sqlite-read-native.json'),nativeBytes=readFileSync(nativePath),native=JSON.parse(nativeBytes.toString());validateSpecialtyFiveNative(native,root);
  const text=execFileSync('python3',[resolve(root,'scripts/specialty-five-http-stage.py'),nativePath],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:120000,maxBuffer:1024*1024}).trim(),state=realpathSync(resolve(root,'.agents/state/specialty-five')),rel=relative(state,text);need(isAbsolute(text)&&realpathSync(text)===text&&/^http-stage-[A-Za-z0-9_]+$/.test(rel)&&!rel.startsWith(`..${sep}`));imageStage=text;
  const descriptor=object(JSON.parse(readFileSync(resolve(imageStage,'test/fixtures/official-image/sqlite-read-groups/specialty-five.json'),'utf8'))),driverSha=hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-specialty-five/http-driver.mjs'))),nativeSha=hash(nativeBytes);
  need(descriptor.driverSha256===driverSha&&descriptor.nativeSha256===nativeSha&&descriptor.sourceArchiveSha256==='263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0'&&descriptor.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4'&&canonicalizeJson(descriptor.seedCounts)===canonicalizeJson({synthetic_models:4})&&canonicalizeJson(descriptor.caseKeys)===canonicalizeJson(['embedding','multimodal','image','music','video']));
  const outputDir=resolve(parent,'image'),imageCompletion=object(JSON.parse(execFileSync('python3',[resolve(imageStage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','specialty-five','--native-capsule',nativePath,'--output-dir',outputDir],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));need(imageCompletion.profile==='sqlite-read'&&imageCompletion.completed===true);
  const controller=object(JSON.parse(readFileSync(resolve(outputDir,'controller.json'),'utf8'))),resultBytes=readFileSync(resolve(outputDir,'result.json'));validateFreshSpecialtyStock(controller,resultBytes,nativeSha,driverSha,hash(canonicalizeJson(descriptor)));
  rmSync(imageStage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh specialty-five replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(imageStage)Object.defineProperty(error,'stage',{value:imageStage,enumerable:false});throw error;}
}
