import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as zod from 'zod';
import { canonicalizeJson, getOperation, projectResponse } from '../src/admin/registry.ts';
import { serviceToggleContract, SERVICE_TOGGLE_IDENTITIES } from '../src/admin/source-service-toggles.ts';
import { adapterFor } from '../src/admin/adapters.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from '../scripts/generate-contracts.ts';
import { createPinnedManagementAuthorization, loadPinnedModule } from './fixtures/pinned-handler.fixture.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';
const ids=Object.keys(SERVICE_TOGGLE_IDENTITIES),testId='test/service-toggles.test.ts',observations=new Map<string,unknown>();
const contract=(id:string)=>serviceToggleContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{if(observations.size!==ids.length)return;const caseSha256=testCaseSourceHash(testId);for(const id of ids){const value=contract(id),binding=operationEvidenceBinding(id,value),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observations.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,value,artifact);}});
for(const id of ids)test(`${id} validates input and updates only its fixed service field`,async()=>{
 // Operation IDs begin with the method, so use a bounded route parser instead of splitting positions.
 const match=/^POST \/api\/services\/([a-z0-9]+)\/(auto-start|auto-restart-adopted)$/.exec(id);if(!match)throw Error('invalid service identity');
 const tool=match[1]!,field=match[2]==='auto-start'?'autoStart':'autoRestartAdopted';let exists=true,value=false,fail=false,calls=0;
 const route=loadPinnedModule(`src/app/api/services/${tool}/${match[2]}/route.ts`,specifier=>{
  if(specifier==='zod')return zod;
  if(specifier==='@/lib/db/versionManager')return {updateServiceField:async(t:string,f:string,v:boolean)=>{calls++;expect([t,f]).toEqual([tool,field]);if(fail)throw Error('fixture-storage-failure');if(exists)value=v;return exists?{[field]:v}:null;}};
  if(specifier==='@/lib/api/errorResponse')return {createErrorResponse:({status,message}:{status:number;message:string})=>Response.json({error:message},{status})};
  if(specifier==='@omniroute/open-sse/utils/error')return {sanitizeErrorMessage:(v:string)=>v};
  throw Error(`unexpected source dependency: ${specifier}`);
 });
 const handle=route.POST as (request:Request)=>Promise<Response>, req=(body:string,headers:Record<string,string>={})=>new Request(`http://fixture.invalid${id.slice(5)}`,{method:'POST',headers:{'content-type':'application/json',...headers},body});
 const auth=createPinnedManagementAuthorization({isDashboardSession:t=>t==='fixture-session',verifyAccessToken:()=>null,validateApiKey:()=>false,getApiKeyMetadata:()=>null});
 const dispatch=(body:string,headers:Record<string,string>={})=>auth.dispatch(req(body,headers),{centralAuthRequired:true,handlerAuthRequired:false},handle);
 expect([401,403]).toContain((await dispatch('{"enabled":true}')).status);expect(calls).toBe(0);
 const headers={cookie:'auth_token=fixture-session'};
 expect((await dispatch('{"enabled":"yes"}',headers)).status).toBe(400);expect((await dispatch('{',headers)).status).toBe(400);expect(calls).toBe(0);
 const original=getOperation(id)!;const candidate={...original,...contract(id),mediaType:{request:'application/json',response:null},coverage:{status:'invokable' as const,adapterId:'typed.fixture.service-toggle',reason:null}};const adapter=fixtureRegistry([candidate]).require(id);
 expect(adapterFor({...candidate,adapterId:candidate.coverage.adapterId})).toBe('json');expect(()=>adapter.validate({body:{enabled:true,extra:1}})).toThrow();expect(()=>adapter.validate({body:{enabled:'yes'}})).toThrow();expect(adapter.validate({body:{enabled:true}}).body).toEqual({enabled:true});
 const response=await dispatch('{"enabled":true}',headers);expect(response.status).toBe(204);expect(value).toBe(true);expect(projectResponse(candidate,undefined)).toBeUndefined();
 observations.set(id,{before:{exists:true,enabled:false},after:{exists:true,enabled:true},result:{status:response.status,body:null}});
 exists=false;value=false;expect((await dispatch('{"enabled":true}',headers)).status).toBe(204);expect(value).toBe(false);
 exists=true;fail=true;expect((await dispatch('{"enabled":true}',headers)).status).toBe(500);fail=false;expect((await dispatch('{"enabled":true}',headers)).status).toBe(204);expect(value).toBe(true);
});
