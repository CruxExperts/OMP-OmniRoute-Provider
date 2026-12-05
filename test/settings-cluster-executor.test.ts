import {expect,test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {getOperation} from '../src/admin/registry.ts';
import {settingsClusterContract} from '../src/admin/source-settings-cluster.ts';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
const cases=JSON.parse(readFileSync('test/fixtures/settings-cluster/cases.json','utf8')) as Array<{id:string;method:string;body:unknown}>;
const required:Record<string,string>={
 'PUT /api/settings/payload-rules':'Clears and replaces all stored payload rules',
 'PUT /api/settings/system-prompt':'existing prompt text may be lost after restart',
 'PUT /api/settings/quota-store':'clears any stored Redis URL',
 'PUT /api/settings/model-aliases':'Replaces all custom model aliases',
 'PUT /api/settings/thinking-budget':'resets unspecified runtime values to defaults',
};
for(const c of cases.filter(c=>c.method!=='GET'))test(`${c.id} presents its real consequence and never replays a 500`,async()=>{
 const base=getOperation(c.id)!,contract=settingsClusterContract(c.id,operationContractTemplate(c.id) as unknown as OperationSourceContract),descriptor={...base,...contract,mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.settings-cluster',reason:null}},registry=fixtureRegistry([descriptor]);let calls=0,attempts=0,retryAllowed=true;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture-session'}}),dispatch:async(_request,context)=>{calls++;attempts=context.maxAttempts;retryAllowed=context.retryAllowed;return {kind:'response',status:500,body:{error:'fixture-private-error'}};}});
 executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:12345'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:12345',cookie:'auth_token=fixture-session'});
 try{const unconfirmed=await executor.plan(c.id,{body:c.body});expect(unconfirmed.preview.confirmationRequired).toBe(true);expect(unconfirmed.preview.consequence).toContain(contract.confirmation.reason);expect(unconfirmed.preview.consequence).toContain('unknown without replay');const expected=required[c.id];if(expected)expect(unconfirmed.preview.consequence).toContain(expected);expect((await executor.apply(unconfirmed.planId,{confirmed:false})).status).not.toBe('applied');expect(calls).toBe(0);
  const plan=await executor.plan(c.id,{body:c.body}),result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-error');expect(calls).toBe(1);expect(retryAllowed).toBe(false);expect(attempts).toBe(1);await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toThrow();expect(calls).toBe(1);
 }finally{executor.shutdown()}
});
