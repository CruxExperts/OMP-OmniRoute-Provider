import {expect,test} from 'bun:test';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {getOperation} from '../src/admin/registry.ts';
import {QUOTA_KEY_MODELS_ID,quotaKeyModelsContract} from '../src/admin/source-quota-key-models.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
test('quota key models client confirms the read and redacts upstream storage faults',async()=>{
 const id=QUOTA_KEY_MODELS_ID,base=getOperation(id)!,descriptor={...base,...quotaKeyModelsContract(id,base),coverage:{status:'invokable' as const,adapterId:'typed.fixture.quota-models',reason:null}},registry=fixtureRegistry([descriptor]);let calls=0,fail=false;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return fail?Response.json({error:{message:'fixture-private-storage-failure'}},{status:500}):Response.json({models:['qtSd/group/provider/model'],token:'fixture-private-token'});}}),endpoint=`http://127.0.0.1:${server.port}`;
 const executor=createAdminExecutor({registry,resolveAuth:async(_op,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture'}}),dispatch:async(request,context)=>{const adapter=registry.require(request.operationId),raw=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(raw,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});const plan=await executor.plan(id,{path:{id:'fixture-key'}});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);const success=await executor.apply(plan.planId,{confirmed:true});expect(JSON.stringify(success)).not.toContain('fixture-private');fail=true;const next=await executor.plan(id,{path:{id:'fixture-key'}}),error=await executor.apply(next.planId,{confirmed:true});expect(JSON.stringify(error)).not.toContain('fixture-private');expect(calls).toBe(2);}finally{executor.shutdown();server.stop(true);}
});
