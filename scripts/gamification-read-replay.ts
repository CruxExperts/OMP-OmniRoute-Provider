/** Fresh disposable source/native research; no eligibility or HTTP claim. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {validateGamificationReadFailure,validateGamificationReadNative,validateGamificationReadHttp} from './gamification-read-evidence.ts';
type RecordValue=Record<string,unknown>;
function requireReplay(value:unknown,message:string):asserts value{if(!value)throw Error(`Gamification replay: ${message}`);}
function record(value:unknown):RecordValue{requireReplay(value&&typeof value==='object'&&!Array.isArray(value),'invalid object');return value as RecordValue;}
function safeFile(root:string,name:string,limit=32_000_000):string{
 requireReplay(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'),'invalid path');
 const p=resolve(root,name),rel=relative(root,p),info=lstatSync(p);requireReplay(rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(p)===p&&info.size<=limit,'invalid file');return p;
}
const digest=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const expected={native:{script:'807ab31bbb7200d2fcf2d3242819808d461b913f6ebb019318b7dd3b23516d41',declaration:'1abafcae1a8dc06692357e9c033267c80446dd5128f91c03da1ddada0a74f080'},failure:{script:'d4a17efb71bb85ac83abecf2bd2937edfc5ed8cae0b5e809b0d3fa98f5a7b843',declaration:'07f210103bbf45a38bbc6374f046710eca08edf6fe5a7ca64efa15f1967c1ae2'}} as const;
export function stageGamificationRead(root:string,parent:string,lane:keyof typeof expected):{stage:string;output:string}{
 requireReplay(lane==='native'||lane==='failure','invalid lane');const stage=resolve(parent,lane),output=resolve(parent,`${lane}-runs`);mkdirSync(stage,{mode:0o700});mkdirSync(output,{mode:0o700});
 const d=record(JSON.parse(readFileSync(safeFile(root,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));requireReplay(d.schemaVersion===1&&Array.isArray(d.files)&&d.files.every(x=>typeof x==='string'),'invalid declaration');
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(d.files as string[])];requireReplay(new Set(paths).size===paths.length,'duplicate input');
 for(const name of paths){const source=safeFile(root,name),target=resolve(stage,name);mkdirSync(resolve(target,'..'),{recursive:true,mode:0o700});copyFileSync(source,target);}
 const dir=resolve(stage,'test/fixtures/pinned-ingress');
 const extra=[['test/fixtures/gamification-native/read-lifecycle.mjs','gamification-read-lifecycle.mjs'],['src/admin/source-gamification-reads.ts','gamification-projection.ts'],...(lane==='failure'?[['test/fixtures/gamification-native/read-failure.mjs','gamification-read-failure.mjs']]:[])];
 for(const [source,name] of extra)copyFileSync(safeFile(root,source!),resolve(dir,name!));
 for(const p of ['test/fixtures/gamification-native/read-owner.patch',...(lane==='failure'?['test/fixtures/gamification-native/read-failure-owner.patch']:[])])execFileSync('patch',['--batch','--forward','-p1','-i',safeFile(root,p)],{cwd:stage,stdio:'ignore',timeout:120_000});
 requireReplay(digest(safeFile(stage,'scripts/pinned-ingress.py'))===expected[lane].script&&digest(safeFile(stage,'test/pinned-ingress.test.ts.inputs.json'))===expected[lane].declaration,'owner identity mismatch');return {stage,output};
}
/** Return validated native and failure capsules after successful cleanup. */
export function replayGamificationRead(root:string):{native:unknown;failure:unknown}{
 requireReplay(isAbsolute(root)&&realpathSync(root)===root,'invalid repository root');
 const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'].map(name=>{const value=process.env[name];requireReplay(value&&isAbsolute(value),`requires absolute ${name}`);return value;});
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'gamification-read-replay-'));
 try{const out:Partial<Record<keyof typeof expected,unknown>>={};for(const lane of ['native','failure'] as const){
  const {stage,output}=stageGamificationRead(root,parent,lane);
  const text=execFileSync('python3',[safeFile(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!, '--source-archive',env[1]!, '--dependency-dir',env[2]!, '--bwrap',env[3]!, '--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024});
  const result=record(JSON.parse(text)),run=result.output;requireReplay(result.exitCode===0&&result.researchOnly===true&&result.scenario==='actual-core-cold-warm'&&typeof run==='string'&&/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))&&realpathSync(run)===run,'invalid producer output');
  const receipt:unknown=JSON.parse(readFileSync(safeFile(run,lane==='native'?'export/gamification-read-native.json':'export/gamification-read-failure.json',2_000_000),'utf8'));
  (lane==='native'?validateGamificationReadNative:validateGamificationReadFailure)(receipt,root);out[lane]=receipt;
 }rmSync(parent,{recursive:true,force:true});return {native:out.native,failure:out.failure};}
 catch{const error=Error('Gamification replay failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}

/** Fresh stock-image research; the existing owner dispatches exactly once. */
export function replayGamificationReadImage(root:string,nativeReference:string):{controller:unknown;resultBytes:Buffer}{
 requireReplay(isAbsolute(root)&&realpathSync(root)===root,'invalid repository root');
 const match=/^provenance\/qualification\/gamification-read-native-([a-f0-9]{64})\.json$/.exec(nativeReference);requireReplay(match,'invalid native reference');
 const native=safeFile(root,nativeReference,2_000_000);requireReplay(digest(native)===match[1],'native reference digest');
 const wrapper=process.env.PINNED_INGRESS_PODMAN;requireReplay(wrapper&&isAbsolute(wrapper),'requires absolute PINNED_INGRESS_PODMAN');
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'gamification-image-replay-'));
 try{
  const output=resolve(parent,'case');
  const text=execFileSync('python3',[safeFile(root,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','gamification','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024});
  const completion=record(JSON.parse(text));requireReplay(completion.profile==='sqlite-read'&&completion.completed===true,'invalid image producer result');
  const controller:unknown=JSON.parse(readFileSync(safeFile(output,'controller.json',2_000_000),'utf8')),resultBytes=readFileSync(safeFile(output,'result.json',2_000_000));
  validateGamificationReadHttp({controller,resultBytes,nativeBytes:readFileSync(native),root});
  rmSync(parent,{recursive:true,force:true});return {controller,resultBytes};
 }catch{const error=Error('Gamification image replay failed; its private workspace was retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
