import { expect, test } from 'bun:test';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverAuthStorage, z, type ProviderConfig } from '@oh-my-pi/pi-coding-agent';
import { streamSimple, type Api, type Model } from '@oh-my-pi/pi-ai';
import register from '../src/index.ts';
import { setAgentDirResolverForTests, updateConfig } from '../src/config.ts';
import { PACKAGE_NAME } from '../src/identity.ts';

test('registered OMP provider honors the live inference project setting',async()=>{
 const directory=await mkdtemp(join(tmpdir(),'omp-live-plugin-')),oldEnv={...process.env},release=Promise.withResolvers<void>();
 const fixture=Bun.serve({hostname:'127.0.0.1',port:0,fetch(request){const path=new URL(request.url).pathname;if(path==='/v1/models')return Response.json({data:[{id:'fixture-model',owned_by:'fixture-owner'}]});if(path==='/api/cloud/auth')return Response.json({connections:[],modelAliases:{}});if(path==='/api/models/catalog')return Response.json({catalog:{'fixture-owner':{models:[{id:'fixture-model',context_length:64000}]}}});return new Response('not found',{status:404});}});
 let storage:Awaited<ReturnType<typeof discoverAuthStorage>>|undefined;const events=new Map<string,(...args:never[])=>unknown>();let config:ProviderConfig|undefined;
 try{
  setAgentDirResolverForTests(()=>directory);await mkdir(join(directory,'.omp'));await writeFile(join(directory,'.omp','plugin-overrides.json'),JSON.stringify({settings:{[PACKAGE_NAME]:{liveInference:true,vscodeInferenceAlias:'normal-responses'}}}));
  for(const name of Object.keys(process.env))if(name.startsWith('OMP_OMNIROUTE_'))delete process.env[name];process.env.OMP_OMNIROUTE_BASE_URL=fixture.url.origin;process.env.OMP_OMNIROUTE_API_KEY='fixture-inference-key';
  await updateConfig(value=>({...value,allowInsecureHttp:true,invitationDismissed:true}));storage=await discoverAuthStorage(directory,{cwd:directory});
  const api={zod:z,pi:{discoverAuthStorage:()=>discoverAuthStorage(directory,{cwd:directory})},registerCommand(){},registerTool(){},getAllTools(){return[];},getActiveTools(){return[];},async setActiveTools(){},registerProvider(_id:string,value:ProviderConfig){config=value;},unregisterProvider(){},on(name:string,callback:(...args:never[])=>unknown){events.set(name,callback);}};
  const context={mode:'tui',hasUI:true,cwd:directory,ui:{notify(){}},modelRegistry:{authStorage:storage,getApiKeyForProvider:(provider:string)=>storage!.keys.get(provider)}};
  await register(api as never);await events.get('session_start')!(undefined as never,context as never);
  expect(config?.models?.length).toBeGreaterThan(0);const model={...config!.models![0]!,provider:'omniroute',baseUrl:`${fixture.url.origin}/v1`} as Model<Api>;
  const encoder=new TextEncoder(),item={id:'msg-fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'live',annotations:[]}]};
  const first=[{type:'response.created',response:{id:'resp-fixture',status:'in_progress'}},{type:'response.output_item.added',output_index:0,item:{...item,content:[]}},{type:'response.content_part.added',item_id:item.id,output_index:0,content_index:0,part:{type:'output_text',text:'',annotations:[]}},{type:'response.output_text.delta',item_id:item.id,output_index:0,content_index:0,delta:'live'}],last=[{type:'response.output_item.done',output_index:0,item},{type:'response.completed',response:{id:'resp-fixture',status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}}];
  const encode=(rows:ReadonlyArray<{type:string}>)=>encoder.encode(rows.map(row=>`event: ${row.type}\ndata: ${JSON.stringify(row)}\n\n`).join(''));
  const observed={target:'',authorization:''};const capture:typeof fetch=Object.assign(async(input:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{observed.target=String(input);observed.authorization=new Headers(init?.headers).get('authorization')??'';return new Response(new ReadableStream<Uint8Array>({async start(controller){controller.enqueue(encode(first));await release.promise;controller.enqueue(encode(last));controller.close();}}),{headers:{'content-type':'text/event-stream'}});},{preconnect:fetch.preconnect});
  const output=streamSimple(model,{messages:[{role:'user',content:'hello',timestamp:1}],tools:[]},{fetch:capture}),iterator=output[Symbol.asyncIterator]();let delta=false;for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){expect(next.value.delta).toBe('live');delta=true;break;}}expect(delta).toBe(true);expect(new URL(observed.target).pathname).toBe('/api/v1/vscode/fixed-placeholder/responses');expect(observed.authorization).toBe('Bearer fixture-inference-key');release.resolve();expect((await output.result()).content).toContainEqual(expect.objectContaining({type:'text',text:'live'}));
 }finally{release.resolve();await events.get('session_shutdown')?.(undefined as never,{} as never);storage?.close();fixture.stop(true);setAgentDirResolverForTests(undefined);process.env=oldEnv;await rm(directory,{recursive:true,force:true});}
},30000);
