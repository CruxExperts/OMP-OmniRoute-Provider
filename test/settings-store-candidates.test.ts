import {expect,test} from 'bun:test';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {SETTINGS_STORE_IDENTITIES,projectSettingsStore} from '../src/admin/source-settings-store-reads.ts';
import {settingsStoreContract} from '../src/admin/source-settings-store-contracts.ts';

const cases=[
 ['memory',{enabled:true,backendConfigs:{secret:'fixture-private'}},{enabled:true}],
 ['qdrant',{enabled:true,hasApiKey:true,host:'fixture-private',apiKeyMasked:'***1234'},{enabled:true,hasApiKey:true}],
 ['quota-store',{driver:'redis',redisUrlConfigured:true,redisUrl:null},{redisUrlConfigured:true}],
] as const;
for(const [name,input,expected] of cases)test(`source-bound ${name} projection and lifecycle constraints`,()=>{
 const id=`GET /api/settings/${name}`,identity=SETTINGS_STORE_IDENTITIES[id]!,source={operationId:id,sha256:identity[0],gitBlobSha:identity[1]};
 const base=getOperation(id);expect(base).toBeDefined();const contract=settingsStoreContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
 expect(projectSettingsStore(source,input)).toEqual(expected);expect(projectResponse({...base!,...contract},input)).toEqual(name==='qdrant'?{enabled:true,configured:true}:expected);
 expect(JSON.stringify(projectResponse({...base!,...contract},input))).not.toContain('fixture-private');
 expect(()=>projectSettingsStore({...source,sha256:'0'.repeat(64)},input)).toThrow();expect(()=>projectSettingsStore(source,{})).toThrow();
 expect(contract.sideEffect).toBe('lifecycle');expect(contract.confirmation.required).toBe(true);expect(contract.retry.allowed).toBe(false);expect(contract.mutationSafety?.reconciliation.kind).toBe('unknown');
});

test('the normal executor requires confirmation and never retries indeterminate reads',async()=>{
 const {createAdminExecutor}=await import('../src/admin/executor.ts');const {fixtureRegistry}=await import('./fixtures/admin-qualification.fixture.ts');
 for(const [name] of cases){
  const id=`GET /api/settings/${name}`,original=getOperation(id)!,contract=settingsStoreContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
  const descriptor={...original,...contract,coverage:{status:'invokable' as const,adapterId:`typed.fixture.settings.${name}`,reason:null}};
  const registry=fixtureRegistry([descriptor]);let calls=0;
  const executor=createAdminExecutor({registry,dispatch:async()=>{calls++;throw Object.assign(new Error('fixture-private-error'),{code:'network-lost-response',uncertain:true});},readTarget:async()=>{throw Error('unexpected preflight');},reconcile:async()=>({status:'unknown'})});
  try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});
   await expect(executor.plan(id,{query:{host:'fixture-private'}})).rejects.toThrow();
   const plan=await executor.plan(id,{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);
   const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-error');
   await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(calls).toBe(1);
  }finally{executor.shutdown();}
 }
});
