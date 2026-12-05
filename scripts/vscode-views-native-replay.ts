/** Replay the scoped native observations against the approved offline source lane. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve} from 'node:path';
import {stageVscodeViews} from './vscode-views-native-stage.ts';
import {VSCODE_NATIVE} from './vscode-catalog-evidence.ts';
import {VSCODE_VIEW_IDENTITIES,VSCODE_VIEW_SLUG} from '../src/admin/source-vscode-views.ts';
const hash=(v:Uint8Array)=>createHash('sha256').update(v).digest('hex');
function need(x:unknown):asserts x{if(!x)throw Error('Invalid VS Code views native replay');}
const obj=(x:unknown):Record<string,any>=>{need(x&&typeof x==='object'&&!Array.isArray(x));return x as Record<string,any>;};
const names=['normal_root','normal_tags','normal_version','normal_combos','raw_root','raw_tags','raw_version','raw_combos','combo_slug_get'];
export function validateFreshVscodeViewsNative(value:unknown,priorValue:unknown):void{
 const result=obj(value),prior=obj(priorValue);need(result.status==='research-observed'&&result.qualification===false&&result.sourceIdentity.sourceArchiveSha256===prior.sourceIdentity.sourceArchiveSha256&&result.sourceIdentity.effectiveTreeSha256===prior.sourceIdentity.effectiveTreeSha256&&Array.isArray(result.observations)&&result.observations.length===2);
 for(const [id,identity] of Object.entries(VSCODE_VIEW_IDENTITIES)){const file=id===VSCODE_VIEW_SLUG?'src/app/api/v1/vscode/combos/[token]/[[...slug]]/route.ts':`src/app${id.slice(4).replace('{token}','[token]')}/route.ts`;need(result.sourceIdentity.sourceFilesSha256[file]===identity[0]);}
 for(const [i,row] of result.observations.entries()){const old=obj(prior.observations[i]);need(row.phase===old.phase&&row.driver==='node:sqlite');for(const name of names){const actual=obj(row.cases[name]),expected=obj(old.cases[name]);need(actual.status===expected.status&&actual.empty===expected.empty&&actual.modelCount===expected.modelCount&&Array.isArray(actual.changedTables)&&actual.changedTables.every((t:string)=>t==='proxy_payload_traffic'));}}
}
export function validateVscodeViewsNativeClosure(value:unknown,stage:string):void{const row=obj(value),decl=obj(JSON.parse(readFileSync(resolve(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8'))),inputs=obj(row.inputSha256);need(decl.schemaVersion===1&&Array.isArray(decl.files));const files=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...decl.files];need(new Set(files).size===files.length&&JSON.stringify(Object.keys(inputs).sort())===JSON.stringify([...files].sort()));for(const p of files){need(typeof p==='string'&&!isAbsolute(p)&&!p.includes('\\')&&p.split('/').every((x:string)=>x&&x!=='.'&&x!=='..'));need(inputs[p]===hash(readFileSync(resolve(stage,p))));}}
export function validateVscodeViewsFault(value:unknown):void{
 const row=obj(value);need(row.status==='research-observed'&&row.qualification===false&&row.driver==='node:sqlite'&&row.sourceIdentity.coreOriginalSha256==='f4954e5cd92c411f376f0a120aedea6c4b34b327cda321ef83bd4f2677387c6e'&&row.sourceIdentity.coreExecutedSha256==='ea15d25f00368779143e4404408a5b6e271c7db3529c2f5507c25d98e24c9ae5');
 const expected=['normal_root','normal_tags','normal_combos','raw_root','raw_tags','raw_combos','combo_slug'];need(JSON.stringify(Object.keys(obj(row.cases)).sort())===JSON.stringify([...expected].sort()));
 for(const name of expected){const item=obj(row.cases[name]);need(item.status===500&&item.threw===false&&item.leaked===!name.endsWith('_combos')&&Number.isSafeInteger(item.faultCalls)&&item.faultCalls>0&&item.recoveredStatus===200&&item.recoveredThrew===false);}
}
export function replayFreshVscodeViewsNative(root:string):unknown{
 need(isAbsolute(root)&&realpathSync(root)===root);const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'].map(k=>{const v=process.env[k];need(v&&isAbsolute(v)&&realpathSync(v)===v);return v;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'vscode-views-native-'));
 try{const {stage,output}=stageVscodeViews(root,parent,'failure'),result=obj(JSON.parse(execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!, '--source-archive',env[1]!, '--dependency-dir',env[2]!, '--bwrap',env[3]!, '--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900000,maxBuffer:1024*1024})));const run=result.output;need(result.exitCode===0&&result.researchOnly===true&&result.scenario==='actual-core-cold-warm'&&typeof run==='string'&&/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))&&realpathSync(run)===run);const receipt=JSON.parse(readFileSync(resolve(run,'export/sqlite-read-native.json'),'utf8'));validateVscodeViewsNativeClosure(receipt,stage);const prior=JSON.parse(readFileSync(resolve(root,`provenance/qualification/vscode-catalog-native-${VSCODE_NATIVE}.json`),'utf8'));validateFreshVscodeViewsNative(receipt,prior);const fault=JSON.parse(readFileSync(resolve(run,'export/sqlite-read-native-failure.json'),'utf8'));validateVscodeViewsNativeClosure(fault,stage);validateVscodeViewsFault(fault);rmSync(parent,{recursive:true,force:true});return receipt;}catch{const error=Error('VS Code views native replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
