import {expect,test} from 'bun:test';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {getOperation} from '../src/admin/registry.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {keyGroupReadContract} from '../src/admin/source-key-groups-contracts.ts';
import {KEY_GROUP_READ_IDENTITIES} from '../src/admin/source-key-groups-reads.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
for(const id of Object.keys(KEY_GROUP_READ_IDENTITIES))test(`${id} requires confirmation and suppresses error details without replay`,async()=>{
 const original=getOperation(id);if(!original)throw Error('missing operation');const contract=keyGroupReadContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),descriptor={...original,...contract,mediaType:{request:null,response:contract.response.mediaType},coverage:{status:'invokable' as const,adapterId:'typed.fixture.key-groups',reason:null}},registry=fixtureRegistry([descriptor]);
 let requests=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){requests++;return Response.json({error:'fixture-private-storage-fault'},{status:500});}}),endpoint=`http://127.0.0.1:${server.port}`,executor=createAdminExecutor({registry,dispatch:async(request,context)=>{const adapter=registry.require(request.operationId);const response=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(response,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});const plan=await executor.plan(id,id.includes('{id}')?{path:{id:'fixture-group'}}:{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(requests).toBe(0);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-storage-fault');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(requests).toBe(1);}finally{executor.shutdown();server.stop(true);}
});
