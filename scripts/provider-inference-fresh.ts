import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {isAbsolute,resolve} from 'node:path';
import {PROVIDER_INFERENCE_OPERATION_IDS,PROVIDER_INFERENCE_NATIVE_SHA256,validateProviderHostReceipts} from '../src/provider-inference-receipts.ts';
import {operationEvidenceBinding,testCaseSourceHash} from './generate-contracts.ts';
import {validateProviderInferenceEvidence} from './provider-inference-evidence.ts';

type Obj=Record<string,unknown>;
function object(value:unknown):Obj{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid provider inference fresh input');return value as Obj;}
function need(value:unknown):asserts value{if(!value)throw Error('invalid provider inference fresh input');}
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');

/** Run both approved OMP hosts against one explicit archive; non-provider subsets do no work. */
export function verifyFreshProviderInference(entries:readonly unknown[],root:string):number {
 const selected=entries.map(object).filter(entry=>typeof entry.operationId==='string'&&PROVIDER_INFERENCE_OPERATION_IDS.includes(entry.operationId as typeof PROVIDER_INFERENCE_OPERATION_IDS[number]));
 if(!selected.length)return 0;
 need(new Set(selected.map(row=>row.operationId)).size===selected.length&&selected.every(row=>row.status==='verified')&&isAbsolute(root)&&realpathSync(root)===root&&root===realpathSync(resolve(import.meta.dir,'..')));
 for(const row of selected){const operationId=String(row.operationId),test=object(row.test),ref=object(row.executionEvidence);need(typeof test.id==='string');const current=testCaseSourceHash(test.id),binding=operationEvidenceBinding(operationId,row.contract);validateProviderInferenceEvidence(ref as never,operationId,binding,root,test as never,current);}
 const archive=process.env.PROVIDER_INFERENCE_ARCHIVE,host43=process.env.PROVIDER_OMP_1943,host44=process.env.PROVIDER_OMP_1944,output=process.env.PROVIDER_INFERENCE_OUTPUT_DIR,wrapper=process.env.PINNED_INGRESS_PODMAN;
 for(const value of [archive,host43,host44,wrapper])need(value&&isAbsolute(value)&&realpathSync(value)===value);
 need(output&&isAbsolute(output)&&!existsSync(output)&&realpathSync(resolve(output,'..'))===resolve(output,'..'));
 const archiveSha256=hash(readFileSync(archive!)),native=resolve(root,`provenance/qualification/provider-inference-native-${PROVIDER_INFERENCE_NATIVE_SHA256}.json`);need(hash(readFileSync(native))===PROVIDER_INFERENCE_NATIVE_SHA256);mkdirSync(output,{mode:0o700});
 const hosts=[];
 for(const [version,binary] of [['19.4.3',host43!],['19.4.4',host44!]] as const){
  const dir=resolve(output,`host-${version}`),args=[resolve(root,'scripts/provider-inference-host.py'),'--native',native,'--binary',binary,'--archive',archive!,'--archive-sha256',archiveSha256,'--output-dir',dir];
  const result=object(JSON.parse(execFileSync('python3',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024})));
  const controllerBytes=readFileSync(resolve(dir,'controller.json')),resultBytes=readFileSync(resolve(dir,'result.json')),controller=JSON.parse(controllerBytes.toString()),observation=JSON.parse(resultBytes.toString());
  validateProviderHostReceipts(controller,observation,archiveSha256,version);
  need(result.status==='research-observed'&&result.qualification===false&&result.version===version&&result.operations===8&&result.archiveSha256===archiveSha256&&result.controllerSha256===hash(controllerBytes)&&result.resultSha256===hash(resultBytes));
  hosts.push({version,binarySha256:result.binarySha256,controllerSha256:result.controllerSha256,resultSha256:result.resultSha256});
 }
 const summary={schemaVersion:1,kind:'provider-inference-host-matrix',status:'research-observed',archiveSha256,operationIds:[...PROVIDER_INFERENCE_OPERATION_IDS],hosts};
 writeFileSync(resolve(output,'summary.json'),JSON.stringify(summary)+'\n',{mode:0o600,flag:'wx'});
 return selected.length;
}
