/** Fresh isolated key-template observations through existing producer owners. */
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {copyFileSync,lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {validateKeyTemplateNativeEvidence,validateKeyTemplatePortableController,KEY_TEMPLATE_NATIVE_SHA256} from './key-template-evidence.ts';
import {stageKeyTemplateImage} from './key-template-image-stage.ts';
import type {OperationEvidenceBinding} from '../src/admin/eligibility.ts';
const sha=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
function need(v:unknown):asserts v{if(!v)throw Error('Invalid key-template replay');}
function object(v:unknown):Record<string,unknown>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,unknown>;}
function file(root:string,name:string):string{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),s=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&s.isFile()&&!s.isSymbolicLink()&&realpathSync(p)===p&&s.size<=32*1024*1024);return p;}
export function stageKeyTemplateNative(root:string,parent:string):{stage:string;output:string}{
 const stage=resolve(parent,'native'),output=resolve(parent,'native-runs');mkdirSync(stage,{mode:0o700});mkdirSync(output,{mode:0o700});
 const d=object(JSON.parse(readFileSync(file(root,'test/pinned-ingress.test.ts.inputs.json'),'utf8')));need(d.schemaVersion===1&&Array.isArray(d.files)&&d.files.every(x=>typeof x==='string'));
 const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...(d.files as string[])];need(new Set(paths).size===paths.length);
 for(const name of paths){const target=resolve(stage,name);mkdirSync(resolve(target,'..'),{recursive:true,mode:0o700});copyFileSync(file(root,name),target);}
 copyFileSync(file(root,'test/fixtures/key-template-native/lifecycle.mjs'),resolve(stage,'test/fixtures/pinned-ingress/key-template-native-lifecycle.mjs'));
 execFileSync('patch',['--batch','--forward','-p1','-i',file(root,'test/fixtures/key-template-native/owner.patch')],{cwd:stage,stdio:'ignore',timeout:120_000});
 need(sha(file(stage,'scripts/pinned-ingress.py'))==='77603d18743ead8cd9a909cdc3b0ad9a33077ce9d9996eefa98dd9e2e82d9098'&&sha(file(stage,'test/pinned-ingress.test.ts.inputs.json'))==='07960b7f992355da616c22350457c052488bdc5f5ec68b7b6e996f43d80d8db3');return {stage,output};
}
export function replayKeyTemplateNative(root:string,binding:OperationEvidenceBinding,id:string):unknown{
 need(isAbsolute(root)&&realpathSync(root)===root);const env=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'].map(k=>{const x=process.env[k];need(x&&isAbsolute(x));return x;});const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'key-template-native-replay-'));
 try{const {stage,output}=stageKeyTemplateNative(root,parent),text=execFileSync('python3',[file(stage,'scripts/pinned-ingress.py'),'--real-core','--node',env[0]!, '--source-archive',env[1]!, '--dependency-dir',env[2]!, '--bwrap',env[3]!, '--output-dir',output],{cwd:stage,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024}),result=object(JSON.parse(text));
  need(result.exitCode===0&&result.researchOnly===true&&result.scenario==='actual-core-cold-warm'&&typeof result.output==='string');const run=result.output;need(/^ingress-run-[a-f0-9]{12}$/.test(relative(output,run))&&realpathSync(run)===run);
  const receipt:unknown=JSON.parse(readFileSync(file(run,'export/key-template-native.json'),'utf8'));validateKeyTemplateNativeEvidence(receipt,binding,id,root);rmSync(parent,{recursive:true,force:true});return receipt;
 }catch{const error=Error('Key-template native replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
export function replayKeyTemplateImage(root:string):{controller:unknown;resultBytes:Buffer}{
 need(isAbsolute(root)&&realpathSync(root)===root);const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper));const path=`provenance/qualification/key-template-native-${KEY_TEMPLATE_NATIVE_SHA256}.json`,native=file(root,path);need(sha(native)===KEY_TEMPLATE_NATIVE_SHA256);const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'key-template-image-replay-'));
 try{const stage=stageKeyTemplateImage(root,parent),producer=file(stage,'scripts/official-image-ingress.py'),output=resolve(parent,'case'),completion=object(JSON.parse(execFileSync('python3',[producer,'--profile','key-templates','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024})));need(completion.profile==='key-templates'&&completion.completed===true);
  const controller:unknown=JSON.parse(readFileSync(file(output,'controller.json'),'utf8')),resultBytes=readFileSync(file(output,'result.json'));validateKeyTemplatePortableController({controller,resultBytes,nativeBytes:readFileSync(native),driver:readFileSync(file(stage,'test/fixtures/official-image/key-templates.mjs')),producer:readFileSync(producer)});rmSync(parent,{recursive:true,force:true});return {controller,resultBytes};
 }catch{const error=Error('Key-template image replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
