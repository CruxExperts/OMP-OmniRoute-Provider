/** Source-bound synthetic rollback observations; no hosted failure is claimed. */
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {KEY_TEMPLATE_IDENTITIES} from '../src/admin/source-key-templates.ts';
const same=(a:unknown,b:unknown)=>canonicalizeJson(a)===canonicalizeJson(b);
function need(value:unknown):asserts value{if(!value)throw Error('Invalid key-template storage failure evidence');}
function obj(value:unknown):Record<string,unknown>{need(value&&typeof value==='object'&&!Array.isArray(value));return value as Record<string,unknown>;}
const testId='test/key-template-storage-failure.test.ts';
const paths=[testId,'test/key-template-storage-failure.test.ts.inputs.json','package.json','bun.lock','scripts/generate-contracts.ts','src/admin/eligibility.ts','src/admin/authorization-policy.ts','provenance/route-sources.json','provenance/derivations/omniroute-3.8.54-startup/manifest.json','test/fixtures/pinned-key-handlers.fixture.ts','test/fixtures/pinned-handler.fixture.ts','test/fixtures/admin-qualification.fixture.ts','src/admin/source-key-templates.ts','src/admin/executor.ts','src/admin/adapters.ts','src/admin/runtime.ts','src/admin/registry.ts','scripts/route-source-store.ts'];
function file(root:string,name:string):Buffer{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..'));const path=resolve(root,name),rel=relative(root,path),info=lstatSync(path);need(rel!=='..'&&!rel.startsWith(`..${sep}`)&&!isAbsolute(rel)&&info.isFile()&&!info.isSymbolicLink()&&realpathSync(path)===path&&info.size<=32*1024*1024);return readFileSync(path);}
/** Checks every named source input and both independently observed failure paths. */
export function validateKeyTemplateFailureEvidence(value:unknown,root:string):void {
 const r=obj(value),inputs=obj(r.inputSha256),ids=['POST /api/key-templates','PATCH /api/key-templates/{id}'];
 need(same(Object.keys(r).sort(),['boundary','classification','effectiveTreeSha256','inputSha256','observations','routes','schemaVersion','sourceDerivation','testId'])&&r.schemaVersion===1&&r.classification==='research-only-not-qualification'&&r.testId===testId&&r.boundary==='Pinned source handlers and synthetic SQLite failure in a disposable file; an independent connection observes committed state. No image or hosted fault is claimed.');
 need(same(r.sourceDerivation,{record:'provenance/derivations/omniroute-3.8.54-startup/manifest.json',sha256:'f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'})&&r.effectiveTreeSha256==='1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4');
 need(same(Object.keys(inputs).sort(),[...paths].sort()));for(const path of paths)need(inputs[path]===createHash('sha256').update(file(root,path)).digest('hex'));
 const routes=obj(r.routes),observations=obj(r.observations);need(same(Object.keys(routes).sort(),[...ids].sort())&&same(Object.keys(observations).sort(),[...ids].sort()));
 const expected={injectedAfterWrite:true,begin:'IMMEDIATE',rollback:true,writerSawTentativeChange:true,independentReaderSawPriorState:true,committedStateUnchanged:true,httpStatus:500,responseCode:'INTERNAL_ERROR',diagnosticExcluded:true,clientStatus:'unknown',requests:1,retryDisabled:true,auditBackupNotInvoked:true};
 for(const id of ids)need(same(routes[id],KEY_TEMPLATE_IDENTITIES[id])&&same(observations[id],expected));
}
