import {test,expect} from 'bun:test';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {getOperation} from '../src/admin/registry.ts';
import {cliMutationContract,cliMutationIdentity,CLI_MUTATION_IDS,projectCliMutation} from '../src/admin/source-cli-settings-mutations.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
for(const id of CLI_MUTATION_IDS)test(`${id}: confirmed once and unknown even on success or failure`,async()=>{
 const base=getOperation(id)!,contract=cliMutationContract(id,base),descriptor={...base,...contract,coverage:{status:'invokable' as const,adapterId:'typed.fixture.cli-mutation',reason:null}};
 const registry=fixtureRegistry([descriptor]);let calls=0,fail=false;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return fail?Response.json({error:'fixture-private-marker'},{status:500}):Response.json({success:true,path:'/fixture-private',apiKey:'fixture-private-marker'});}}),endpoint=`http://127.0.0.1:${server.port}`;
 const executor=createAdminExecutor({registry,resolveAuth:async(_op,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture'}}),dispatch:async(request,context)=>{const adapter=registry.require(request.operationId),raw=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,body:request.body,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(raw,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});const input=id.startsWith('POST ')?{body:{baseUrl:endpoint,model:'fixture-model',keyId:'fixture-key-id'}}:{};const plan=await executor.plan(id,input);expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);const success=await executor.apply(plan.planId,{confirmed:true});expect(success.status).toBe('unknown');expect(JSON.stringify(success)).not.toContain('fixture-private');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});fail=true;const next=await executor.plan(id,input);const failed=await executor.apply(next.planId,{confirmed:true});expect(failed.status).toBe('unknown');expect(JSON.stringify(failed)).not.toContain('fixture-private');expect(calls).toBe(2);expect(cliMutationIdentity(id)).toEqual([base.source.sha256,base.source.gitBlobSha]);}finally{executor.shutdown();server.stop(true);}
});

test('POST binds key selection to the active gateway before backend dispatch',async()=>{
 const id='POST /api/cli-tools/cline-settings',base=getOperation(id)!,contract=cliMutationContract(id,base),descriptor={...base,...contract,adapterId:'typed.fixture.cli-mutation',coverage:{status:'invokable' as const,adapterId:'typed.fixture.cli-mutation',reason:null}};
 let calls=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return Response.json({success:true,secret:'private'});}}),endpoint=`http://127.0.0.1:${server.port}`,args={descriptor,endpoint,resolvedPath:id.slice(5),queryParameters:[],credential:{kind:'cookie' as const,value:'fixture'},body:{baseUrl:endpoint,model:'fixture',keyId:'fixture-id'}};
 try{
  for(const value of ['https://attacker.invalid',endpoint.replace('http://','http://user@'),`${endpoint}/escape`,`${endpoint}/%2e%2e/v1`,`${endpoint}?x=1`]) await expect(invokeJsonAdapter({...args,body:{...args.body,baseUrl:value}})).rejects.toMatchObject({code:'invalid_payload'});
  await expect(invokeJsonAdapter({...args,body:{...args.body,apiKey:'fixture-inline'}})).rejects.toMatchObject({code:'invalid_payload'});
  await expect(invokeJsonAdapter({...args,endpoint:`${endpoint}/v1`})).rejects.toMatchObject({code:'invalid_payload'});
  await expect(invokeJsonAdapter({...args,endpoint:'http://remote.invalid',body:{...args.body,baseUrl:'http://remote.invalid'}})).rejects.toMatchObject({code:'invalid_payload'});
  await expect(invokeJsonAdapter({...args,descriptor:{...descriptor,method:'DELETE'},body:undefined})).rejects.toMatchObject({code:'invalid_path'});
  expect(calls).toBe(0);expect((await invokeJsonAdapter({...args,body:{...args.body,baseUrl:`${endpoint}/v1`}})).data).toEqual({success:true});expect(calls).toBe(1);
 }finally{server.stop(true);}
});
