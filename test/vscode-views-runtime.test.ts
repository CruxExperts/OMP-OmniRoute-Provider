import {expect,spyOn,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setAgentDirResolverForTests,loadConfig,updateConfig} from '../src/config.ts';
import * as registryOwner from '../src/admin/registry.ts';
import {createAdminRuntime} from '../src/admin/runtime.ts';
import {vscodeViewContract} from '../src/admin/source-vscode-views-contracts.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';

test('runtime plan and apply preserves operator prefix and hides credentials through success and failure',async()=>{
 const id='GET /api/v1/vscode/{token}',base=registryOwner.getOperation(id)!,descriptor={...base,...vscodeViewContract(id,base),mediaType:{...base.mediaType,response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.vscode-views',reason:null}},registrySpy=spyOn(registryOwner,'getOperationRegistry').mockReturnValue(fixtureRegistry([descriptor]));
 const directory=await mkdtemp(join(tmpdir(),'vscode-views-runtime-'));setAgentDirResolverForTests(()=>directory);
 const key='fixture-private-key',seen:{path:string;key:boolean}[]=[];let fail=false;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req){seen.push({path:new URL(req.url).pathname,key:req.headers.get('authorization')===`Bearer ${key}`});return fail?Response.json({error:key},{status:500,headers:{'x-private':key}}):Response.json({object:'list',data:[{url:key}]});}});
 const endpoint=server.url.origin+'/operator-prefix',abort=new AbortController();let runtime:ReturnType<typeof createAdminRuntime>|undefined;
 try{
  await updateConfig(c=>({...c,runtimeSource:'native',allowInsecureHttp:true,adminEnabled:true,invitationDismissed:true,active:{endpoint,generation:1}}));
  runtime=createAdminRuntime({pi:{} as never,credentials:{resolve:async()=>undefined} as never,context:()=>undefined,binding:()=>({endpoint,credential:key,generation:1}),bindingSignal:()=>abort.signal,stopped:()=>false,onConfig(){}});await runtime.synchronize(await loadConfig());
  const plan=await runtime.executor.plan(id,{});expect(JSON.stringify(plan)).not.toContain(key);const result=await runtime.executor.apply(plan.planId,{confirmed:true});expect(result.output).toEqual({modelCount:1});expect(JSON.stringify(result)).not.toContain(key);expect(seen).toEqual([{path:'/operator-prefix/api/v1/vscode/fixed-placeholder',key:true}]);
  fail=true;const bad=await runtime.executor.plan(id,{}),failure=await runtime.executor.apply(bad.planId,{confirmed:true});expect(JSON.stringify(failure)).not.toContain(key);expect(failure.output).toBeUndefined();expect(seen).toHaveLength(2);
  const pending=await runtime.executor.plan(id,{});abort.abort(Error(key));try{await runtime.executor.apply(pending.planId,{confirmed:true});throw Error('expected rejection');}catch(error){expect(String(error)).not.toContain(key);expect((error as Error).cause).toBeUndefined();}expect(seen).toHaveLength(2);
 }finally{await runtime?.shutdown();registrySpy.mockRestore();server.stop(true);setAgentDirResolverForTests(undefined);await rm(directory,{recursive:true,force:true});}
},30000);
