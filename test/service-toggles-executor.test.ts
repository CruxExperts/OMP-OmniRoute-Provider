import { expect, test } from 'bun:test';
import { createAdminExecutor } from '../src/admin/executor.ts';
import { getOperation } from '../src/admin/registry.ts';
import { serviceToggleContract } from '../src/admin/source-service-toggles.ts';
import { operationContractTemplate } from '../scripts/generate-contracts.ts';
import type { OperationSourceContract } from '../src/admin/eligibility.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';

test('service setting requires confirmation and 204 never claims settled or replays',async()=>{
 const id='POST /api/services/9router/auto-start',base=getOperation(id)!,contract=serviceToggleContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
 const descriptor={...base,...contract,mediaType:{request:'application/json',response:null},coverage:{status:'invokable' as const,adapterId:'typed.fixture.service',reason:null}};const registry=fixtureRegistry([descriptor]);let calls=0;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture-session'}}),dispatch:async()=>{calls++;return {kind:'response',status:204,body:undefined};}});
 executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:12345'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:12345',cookie:'auth_token=fixture-session'});
 try{const denied=await executor.plan(id,{body:{enabled:true}});const notConfirmed=await executor.apply(denied.planId,{confirmed:false});expect(notConfirmed.status).not.toBe('applied');expect(calls).toBe(0);
  const plan=await executor.plan(id,{body:{enabled:true}}),result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(calls).toBe(1);await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toThrow();expect(calls).toBe(1);
 }finally{executor.shutdown();}
});
