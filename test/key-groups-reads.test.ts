import {afterAll,expect,test} from 'bun:test';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import * as zod from 'zod';
import {loadPinnedModule} from './fixtures/pinned-handler.fixture.ts';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';
import {keyGroupReadContract} from '../src/admin/source-key-groups-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {KEY_GROUP_READ_IDENTITIES,projectKeyGroupRead} from '../src/admin/source-key-groups-reads.ts';
const samples:Record<string,{body:unknown;expected:Record<string,number>}>={
 'GET /api/keys/groups':{body:{groups:[{id:'private-id',name:'private-name'}]},expected:{groupCount:1}},
 'GET /api/keys/groups/{id}':{body:{group:{name:'private-name',permissions:[{modelPattern:'private-pattern'}]},members:[{keyId:'private-key'}]},expected:{memberCount:1,permissionCount:1}},
 'GET /api/keys/groups/{id}/keys':{body:{members:[{keyId:'private-key'}]},expected:{memberCount:1}},
 'GET /api/keys/groups/{id}/permissions':{body:{permissions:[{modelPattern:'private-pattern'}]},expected:{permissionCount:1}},
};
for(const [operationId,sample] of Object.entries(samples))test(`${operationId} exports bounded counts only`,()=>{
 const [sha256,gitBlobSha]=KEY_GROUP_READ_IDENTITIES[operationId]!,id={operationId,sha256,gitBlobSha};
 const result=projectKeyGroupRead(id,sample.body);expect(result).toEqual(sample.expected);expect(JSON.stringify(result)).not.toContain('private-');
 expect(()=>projectKeyGroupRead({...id,sha256:'0'.repeat(64)},sample.body)).toThrow('unreviewed');
 expect(()=>projectKeyGroupRead(id,{})).toThrow();
});

const observations=new Map<string,unknown>();
afterAll(async()=>{
 if(observations.size!==4)return;
 const testId='test/key-groups-reads.test.ts',caseSha256=testCaseSourceHash(testId);
 for(const [id,observation] of observations){const contract=keyGroupReadContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),path=outcomeArtifactPath(id);await mkdir(resolve(path,'..'),{recursive:true,mode:0o700});await writeFile(resolve(path),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,contract,path);}
});
test('pinned handlers preserve bounded projections and mask failures',async()=>{
 let fault=false;
 const data={getAllKeyGroups:()=>[{id:'fixture-private-id',name:'fixture-private-name'}],getKeyGroup:()=>({id:'fixture-private-id'}),getKeyGroupWithPermissions:()=>({id:'fixture-private-id',permissions:[{modelPattern:'fixture-private-pattern'}]}),getGroupMembers:()=>[{keyId:'fixture-private-key'}],getGroupPermissions:()=>[{modelPattern:'fixture-private-pattern'}]};
 const store=Object.fromEntries(Object.entries(data).map(([key,fn])=>[key,(...args:unknown[])=>{if(fault)throw Error('fixture-private-storage-fault');return fn(...args as []);} ]));
 for(const id of Object.keys(KEY_GROUP_READ_IDENTITIES)){
  const rel=id.slice(4).replace('{id}','[id]')+'/route.ts',route=loadPinnedModule('src/app'+rel,specifier=>{if(specifier==='next/server')return {NextResponse:{json:(body:unknown,init?:ResponseInit)=>Response.json(body,init)}};if(specifier==='zod')return zod;if(specifier==='@/lib/db/apiKeyGroups')return store;if(specifier==='@/shared/validation/helpers')return {};throw Error(`unexpected import ${specifier}`);});
  const handler=route.GET as (request:Request,context:{params:Promise<{id:string}>})=>Promise<Response>;
  const invoke=()=>handler(new Request('http://fixture.invalid'),{params:Promise.resolve({id:'fixture-group'})});
  const response=await invoke();expect(response.status).toBe(200);const source=getOperation(id);if(!source)throw Error('missing source');const contract=keyGroupReadContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);const body=projectResponse({...source,...contract},await response.json());expect(JSON.stringify(body)).not.toContain('fixture-private');
  fault=true;const failed=await invoke();fault=false;expect(failed.status).toBe(500);expect(JSON.stringify(await failed.json())).not.toContain('fixture-private-storage-fault');
  const recovered=await invoke();expect(recovered.status).toBe(200);expect(projectResponse({...source,...contract},await recovered.json())).toEqual(body);
  observations.set(id,{before:{rowsUnchanged:true},after:{rowsUnchanged:true},result:{status:200,body}});
 }
});
