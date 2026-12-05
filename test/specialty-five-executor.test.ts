import {expect,test} from 'bun:test';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {getOperation} from '../src/admin/registry.ts';
import {v1CatalogContract} from '../src/admin/source-v1-catalog-contracts.ts';
import {SPECIALTY_FIVE_IDS} from '../src/admin/source-specialty-five.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
for(const id of SPECIALTY_FIVE_IDS)test(`${id} lifecycle failure hides error and never retries`,async()=>{
 const base=getOperation(id)!,descriptor={...base,...v1CatalogContract(id,base),coverage:{status:'invokable' as const,adapterId:'typed.fixture.specialty-five',reason:null}},registry=fixtureRegistry([descriptor]);let count=0;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){count++;return Response.json({error:'fixture-private-fault-marker'},{status:503});}}),endpoint=`http://127.0.0.1:${server.port}`;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'runtime',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'apiKey'},credential:{kind:'apiKey',value:'fixture-key'}}),dispatch:async(request,context)=>{const adapter=registry.require(request.operationId);return dispatchResult(await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,...(context.auth.credential?{credential:context.auth.credential}:{})}),adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);const plan=await executor.plan(id,{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(count).toBe(0);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-fault-marker');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(count).toBe(1);}finally{executor.shutdown();server.stop(true);}
});
