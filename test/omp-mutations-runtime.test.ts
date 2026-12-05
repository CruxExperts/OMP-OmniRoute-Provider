import {afterAll,expect,spyOn,test} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {OMP_MUTATIONS_NATIVE,OMP_MUTATIONS_INGRESS,validateOmpMutationReferences} from '../scripts/omp-mutations-evidence.ts';
import {OMP_MUTATION_IDS} from '../src/admin/source-omp-mutations.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setAgentDirResolverForTests,loadConfig,updateConfig} from '../src/config.ts';
import * as registryOwner from '../src/admin/registry.ts';
import {createAdminRuntime} from '../src/admin/runtime.ts';
import {ompMutationContract,OMP_ROLES} from '../src/admin/source-omp-mutations.ts';
import {prepareOmpMutation} from '../src/admin/omp-mutation-transport.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';

const completed = new Set<string>();
const contractFor=(id:string)=>ompMutationContract(id,operationContractTemplate(id) as unknown as OperationSourceContract);
afterAll(()=>{if(completed.size !== OMP_MUTATION_IDS.length)return;const testId='test/omp-mutations-runtime.test.ts',caseSha256=testCaseSourceHash(testId),effect={artifact:`provenance/qualification/omp-mutations-native-${OMP_MUTATIONS_NATIVE}.json`,sha256:OMP_MUTATIONS_NATIVE},ingress={artifact:`provenance/qualification/ingress-${OMP_MUTATIONS_INGRESS}.json`,sha256:OMP_MUTATIONS_INGRESS};for(const id of OMP_MUTATION_IDS){const c=contractFor(id),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:{before:{fixtureSeeded:true},after:{effectObserved:true},result:{status:200,body:{success:true}}}})+'\n',{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);validateOmpMutationReferences(effect,ingress,id,binding,process.cwd());validateHealthIngressEvidence(ingress,binding,id,[],{contract:c,directOutcomePath:artifact,nativeReference:effect});}});

test('destination and role rejection occurs before inference credential lookup',()=>{
 let calls=0;const endpoint='http://127.0.0.1:20128',signal=new AbortController().signal,binding={endpoint,credential:'fixture-inference-key',generation:1},lookup=()=>{calls++;return binding;};
 for(const body of [{baseUrl:'https://attacker.invalid'},{baseUrl:'http://user@127.0.0.1:20128'},{baseUrl:endpoint+'/%2e%2e/v1'},{baseUrl:endpoint,apiKey:'fixture-inline'},{baseUrl:endpoint,roles:{unreviewed:'x'}},{baseUrl:endpoint,roles:{default:'bad\nmodel'}}]) expect(()=>prepareOmpMutation(endpoint,body,lookup,()=>signal)).toThrow();
 expect(calls).toBe(0);const prepared=prepareOmpMutation(endpoint,{baseUrl:endpoint+'/v1',roles:Object.fromEntries(OMP_ROLES.map(x=>[x,x==='vision'?null:'fixture-model']))},lookup,()=>signal);expect(calls).toBe(1);expect(prepared.isCurrent()).toBe(true);expect(prepared.body.apiKey).toBe('fixture-inference-key');let current=binding;const changed=prepareOmpMutation(endpoint,{baseUrl:endpoint},()=>current,()=>signal);current={...binding,credential:'fixture-replacement-key',generation:2};expect(changed.isCurrent()).toBe(false);const aborted=new AbortController();const stale=prepareOmpMutation(endpoint,{baseUrl:endpoint},()=>binding,()=>aborted.signal);aborted.abort();expect(stale.isCurrent()).toBe(false);
});

for (const operationId of OMP_MUTATION_IDS) test(`${operationId} dispatches once with only the required credentials`,async()=>{
 const ids=['POST /api/cli-tools/omp-settings','DELETE /api/cli-tools/omp-settings'];const descriptors=ids.map(id=>{const base=registryOwner.getOperation(id)!;return {...base,...contractFor(id),coverage:{status:'invokable' as const,adapterId:'typed.fixture.omp-mutation',reason:null}};});const registrySpy=spyOn(registryOwner,'getOperationRegistry').mockReturnValue(fixtureRegistry(descriptors));
 const directory=await mkdtemp(join(tmpdir(),'omp-runtime-fixture-'));setAgentDirResolverForTests(()=>directory);const seen:{method:string;inferenceKey:boolean;cookie:boolean;roles:boolean}[]=[];
 const key='fixture-inference-key',cookie='fixture-dashboard-session';const server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(r){const body=r.method==='POST'?await r.json() as any:null;seen.push({method:r.method,inferenceKey:body?.apiKey===key,cookie:r.headers.get('cookie')===cookie,roles:body?.roles?.default==='fixture-model'});return Response.json({success:true,configPath:'/fixture-private',apiKey:key});}});const endpoint=server.url.origin,signal=new AbortController(),binding={endpoint,credential:key,generation:1};const replacement={...binding,credential:'fixture-replacement-key',generation:2};let inference:typeof binding|undefined=binding,lookups=0,mode:'normal'|'rotate'|'cancel'='normal',modeLookups=0,runtime:ReturnType<typeof createAdminRuntime>|undefined;
 try{
  await updateConfig(c=>({...c,runtimeSource:'native',allowInsecureHttp:true,adminEnabled:true,invitationDismissed:true,active:{endpoint,generation:1}}));runtime=createAdminRuntime({pi:{} as never,credentials:{resolve:async()=>undefined} as never,context:()=>undefined,binding:()=>{lookups++;const value=inference;if(mode!=='normal'){modeLookups++;if(mode==='rotate'&&modeLookups===1)inference=replacement;if(mode==='cancel'&&modeLookups===2)signal.abort();}return value;},bindingSignal:()=>signal.signal,stopped:()=>false,onConfig(){}});await runtime.synchronize(await loadConfig());runtime.executor.bindCredential({profileId:'omniroute',endpoint,cookie});
  if (operationId.startsWith('DELETE ')) {
    inference = undefined;
    const plan = await runtime.executor.plan(operationId,{});
    const deleted = await runtime.executor.apply(plan.planId,{confirmed:true});
    expect(deleted.status).toBe('unknown');
    expect(deleted.output).toEqual({success:true});
    expect(JSON.stringify(deleted)).not.toContain('fixture-private');
    expect(seen).toEqual([{method:'DELETE',inferenceKey:false,cookie:true,roles:false}]);
    completed.add(operationId);
    return;
  }
  const bad=await runtime.executor.plan(ids[0]!,{body:{baseUrl:'https://attacker.invalid',roles:{default:'fixture-model'}}});expect((await runtime.executor.apply(bad.planId,{confirmed:true})).status).toBe('unknown');expect(lookups).toBe(0);expect(seen).toHaveLength(0);
  const plan=await runtime.executor.plan(ids[0]!,{body:{baseUrl:endpoint,roles:{default:'fixture-model',vision:null}}});expect(JSON.stringify(plan.preview)).not.toContain(key);expect(plan.preview.consequence).toContain('backend host');const result=await runtime.executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toEqual({success:true});expect(JSON.stringify(result)).not.toContain(key);expect(JSON.stringify(result)).not.toContain('fixture-private');expect(seen).toEqual([{method:'POST',inferenceKey:true,cookie:true,roles:true}]);
  inference=undefined;const missing=await runtime.executor.plan(ids[0]!,{body:{baseUrl:endpoint}});expect((await runtime.executor.apply(missing.planId,{confirmed:true})).status).toBe('unknown');expect(seen).toHaveLength(1);inference=binding;
  mode='rotate';modeLookups=0;const rotating=await runtime.executor.plan(ids[0]!,{body:{baseUrl:endpoint}});const rotated=await runtime.executor.apply(rotating.planId,{confirmed:true});expect(rotated.status).toBe('unknown');expect(modeLookups).toBe(2);expect(seen).toHaveLength(1);expect(JSON.stringify(rotated)).not.toContain(key);expect(JSON.stringify(rotated)).not.toContain(replacement.credential);
  inference=binding;mode='cancel';modeLookups=0;const cancelling=await runtime.executor.plan(ids[0]!,{body:{baseUrl:endpoint}});const cancelled=await runtime.executor.apply(cancelling.planId,{confirmed:true});expect(cancelled.status).toBe('unknown');expect(modeLookups).toBe(2);expect(signal.signal.aborted).toBe(true);expect(seen).toHaveLength(1);expect(JSON.stringify(cancelled)).not.toContain(key);expect(JSON.stringify(cancelled)).not.toContain(replacement.credential);completed.add(operationId);
 }finally{await runtime?.shutdown();registrySpy.mockRestore();server.stop(true);setAgentDirResolverForTests(undefined);await rm(directory,{recursive:true,force:true});}
},30000);
