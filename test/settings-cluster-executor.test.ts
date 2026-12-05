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
 'PUT /api/settings/payload-rules':'Replaces all four stored payload-rule arrays',
 'PUT /api/settings/system-prompt':'Replaces the complete stored system-prompt configuration',
 'PUT /api/settings/quota-store':'clears any stored Redis URL',
 'PUT /api/settings/model-aliases':'Replaces all custom model aliases',
 'PUT /api/settings/thinking-budget':'resets unspecified runtime values to defaults',
};
for(const c of cases.filter(c=>c.method!=='GET'))test(`${c.id} presents its real consequence and never replays a 500`,async()=>{
 const base=getOperation(c.id)!,contract=settingsClusterContract(c.id,operationContractTemplate(c.id) as unknown as OperationSourceContract),descriptor={...base,...contract,mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.settings-cluster',reason:null}},registry=fixtureRegistry([descriptor]);let calls=0,attempts=0,retryAllowed=true;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture-session'}}),dispatch:async(_request,context)=>{calls++;attempts=context.maxAttempts;retryAllowed=context.retryAllowed;return {kind:'response',status:500,body:{error:'fixture-private-error'}};}});
 executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:12345'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:12345',cookie:'auth_token=fixture-session'});
 try{const unconfirmed=await executor.plan(c.id,{body:c.body});expect(unconfirmed.preview.confirmationRequired).toBe(true);expect(unconfirmed.preview.consequence).toContain(contract.confirmation.reason);expect(unconfirmed.preview.consequence).toContain('unknown without replay');expect(JSON.stringify(unconfirmed.preview)).not.toContain('fixture-private');const expected=required[c.id];if(expected)expect(unconfirmed.preview.consequence).toContain(expected);expect((await executor.apply(unconfirmed.planId,{confirmed:false})).status).not.toBe('applied');expect(calls).toBe(0);
  const plan=await executor.plan(c.id,{body:c.body}),result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-error');expect(calls).toBe(1);expect(retryAllowed).toBe(false);expect(attempts).toBe(1);await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toThrow();expect(calls).toBe(1);
 }finally{executor.shutdown()}
});

test('rule values and prompt text are withheld from the plan while exact input reaches dispatch',async()=>{
 const inputs=[{id:'PUT /api/settings/payload-rules',body:{default:[{models:[{name:'fixture-model'}],params:{instruction:'fixture-private-rule'}}],override:[],filter:[],defaultRaw:[]}},{id:'PUT /api/settings/system-prompt',body:{enabled:true,prefixPrompt:'fixture-private-prefix',suffixPrompt:'fixture-private-suffix'}}];
 for(const item of inputs){const base=getOperation(item.id)!,contract=settingsClusterContract(item.id,operationContractTemplate(item.id) as unknown as OperationSourceContract),descriptor={...base,...contract,mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.settings-cluster',reason:null}},registry=fixtureRegistry([descriptor]);let sent:unknown;
  const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture-session'}}),dispatch:async(request)=>{sent=request.body;return {kind:'response',status:500,body:undefined}}});executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:12345'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:12345',cookie:'auth_token=fixture-session'});
  try{const plan=await executor.plan(item.id,{body:item.body});expect(JSON.stringify(plan.preview)).not.toContain('fixture-private');expect(JSON.stringify(plan.preview)).toContain('[redacted]');expect((await executor.apply(plan.planId,{confirmed:true})).status).toBe('unknown');expect(sent).toEqual(item.body)}finally{executor.shutdown()}
 }
});

test('unsafe payload paths are rejected during planning before confirmation or dispatch',async()=>{
 const id='PUT /api/settings/payload-rules',base=getOperation(id)!,contract=settingsClusterContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),descriptor={...base,...contract,mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.settings-cluster',reason:null}},registry=fixtureRegistry([descriptor]);let calls=0;
 const executor=createAdminExecutor({registry,resolveAuth:async(_operation,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture-session'}}),dispatch:async()=>{calls++;return {kind:'response',status:500,body:undefined}}});executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:12345'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:12345',cookie:'auth_token=fixture-session'});
 try{await expect(executor.plan(id,{body:{default:[{models:[{name:'fixture'}],params:{'safe.__proto__.x':1}}],override:[],filter:[],defaultRaw:[]}})).rejects.toThrow();await expect(executor.plan(id,{body:{default:[],override:[],filter:[],defaultRaw:[{models:[{name:'fixture'}],params:{json:'{"nested":[1]}'}}]}})).rejects.toThrow();expect(calls).toBe(0)}finally{executor.shutdown()}
});
