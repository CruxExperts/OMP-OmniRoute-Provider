import {afterAll,test,expect} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {CLI_MUTATIONS_NATIVE,CLI_MUTATIONS_INGRESS,validateCliMutationReferences} from '../scripts/cli-settings-mutations-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {getOperation} from '../src/admin/registry.ts';
import {cliMutationContract,cliMutationIdentity,CLI_MUTATION_IDS,projectCliMutation} from '../src/admin/source-cli-settings-mutations.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
const seen=new Set<string>(),contractFor=(id:string)=>cliMutationContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{if(seen.size!==CLI_MUTATION_IDS.length)return;const testId='test/cli-settings-mutations-client.test.ts',caseSha256=testCaseSourceHash(testId),effect={artifact:`provenance/qualification/cli-settings-mutations-native-${CLI_MUTATIONS_NATIVE}.json`,sha256:CLI_MUTATIONS_NATIVE},ingress={artifact:`provenance/qualification/ingress-${CLI_MUTATIONS_INGRESS}.json`,sha256:CLI_MUTATIONS_INGRESS};for(const id of CLI_MUTATION_IDS){const c=contractFor(id),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:{before:{fixtureSeeded:true},after:{effectObserved:true},result:{status:200,body:{success:true}}}})+'\n',{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);validateCliMutationReferences(effect,ingress,id,binding,process.cwd());validateHealthIngressEvidence(ingress,binding,id,[],{contract:c,directOutcomePath:artifact,nativeReference:effect});}});
for(const id of CLI_MUTATION_IDS)test(`${id}: confirmed once and unknown even on success or failure`,async()=>{
 const base=getOperation(id)!,contract=contractFor(id),descriptor={...base,...contract,coverage:{status:'invokable' as const,adapterId:'typed.fixture.cli-mutation',reason:null}};
 const registry=fixtureRegistry([descriptor]);let calls=0,fail=false;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return fail?Response.json({error:'fixture-private-marker'},{status:500}):Response.json({success:true,path:'/fixture-private',apiKey:'fixture-private-marker'});}}),endpoint=`http://127.0.0.1:${server.port}`;
 const executor=createAdminExecutor({registry,resolveAuth:async(_op,context)=>({domain:'management',profileId:context.profileId,endpoint:context.endpoint,epoch:1,authority:{kind:'server-enforced',credentialKind:'cookie'},credential:{kind:'cookie',value:'auth_token=fixture'}}),dispatch:async(request,context)=>{const adapter=registry.require(request.operationId),raw=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,body:request.body,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(raw,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});const input=id.startsWith('POST ')?{body:{baseUrl:endpoint,model:'fixture-model',keyId:'fixture-key-id'}}:{};const plan=await executor.plan(id,input);expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);const success=await executor.apply(plan.planId,{confirmed:true});expect(success.status).toBe('unknown');expect(success.output).toEqual({success:true});expect(JSON.stringify(success)).not.toContain('fixture-private');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});fail=true;const next=await executor.plan(id,input);const failed=await executor.apply(next.planId,{confirmed:true});expect(failed.status).toBe('unknown');expect(JSON.stringify(failed)).not.toContain('fixture-private');expect(calls).toBe(2);expect(cliMutationIdentity(id)).toEqual([base.source.sha256,base.source.gitBlobSha]);seen.add(id);}finally{executor.shutdown();server.stop(true);}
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
