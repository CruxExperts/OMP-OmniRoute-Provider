import {expect,test} from 'bun:test';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {getOperation} from '../src/admin/registry.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {dbInventoryContract} from '../src/admin/source-db-inventory-contracts.ts';
import {DB_INVENTORY_IDENTITIES} from '../src/admin/source-db-inventory-reads.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
for(const id of Object.keys(DB_INVENTORY_IDENTITIES))test(`${id} suppresses sensitive upstream failures without retry`,async()=>{
 const base=getOperation(id)!;const contract=dbInventoryContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),descriptor={...base,...contract,mediaType:{request:null,response:contract.response.mediaType},coverage:{status:'invokable' as const,adapterId:'typed.fixture.db-inventory',reason:null}},registry=fixtureRegistry([descriptor]);
 let requests=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){requests++;return Response.json({error:'fixture-private-storage-fault'},{status:500});}}),endpoint=`http://127.0.0.1:${server.port}`,executor=createAdminExecutor({registry,dispatch:async(request,context)=>{const adapter=registry.require(request.operationId),response=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(response,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});const plan=await executor.plan(id,id.includes('{id}')?{path:{id:'1'}}:{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(requests).toBe(0);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-storage-fault');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(requests).toBe(1);}finally{executor.shutdown();server.stop(true);}
});
