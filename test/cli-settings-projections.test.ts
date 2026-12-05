import {expect,test} from 'bun:test';
import {getOperation} from '../src/admin/registry.ts';
import {CLI_SETTINGS_IDENTITIES,projectCliSettings} from '../src/admin/source-cli-settings-reads.ts';
for(const [operationId,[sha256,gitBlobSha]] of Object.entries(CLI_SETTINGS_IDENTITIES))test(`${operationId} exposes only source-bound flags`,()=>{
 const identity={operationId,sha256,gitBlobSha},source=getOperation(operationId);expect(source?.source.sha256).toBe(sha256);expect(source?.source.gitBlobSha).toBe(gitBlobSha);
 const omp=operationId.endsWith('/omp-settings'),input={installed:true,...(omp?{}:{runnable:true}),hasOmniRoute:true,config:{apiKey:'fixture-private-token'},commandPath:'/fixture/private',settingsPath:'/fixture/private'};
 expect(projectCliSettings(identity,input)).toEqual({installed:true,runnable:omp?null:true,configured:true});
 expect(projectCliSettings(identity,{installed:false,...(omp?{}:{runnable:false})})).toEqual({installed:false,runnable:omp?null:false,configured:null});
 expect(()=>projectCliSettings({...identity,sha256:'0'.repeat(64)},input)).toThrow();expect(()=>projectCliSettings(identity,{})).toThrow();
 expect(JSON.stringify(projectCliSettings(identity,input))).not.toContain('fixture-private');
});

test('prospective registry projection discards credentials and requires confirmation',async()=>{
 const {cliSettingsContract}=await import('../src/admin/source-cli-settings-contracts.ts');const {ompSettingsContract}=await import('../src/admin/source-omp-settings-contract.ts');const {operationContractTemplate}=await import('../scripts/generate-contracts.ts');const {projectResponse}=await import('../src/admin/registry.ts');
 for(const [id] of Object.entries(CLI_SETTINGS_IDENTITIES)){
  const original=getOperation(id)!,omp=id.endsWith('/omp-settings');const contract=(omp?ompSettingsContract:cliSettingsContract)(id,operationContractTemplate(id) as never);
  const input={installed:true,...(omp?{}:{runnable:true}),hasOmniRoute:true,config:{apiKey:'fixture-private-token'},configPath:'/private/path'};
  expect(projectResponse({...original,...contract},input)).toEqual(omp?{detected:true,runnable:null,configured:true}:{installed:true,runnable:true,configured:true});expect(contract.auth.sourcePolicy).toMatchObject({localOnly:true,handlerGuard:'requireManagementAuth'});expect(contract.confirmation.required).toBe(true);expect(contract.retry.allowed).toBe(false);
 }
});

test('held prospective adapters project through the ordinary lifecycle executor',async()=>{
 const {cliSettingsContract}=await import('../src/admin/source-cli-settings-contracts.ts');const {ompSettingsContract}=await import('../src/admin/source-omp-settings-contract.ts');const {operationContractTemplate}=await import('../scripts/generate-contracts.ts');const {createAdminExecutor}=await import('../src/admin/executor.ts');const {fixtureRegistry}=await import('./fixtures/admin-qualification.fixture.ts');
 for(const id of Object.keys(CLI_SETTINGS_IDENTITIES)){
  const original=getOperation(id)!,omp=id.endsWith('/omp-settings'),contract=(omp?ompSettingsContract:cliSettingsContract)(id,operationContractTemplate(id) as never);let calls=0;
  const registry=fixtureRegistry([{...original,...contract,coverage:{status:'invokable',adapterId:`typed.fixture.${id.slice(19).replace(/[^a-z]+/g,'.')}`,reason:null}}]);
  const executor=createAdminExecutor({registry,dispatch:async()=>{calls++;return {kind:'response',status:200,body:{installed:true,...(omp?{}:{runnable:true}),hasOmniRoute:true,config:{apiKey:'fixture-private-token'},configPath:'/private/config'}};},reconcile:async()=>({status:'unknown'})});
  try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});await expect(executor.plan(id,{query:{path:'fixture-private'}})).rejects.toThrow();const plan=await executor.plan(id,{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toEqual(omp?{detected:true,runnable:null,configured:true}:{installed:true,runnable:true,configured:true});expect(JSON.stringify(result.output)).not.toContain('fixture-private');expect(calls).toBe(1);}finally{executor.shutdown();}
 }
});

test('other CLI settings remain held and OMP fails closed without evidence',async()=>{
 const {eligibilityFor,createEligibilityIndex}=await import('../src/admin/eligibility.ts');const index=createEligibilityIndex();
 for(const [id,identity] of Object.entries(CLI_SETTINGS_IDENTITIES)){
  if(id.endsWith('/omp-settings')){expect(getOperation(id)?.source).toMatchObject({sha256:identity[0],gitBlobSha:identity[1]});expect(eligibilityFor(id,createEligibilityIndex({records:[]})).status).toBe('unavailable');}
  else {expect(getOperation(id)?.coverage.status).toBe('unqualified');expect(eligibilityFor(id,index).status).toBe('unavailable');}
 }
});

test('prospective CLI settings refuse non-loopback endpoints',async()=>{
 const {cliSettingsContract}=await import('../src/admin/source-cli-settings-contracts.ts');const {operationContractTemplate}=await import('../scripts/generate-contracts.ts');const {createAdminExecutor}=await import('../src/admin/executor.ts');const {fixtureRegistry}=await import('./fixtures/admin-qualification.fixture.ts');
 const id='GET /api/cli-tools/omp-settings',contract=cliSettingsContract(id,operationContractTemplate(id) as never),registry=fixtureRegistry([{...getOperation(id)!,...contract,coverage:{status:'invokable',adapterId:'typed.fixture.omp',reason:null}}]);let calls=0;const executor=createAdminExecutor({registry,dispatch:async()=>{calls++;return {};}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://192.0.2.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://192.0.2.1:3190',cookie:'auth_token=fixture'});await expect(executor.plan(id,{})).rejects.toMatchObject({code:'invalid-endpoint'});expect(calls).toBe(0);}finally{executor.shutdown();}
});


test('fixture serializer matches the existing canonical JSON bytes',async()=>{
 const {stableObservationJson}=await import('./fixtures/cli-settings/route-harness.ts');const {canonicalizeJson}=await import('../src/admin/registry.ts');
 for(const value of [{z:2,a:{y:null,x:[{b:true,a:false},0]}},[],{cases:{z:{result:null},a:{status:200}}}])expect(stableObservationJson(value)).toBe(canonicalizeJson(value));
});
