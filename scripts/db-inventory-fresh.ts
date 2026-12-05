/** Re-run all inventory witnesses once on fresh isolated inputs. */
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {DB_INVENTORY_IDENTITIES} from '../src/admin/source-db-inventory-reads.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {DB_INVENTORY_NATIVE,DB_INVENTORY_FAULT,DB_INVENTORY_HTTP,DB_INVENTORY_CONTROLLER,validateDbInventoryReferences} from './db-inventory-evidence.ts';
import {stageDbInventory} from './db-inventory-native-stage.ts';
function object(x:unknown):Record<string,any>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Invalid inventory qualification');return x as Record<string,any>;}
function same(a:unknown,b:unknown){return canonicalizeJson(a)===canonicalizeJson(b);}
export function verifyFreshDbInventory(entries:readonly unknown[],root:string):number {
 const selected=entries.map(object).filter(x=>typeof x.operationId==='string'&&Object.hasOwn(DB_INVENTORY_IDENTITIES,x.operationId));if(!selected.length)return 0;
 if(selected.length!==6||new Set(selected.map(x=>x.operationId)).size!==6||selected.some(x=>x.status!=='verified'))throw Error('Incomplete inventory qualification');
 const base=realpathSync(root);if(base!==root)throw Error('Invalid inventory source root');for(const entry of selected)validateDbInventoryReferences(entry.effectEvidence,entry.ingressEvidence,entry.operationId,operationEvidenceBinding(entry.operationId,entry.contract),entry.test.observedOutcome,base);
 const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP','PINNED_INGRESS_PODMAN'].map(name=>{const value=process.env[name];if(!value||!isAbsolute(value))throw Error(`Missing absolute ${name}`);return value;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'db-inventory-fresh-'));let imageStage:string|undefined;
 try{
  const rows=([['native',DB_INVENTORY_NATIVE,'db-inventory-native','sqlite-read-native.json'],['failure',DB_INVENTORY_FAULT,'db-inventory-fault','sqlite-read-native-failure.json']] as const).map(([lane,digest,prefix,file])=>({lane,digest,prefix,file,...stageDbInventory(base,parent,lane),capture:resolve(parent,`${lane}-stdout.json`)}));
  const commands=rows.map(({stage,output,capture})=>({argv:['python3',resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!,'--source-archive',env[1]!,'--dependency-dir',env[2]!,'--bwrap',env[3]!,'--output-dir',output],cwd:stage,stdout:capture,timeout:900}));
  const child=spawnSync('python3',[resolve(base,'scripts/ingress-cohort-lanes.py')],{cwd:base,input:JSON.stringify(commands),encoding:'utf8',maxBuffer:1024*1024});if(child.status!==0)throw Error('Native producer pair failed');
  for(const {lane,digest,prefix,file,output,capture} of rows){
   const r=object(JSON.parse(readFileSync(capture,'utf8')));const run=r.output;if(r.exitCode!==0||r.researchOnly!==true||r.scenario!=='actual-core-cold-warm'||typeof run!=='string'||!/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))||realpathSync(run)!==run)throw Error('Invalid inventory native producer');
   const fresh=JSON.parse(readFileSync(resolve(run,'export',file),'utf8')),retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/${prefix}-${digest}.json`),'utf8'));if(!same(fresh,retained))throw Error(`Inventory ${lane} observation changed`);
  }
  const nativePath=resolve(base,`provenance/qualification/db-inventory-native-${DB_INVENTORY_NATIVE}.json`),stageText=execFileSync('python3',[resolve(base,'scripts/db-inventory-http-stage.py'),nativePath],{cwd:base,encoding:'utf8',timeout:120000,maxBuffer:1024*1024}).trim();imageStage=realpathSync(stageText);const local=relative(resolve(base,'.agents/state/db-inventory-native'),imageStage);if(!local||local==='..'||local.startsWith(`..${sep}`)||isAbsolute(local))throw Error('Invalid inventory image stage');
  const output=resolve(parent,'image'),r=object(JSON.parse(execFileSync('python3',[resolve(imageStage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','db-inventory','--native-capsule',nativePath,'--output-dir',output],{cwd:imageStage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));if(r.completed!==true||r.profile!=='sqlite-read')throw Error('Invalid inventory image producer');
  for(const [name,prefix,digest] of [['result','db-inventory-http',DB_INVENTORY_HTTP],['controller','db-inventory-controller',DB_INVENTORY_CONTROLLER]] as const){const fresh=JSON.parse(readFileSync(resolve(output,`${name}.json`),'utf8')),retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/${prefix}-${digest}.json`),'utf8'));if(!same(fresh,retained))throw Error(`Inventory image ${name} changed`);}
  rmSync(imageStage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Inventory fresh evidence failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(imageStage)Object.defineProperty(error,'imageStage',{value:imageStage,enumerable:false});throw error;}
}
