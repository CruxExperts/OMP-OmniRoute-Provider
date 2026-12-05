import {expect,test} from 'bun:test';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {getOperation} from '../src/admin/registry.ts';
import {CATALOG_FOUR_IDS as IDS,catalogFourContract} from '../src/admin/source-catalog-four.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
for(const id of IDS)for(const failureStatus of [401,500])test(`${id} hides ${failureStatus} errors and never retries`,async()=>{
 const base=getOperation(id)!,contract=catalogFourContract(id,base),descriptor={...base,...contract,coverage:{status:'invokable' as const,adapterId:'typed.fixture.specialty-five',reason:null}},registry=fixtureRegistry([descriptor]);let count=0;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){count++;return Response.json({error:'fixture-private-fault-marker'},{status:failureStatus,headers:{'x-private-detail':'fixture-private-fault-marker'}});}}),endpoint=`http://127.0.0.1:${server.port}`;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'runtime',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'apiKey'},credential:{kind:'apiKey',value:'fixture-key'}}),dispatch:async(request,context)=>{const adapter=registry.require(request.operationId);return dispatchResult(await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,...(context.auth.credential?{credential:context.auth.credential}:{})}),adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);const input=id.includes('{model}')?{path:{model:'fixture-model'}}:id.startsWith('POST ')?{body:{kind:'embedding'}}:{};const plan=await executor.plan(id,input);expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(count).toBe(0);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-fault-marker');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(count).toBe(1);}finally{executor.shutdown();server.stop(true);}
});
