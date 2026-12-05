/** Repeat source and stock research without changing eligibility. */
import {execFileSync} from 'node:child_process';
import {lstatSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {CLI_SETTINGS_SOURCE_SHA256,CLI_SETTINGS_HTTP_SHA256,CLI_SETTINGS_CONTROLLER_SHA256,validateCliSettingsResearch} from './cli-settings-evidence.ts';
function need(v:unknown):asserts v {if(!v)throw Error('Invalid CLI-settings replay input');}
function file(root:string,name:string):string{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<64*1024*1024);return p;}
/** Source path is explicit and limited to the worktree's private state. */
export function replayCliSettingsSource(root:string,sourceRoot:string):unknown {
 need(isAbsolute(root)&&realpathSync(root)===root&&isAbsolute(sourceRoot)&&realpathSync(sourceRoot)===sourceRoot);validateCliSettingsResearch(root);
 const state=realpathSync(resolve(root,'.agents/state')),rel=relative(state,sourceRoot);need(rel!==''&&rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel));
 const home=mkdtempSync(resolve(realpathSync(tmpdir()),'cli-settings-source-home-'));
 try{execFileSync(process.execPath,['test','test/cli-settings-source.test.ts'],{cwd:root,env:{PATH:process.env.PATH??'/usr/bin:/bin',HOME:home,TMPDIR:home,LANG:'C.UTF-8',CLI_SETTINGS_SOURCE_ROOT:sourceRoot},stdio:'ignore',timeout:120_000});
  const fresh:unknown=JSON.parse(readFileSync(file(root,'.agents/state/cli-settings-cohort/observations.json'),'utf8')),expected:unknown=JSON.parse(readFileSync(file(root,`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`),'utf8'));
  need(canonicalizeJson(fresh)===canonicalizeJson(expected));rmSync(home,{recursive:true,force:true});return fresh;
 }catch{const error=Error('CLI-settings source replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:home,enumerable:false});throw error;}
}
/** The existing rootless owner runs once with its reviewed local image and tmpfs home. */
export function replayCliSettingsImage(root:string):{controller:unknown;resultBytes:Buffer} {
 need(isAbsolute(root)&&realpathSync(root)===root);validateCliSettingsResearch(root);const wrapper=process.env.PINNED_INGRESS_PODMAN;need(wrapper&&isAbsolute(wrapper));
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'cli-settings-image-replay-'));
 try{const output=resolve(parent,'case'),native=file(root,`provenance/qualification/cli-settings-source-${CLI_SETTINGS_SOURCE_SHA256}.json`),completion=JSON.parse(execFileSync('python3',[file(root,'scripts/official-image-ingress.py'),'--profile','sqlite-read','--group','cli-settings','--native-capsule',native,'--output-dir',output],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:900_000,maxBuffer:1024*1024}));need(completion.profile==='sqlite-read'&&completion.completed===true);
  const controller:unknown=JSON.parse(readFileSync(file(output,'controller.json'),'utf8')),resultBytes=readFileSync(file(output,'result.json')),expected:unknown=JSON.parse(readFileSync(file(root,`provenance/qualification/cli-settings-http-${CLI_SETTINGS_HTTP_SHA256}.json`),'utf8'));
  need(canonicalizeJson(JSON.parse(resultBytes.toString()))===canonicalizeJson(expected));const expectedController:unknown=JSON.parse(readFileSync(file(root,`provenance/qualification/cli-settings-controller-${CLI_SETTINGS_CONTROLLER_SHA256}.json`),'utf8'));need(canonicalizeJson(controller)===canonicalizeJson(expectedController));rmSync(parent,{recursive:true,force:true});return {controller,resultBytes};
 }catch{const error=Error('CLI-settings image replay failed; private workspace retained');Object.defineProperty(error,'workspace',{value:parent,enumerable:false});throw error;}
}
