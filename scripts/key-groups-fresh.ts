/** Re-run all key-group witnesses once on fresh isolated inputs. */
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {KEY_GROUP_READ_IDENTITIES} from '../src/admin/source-key-groups-reads.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {KEY_GROUP_NATIVE,KEY_GROUP_FAULT,KEY_GROUP_HTTP,KEY_GROUP_CONTROLLER,validateKeyGroupsReferences} from './key-groups-evidence.ts';
import {stageKeyGroups} from './key-groups-native-stage.ts';
function object(x:unknown):Record<string,any>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid key-group qualification');return x as Record<string,any>;}
function same(a:unknown,b:unknown){return canonicalizeJson(a)===canonicalizeJson(b);}
export function verifyFreshKeyGroups(entries:readonly unknown[],root:string):number {
 const selected=entries.map(object).filter(x=>typeof x.operationId==='string'&&Object.hasOwn(KEY_GROUP_READ_IDENTITIES,x.operationId));if(!selected.length)return 0;
 if(selected.length!==4||new Set(selected.map(x=>x.operationId)).size!==4||selected.some(x=>x.status!=='verified'))throw Error('Incomplete key-group qualification');
 const base=realpathSync(root);if(base!==root)throw Error('Invalid key-group source root');for(const entry of selected)validateKeyGroupsReferences(entry.effectEvidence,entry.ingressEvidence,entry.operationId,operationEvidenceBinding(entry.operationId,entry.contract),entry.test.observedOutcome,base);
 const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN'].map(name=>{const value=process.env[name];if(!value||!isAbsolute(value))throw Error(`Missing absolute ${name}`);return value;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'key-groups-fresh-'));let imageStage:string|undefined;
 try{
  const rows=([['native',KEY_GROUP_NATIVE,'key-groups-native','sqlite-read-native.json'],['failure',KEY_GROUP_FAULT,'key-groups-fault','sqlite-read-native-failure.json']] as const).map(([lane,digest,prefix,file])=>({lane,digest,prefix,file,...stageKeyGroups(base,parent,lane),capture:resolve(parent,`${lane}-stdout.json`)}));
  const commands=rows.map(({stage,output,capture})=>({argv:['python3',resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!,'--source-archive',env[1]!,'--dependency-dir',env[2]!,'--bwrap',env[3]!,'--output-dir',output],cwd:stage,stdout:capture,timeout:900}));
  const child=spawnSync('python3',[resolve(base,'scripts/ingress-cohort-lanes.py')],{cwd:base,input:JSON.stringify(commands),encoding:'utf8',maxBuffer:1024*1024});if(child.status!==0)throw Error('Native producer pair failed');
  for(const {lane,digest,prefix,file,output,capture} of rows){
   const r=object(JSON.parse(readFileSync(capture,'utf8')));const run=r.output;if(r.exitCode!==0||r.researchOnly!==true||r.scenario!=='actual-core-cold-warm'||typeof run!=='string'||!/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))||realpathSync(run)!==run)throw Error('Invalid key-group native producer');
   const fresh=JSON.parse(readFileSync(resolve(run,'export',file),'utf8')),retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/${prefix}-${digest}.json`),'utf8'));if(!same(fresh,retained))throw Error(`Key-group ${lane} observation changed`);
  }
  const nativePath=resolve(base,`provenance/qualification/key-groups-native-${KEY_GROUP_NATIVE}.json`),stageText=execFileSync('python3',[resolve(base,'scripts/key-groups-http-stage.py'),nativePath],{cwd:base,encoding:'utf8',timeout:120000,maxBuffer:1024*1024}).trim();imageStage=realpathSync(stageText);const local=relative(resolve(base,'.agents/state/key-groups-native'),imageStage);if(!local||local==='..'||local.startsWith(`..${sep}`)||isAbsolute(local))throw Error('Invalid key-group image stage');
  const output=resolve(parent,'image'),r=object(JSON.parse(execFileSync('python3',[resolve(imageStage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','key-groups','--native-capsule',nativePath,'--output-dir',output],{cwd:imageStage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));if(r.completed!==true||r.profile!=='sqlite-read')throw Error('Invalid key-group image producer');
  for(const [name,prefix,digest] of [['result','key-groups-http',KEY_GROUP_HTTP],['controller','key-groups-controller',KEY_GROUP_CONTROLLER]] as const){const fresh=JSON.parse(readFileSync(resolve(output,`${name}.json`),'utf8')),retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/${prefix}-${digest}.json`),'utf8'));if(!same(fresh,retained))throw Error(`Key-group image ${name} changed`);}
  rmSync(imageStage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Key-group fresh evidence failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(imageStage)Object.defineProperty(error,'imageStage',{value:imageStage,enumerable:false});throw error;}
}
