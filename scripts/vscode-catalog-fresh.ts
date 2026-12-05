/** Fresh stock check for only the four fixed-path catalog candidates. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve} from 'node:path';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {VSCODE_IDS,VSCODE_NATIVE,VSCODE_HTTP,validateVscodeReferences,validateVscodeResearch} from './vscode-catalog-evidence.ts';
const hash=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
function need(value:unknown):asserts value{if(!value)throw Error('Invalid fresh VS Code catalog observation');}
const object=(value:unknown):Record<string,any>=>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,any>;};
const names=['normal_models','normal_alias','raw_models','raw_alias'];
export function validateFreshVscodeObservation(controllerValue:unknown,resultBytes:Uint8Array,referenceValue:unknown,driverSha:string):void{
 const c=object(controllerValue),r=object(JSON.parse(Buffer.from(resultBytes).toString())),reference=object(referenceValue);
 need(c.schemaVersion===1&&c.backend==='rootless-podman'&&c.profile==='sqlite-read'&&c.group==='vscode-catalog'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32'&&c.config==='sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680'&&c.platform==='linux/amd64'&&c.producerSha256==='cb036e4e1fb2afab7483b9c783bac014399487c4f2c0fc6400d8e1cb6b5dd7a8'&&c.groupSha256==='fcde87bb74a47b87838f131563498c0d34e3bde42a1618d08a4a7a768fde058c'&&c.driverSha256===driverSha&&c.nativeCapsuleSha256===VSCODE_NATIVE&&c.resultSha256===hash(resultBytes)&&c.readonlyBind===true&&c.readonlyRoot===true&&c.uid===1000&&c.network==='none'&&c.memoryBytes===4294967296&&c.cpuQuota===200000&&c.isolatedNamespaceChecksPassed===true&&c.freshData===true&&c.removed===true&&c.completed===true);
 need(r.classification==='research-only-not-qualification'&&r.stage==='complete'&&r.image===c.manifest&&JSON.stringify(r.seedChecks)===JSON.stringify({provider_connections:0,combos:1,api_keys:1})&&JSON.stringify(Object.keys(r.cases).sort())===JSON.stringify(['models_get',...names].sort()));
 for(const [i,name] of names.entries()){const item=object(r.vscodeProof[name]),prior=object(reference.vscodeProof[name]);for(const key of ['validStatus','contentType','count','normalUrlPresent','rawCredentialInPayload','invalidStatus','anonymousStatus','pathOnlyStatus','conflictStatus','errorLeaksKey'])need(item[key]===prior[key]);const f=object(r.storageFault[i===0?'normal':i===1?'normal_alias':i===2?'raw':'raw_alias']);need(f.status===500&&f.threw===false&&f.leaked===true&&f.recoveredStatus===200&&f.recoveredThrew===false);for(const phase of ['before','hidden','recovered']){const row=object(r.visibility[phase][name]);need(row.status===200&&row.present===(phase!=='hidden'));}}
 need(r.visibility.candidateSelected===true&&r.visibility.hideStatus===200&&r.visibility.restoreStatus===200&&r.visibility.management.status===200&&r.visibility.management.present===true);
}
export function verifyFreshVscodeCatalog(entries:readonly unknown[],root:string):number{
 const selected=entries.map(object).filter(row=>VSCODE_IDS.includes(row.operationId));if(!selected.length)return 0;
 need(new Set(selected.map(row=>row.operationId)).size===selected.length&&selected.every(row=>row.status==='verified')&&isAbsolute(root)&&realpathSync(root)===root);validateVscodeResearch(root);
 for(const row of selected){const binding=operationEvidenceBinding(row.operationId,row.contract);validateVscodeReferences(row.effectEvidence,row.ingressEvidence,row.operationId,binding,row.test.observedOutcome,root);}
 const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper)&&realpathSync(wrapper)===wrapper);
 const native=resolve(root,`provenance/qualification/vscode-catalog-native-${VSCODE_NATIVE}.json`),prior=JSON.parse(readFileSync(resolve(root,`provenance/qualification/vscode-catalog-http-${VSCODE_HTTP}.json`),'utf8'));
 const driverSha=hash(readFileSync(resolve(root,'test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'))),parent=mkdtempSync(resolve(realpathSync(tmpdir()),'vscode-catalog-fresh-'));let stage:string|undefined;
 try{const text=execFileSync('python3',[resolve(root,'scripts/vscode-catalog-http-stage.py'),native],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:120000,maxBuffer:1024*1024}).trim(),state=realpathSync(resolve(root,'.agents/state/shared-catalog'));need(isAbsolute(text)&&realpathSync(text)===text&&/^http-stage-[A-Za-z0-9_]+$/.test(relative(state,text)));stage=text;
  const output=resolve(parent,'case'),done=object(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','vscode-catalog','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));need(done.completed===true&&done.profile==='sqlite-read');
  validateFreshVscodeObservation(JSON.parse(readFileSync(resolve(output,'controller.json'),'utf8')),readFileSync(resolve(output,'result.json')),prior,driverSha);rmSync(stage,{recursive:true,force:true});rmSync(parent,{recursive:true,force:true});return selected.length;
 }catch{const error=Error('Fresh VS Code catalog replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});if(stage)Object.defineProperty(error,'stage',{value:stage,enumerable:false});throw error;}
}
