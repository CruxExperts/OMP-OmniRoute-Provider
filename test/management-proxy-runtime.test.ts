import {expect,spyOn,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setAgentDirResolverForTests,loadConfig,updateConfig} from '../src/config.ts';
import * as registryOwner from '../src/admin/registry.ts';
import {createAdminRuntime} from '../src/admin/runtime.ts';
import {managementProxyContract} from '../src/admin/source-management-proxy-contracts.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';
test('runtime plans and applies through the operator prefix while redacting proxy and error content',async()=>{
 const id='GET /api/v1/management/proxies',base=registryOwner.getOperation(id)!,descriptor={...base,...managementProxyContract(id,base),mediaType:{...base.mediaType,response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.management-proxy',reason:null}},registrySpy=spyOn(registryOwner,'getOperationRegistry').mockReturnValue(fixtureRegistry([descriptor]));
 const directory=await mkdtemp(join(tmpdir(),'management-proxy-runtime-'));setAgentDirResolverForTests(()=>directory);const cookie='fixture-session',seen:{path:string;cookie:boolean}[]=[];let fail=false;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(req){seen.push({path:new URL(req.url).pathname,cookie:req.headers.get('cookie')===cookie});return fail?Response.json({error:'fixture-private-proxy-url'},{status:500}):Response.json({items:[{host:'fixture-private-host',password:'fixture-private-pass'}],page:{limit:50,offset:0,total:1}});}});const endpoint=server.url.origin+'/operator-prefix';let runtime:ReturnType<typeof createAdminRuntime>|undefined;
 try{await updateConfig(c=>({...c,runtimeSource:'native',allowInsecureHttp:true,adminEnabled:true,invitationDismissed:true,active:{endpoint,generation:1}}));runtime=createAdminRuntime({pi:{} as never,credentials:{resolve:async()=>undefined} as never,context:()=>undefined,binding:()=>undefined,bindingSignal:()=>undefined,stopped:()=>false,onConfig(){}});await runtime.synchronize(await loadConfig());runtime.executor.bindCredential({profileId:'omniroute',endpoint,cookie});
 const plan=await runtime.executor.plan(id,{}),result=await runtime.executor.apply(plan.planId,{confirmed:true});expect(result.output).toEqual({count:1,total:1,limit:50,offset:0});expect(JSON.stringify(result)).not.toContain('fixture-private');expect(seen).toEqual([{path:'/operator-prefix/api/v1/management/proxies',cookie:true}]);
 fail=true;const bad=await runtime.executor.plan(id,{}),failure=await runtime.executor.apply(bad.planId,{confirmed:true});expect(failure.output).toBeUndefined();expect(JSON.stringify(failure)).not.toContain('fixture-private');expect(seen).toHaveLength(2);
 }finally{await runtime?.shutdown();registrySpy.mockRestore();server.stop(true);setAgentDirResolverForTests(undefined);await rm(directory,{recursive:true,force:true});}
},30000);
