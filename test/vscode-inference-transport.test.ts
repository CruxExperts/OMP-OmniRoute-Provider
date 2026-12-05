import { expect, test } from 'bun:test';
import { buildModel } from '@oh-my-pi/pi-catalog/build';
import { createBoundInferenceStream, createSingleDispatchFetch, OMNIROUTE_GUARDED_API, VSCODE_INFERENCE_ALIASES, type VscodeInferenceAlias } from '../src/inference.ts';

const chunk = (delta: object, finish: string | null = null) => `data: ${JSON.stringify({id:'chatcmpl-fixture',object:'chat.completion.chunk',created:1,model:'live',private_metadata:'fixture-private-marker',choices:[{index:0,delta,finish_reason:finish}]})}\n\n`;

test('closed aliases dispatch the guarded client through a loopback provider', async () => {
  const seen: Array<{ path: string; authorization: string | null; key: string | null; body: Record<string,unknown> }> = [];
  const server = Bun.serve({ hostname:'127.0.0.1',port:0,async fetch(request) {
    seen.push({path:new URL(request.url).pathname,authorization:request.headers.get('authorization'),key:request.headers.get('x-api-key'),body:await request.json() as Record<string,unknown>});
    if (new URL(request.url).pathname.endsWith('/responses')) {
      const item = {id:'msg-fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'fixture reply',annotations:[]}]};
      const events = [
        {type:'response.created',response:{id:'resp-fixture',status:'in_progress'}},
        {type:'response.output_item.added',output_index:0,item:{...item,content:[]}},
        {type:'response.content_part.added',item_id:item.id,output_index:0,content_index:0,part:{type:'output_text',text:'',annotations:[]}},
        {type:'response.output_text.delta',item_id:item.id,output_index:0,content_index:0,delta:'fixture reply'},
        {type:'response.output_item.done',output_index:0,item},
        {type:'response.completed',response:{id:'resp-fixture',status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}},
      ];
      return new Response(events.map(event=>`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
    }
    return new Response(`${chunk({tool_calls:[{index:0,id:'call-fixture',type:'function',function:{name:'fixture',arguments:'{}'}}]})}${chunk({},'tool_calls')}data: [DONE]\n\n`,{headers:{'content-type':'text/event-stream','set-cookie':'fixture-private-marker','x-private':'fixture-private-marker'}});
  }});
  try {
    const endpoint=server.url.origin, binding={endpoint,credential:'fixture-inference-key',generation:1}, generation=new AbortController();
    const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
    const context={messages:[{role:'user' as const,content:[{type:'text' as const,text:'hello'}],timestamp:1}],tools:[{name:'fixture',description:'Fixture tool',parameters:{type:'object',properties:{value:{type:'string'}}}}] as never};
    for (const [id,[api,path]] of Object.entries(VSCODE_INFERENCE_ALIASES)) {
      const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,vscodeAlias:()=>id as VscodeInferenceAlias,currentBinding:()=>binding,currentModelApi:()=>api,currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:1,delayMs:1})});
      const output=stream(model,context),events=[];for await(const event of output) events.push(event);const result=await output.result();
      expect(JSON.stringify(events)).not.toContain('fixture-private-marker');
      expect(JSON.stringify(events)).not.toContain(binding.credential);
      expect(result.stopReason).toBe(api==='openai-responses'?'stop':'toolUse');
      if(api==='openai-responses') expect(result.content).toContainEqual(expect.objectContaining({type:'text',text:'fixture reply'}));
      else expect(result.content).toContainEqual(expect.objectContaining({type:'toolCall',id:'call-fixture',name:'fixture'}));
      const request=seen.at(-1)!;
      expect(request.path).toBe(`/api/v1/${path}`);
      expect(request.path).not.toContain(binding.credential);
      expect(request.authorization).toBe(`Bearer ${binding.credential}`);
      expect(request.key).toBe(binding.credential);
      expect(request.body.stream).toBe(true);
      expect(request.body.model).toBe('live');
      expect(JSON.stringify(request.body.tools)).toContain('fixture');
      expect(JSON.stringify(result)).not.toContain('fixture-private-marker');
      expect(JSON.stringify(result)).not.toContain(binding.credential);
    }
    expect(seen).toHaveLength(6);
    const before=seen.length;
    expect(()=>createSingleDispatchFetch(endpoint,'openai-responses',fetch,()=>true,binding.credential,undefined,'POST /api/v1/vscode/{token}/chat/completions')).toThrow();
    expect(()=>createSingleDispatchFetch(endpoint,'openai-completions',fetch,()=>true,binding.credential,undefined,'__proto__' as VscodeInferenceAlias)).toThrow();
    const untrusted=createSingleDispatchFetch(endpoint,'openai-completions',fetch,()=>true,binding.credential,undefined,'POST /api/v1/vscode/{token}/chat/completions');
    await expect(untrusted('http://attacker.invalid/v1/chat/completions',{method:'POST',body:'{}'})).rejects.toMatchObject({code:'inference-target-mismatch'});
    const stale=createSingleDispatchFetch(endpoint,'openai-completions',fetch,()=>false,binding.credential,undefined,'POST /api/v1/vscode/{token}/chat/completions');
    await expect(stale(`${endpoint}/v1/chat/completions`,{method:'POST',body:'{}'})).rejects.toMatchObject({code:'inference-binding-invalid'});
    const aborted=new AbortController();aborted.abort();
    const guarded=createSingleDispatchFetch(endpoint,'openai-completions',fetch,()=>true,binding.credential,undefined,'POST /api/v1/vscode/{token}/chat/completions');
    await expect(guarded(`${endpoint}/v1/chat/completions`,{method:'POST',body:'{}',signal:aborted.signal})).rejects.toMatchObject({code:'aborted'});
    expect(seen).toHaveLength(before);
  } finally { server.stop(true); }
},30000);

test('cancelling a guarded alias stream aborts without a second dispatch', async () => {
  let calls=0;
  const started=Promise.withResolvers<void>();
  const encoder=new TextEncoder();
  const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch() {
    calls++;
    return new Response(new ReadableStream<Uint8Array>({start(controller) {
      controller.enqueue(encoder.encode(chunk({content:'partial'})));
      started.resolve();
    }}),{headers:{'content-type':'text/event-stream'}});
  }});
  try {
    const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController(),caller=new AbortController();
    const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
    const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,vscodeAlias:()=> 'POST /api/v1/vscode/{token}/chat/completions' as const,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:1,delayMs:1})});
    const result=stream(model,{messages:[{role:'user',content:'hello',timestamp:1}],tools:[]},{signal:caller.signal});
    const iterator=result[Symbol.asyncIterator]();
    await started.promise;
    let delta=false;
    for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){expect(next.value.delta).toBe('partial');delta=true;break;}}
    expect(delta).toBe(true);
    caller.abort();
    expect((await result.result()).stopReason).toBe('aborted');
    expect(calls).toBe(1);
  } finally {server.stop(true);}
},30000);

test.each(['alias','canonical'] as const)('%s tool-call deltas arrive before provider completion and accumulate once', async kind => {
  const release=Promise.withResolvers<void>(),encoder=new TextEncoder();let calls=0;
  const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){
    calls++;
    return new Response(new ReadableStream<Uint8Array>({async start(controller){
      controller.enqueue(encoder.encode(chunk({tool_calls:[{index:0,id:'call-fixture',type:'function',function:{name:'fixture',arguments:'{"value":'}}]})));
      await release.promise;
      controller.enqueue(encoder.encode(chunk({tool_calls:[{index:0,function:{arguments:'"ok"}'}}]})+chunk({},'tool_calls')+'data: [DONE]\n\n'));
      controller.close();
    }}),{headers:{'content-type':'text/event-stream'}});
  }});
  try{
    const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();
    const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
    const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,...(kind==='alias'?{vscodeAlias:()=> 'POST /api/v1/vscode/{token}/chat/completions' as const}:{liveDelivery:()=>true}),currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});
    const result=stream(model,{messages:[{role:'user',content:'hello',timestamp:1}],tools:[]});
    const iterator=result[Symbol.asyncIterator]();let firstDelta=false;
    for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='toolcall_delta'){firstDelta=true;break;}}
    expect(firstDelta).toBe(true);expect(calls).toBe(1);
    release.resolve();
    const final=await result.result();expect(final.stopReason).toBe('toolUse');
    expect(final.content.filter(item=>item.type==='toolCall')).toEqual([expect.objectContaining({id:'call-fixture',name:'fixture',arguments:{value:'ok'}})]);
    expect(calls).toBe(1);
  }finally{release.resolve();server.stop(true);}
},30000);

test.each(['alias','canonical'] as const)('partial %s output is never retried after a stream failure', async kind => {
  const release=Promise.withResolvers<void>(),encoder=new TextEncoder();let calls=0;
  const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return new Response(new ReadableStream<Uint8Array>({async start(controller){controller.enqueue(encoder.encode(chunk({content:'partial'})));await release.promise;controller.close();}}),{headers:{'content-type':'text/event-stream'}});}});
  try{
    const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();
    const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
    const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,...(kind==='alias'?{vscodeAlias:()=> 'POST /api/v1/vscode/{token}/chat/completions' as const}:{liveDelivery:()=>true}),currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});
    const result=stream(model,{messages:[{role:'user',content:'hello',timestamp:1}],tools:[]});const iterator=result[Symbol.asyncIterator]();let delta=false;
    for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){delta=true;break;}}
    expect(delta).toBe(true);release.resolve();expect((await result.result()).stopReason).toBe('error');expect(calls).toBe(1);
  }finally{release.resolve();server.stop(true);}
},30000);

test('canonical Responses live mode delivers text before completion',async()=>{
 const release=Promise.withResolvers<void>(),encoder=new TextEncoder();let calls=0;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;const item={id:'msg-fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'hello',annotations:[]}]};const first=[{type:'response.created',response:{id:'resp-fixture',status:'in_progress'}},{type:'response.output_item.added',output_index:0,item:{...item,content:[]}},{type:'response.content_part.added',item_id:item.id,output_index:0,content_index:0,part:{type:'output_text',text:'',annotations:[]}},{type:'response.output_text.delta',item_id:item.id,output_index:0,content_index:0,delta:'hello'}];const last=[{type:'response.output_item.done',output_index:0,item},{type:'response.completed',response:{id:'resp-fixture',status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}}];const encode=(events:ReadonlyArray<{type:string}>)=>encoder.encode(events.map(event=>`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''));return new Response(new ReadableStream<Uint8Array>({async start(controller){controller.enqueue(encode(first));await release.promise;controller.enqueue(encode(last));controller.close();}}),{headers:{'content-type':'text/event-stream'}});}});
 try{const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-responses',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});const output=stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]}),iterator=output[Symbol.asyncIterator]();let delta=false;for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){expect(next.value.delta).toBe('hello');delta=true;break;}}expect(delta).toBe(true);release.resolve();const result=await output.result();expect(result.content).toContainEqual(expect.objectContaining({type:'text',text:'hello'}));expect(calls).toBe(1);}finally{release.resolve();server.stop(true);}
},30000);

test('live mode retries a transient failure before publishing an event',async()=>{
 let calls=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;if(calls===1)return new Response('unavailable',{status:503});return new Response(chunk({content:'recovered'})+chunk({},'stop')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});}});
 try{const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});const result=await stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]}).result();expect(result.stopReason).toBe('stop');expect(result.content).toContainEqual(expect.objectContaining({type:'text',text:'recovered'}));expect(calls).toBe(2);}finally{server.stop(true);}
},30000);

test('live delivery stops when the inference binding rotates',async()=>{
 const release=Promise.withResolvers<void>(),encoder=new TextEncoder();let calls=0;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return new Response(new ReadableStream<Uint8Array>({async start(controller){controller.enqueue(encoder.encode(chunk({content:'before'})));await release.promise;controller.enqueue(encoder.encode(chunk({content:'after'}))); }}),{headers:{'content-type':'text/event-stream'}});}});
 try{const endpoint=server.url.origin;let binding={endpoint,credential:'fixture-inference-key',generation:1};const generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});let transportAborted=false;const capture:typeof fetch=Object.assign(async(input:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{init?.signal?.addEventListener('abort',()=>{transportAborted=true;},{once:true});return fetch(input,init);},{preconnect:fetch.preconnect});const output=stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]},{fetch:capture}),iterator=output[Symbol.asyncIterator]();let first=false,firstEvent:unknown;for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){expect(next.value.delta).toBe('before');firstEvent=next.value;first=true;break;}}expect(first).toBe(true);binding={...binding,credential:'fixture-replacement-key',generation:2};release.resolve();const remaining=[];let failure:unknown;try{for(;;){const next=await iterator.next();if(next.done)break;remaining.push(next.value);}}catch(error){failure=error;}expect(failure).toMatchObject({code:'inference-failed'});expect(JSON.stringify(firstEvent)).not.toContain('after');expect(JSON.stringify(remaining)).not.toContain('after');expect(JSON.stringify(remaining)).not.toContain('fixture-replacement-key');expect(transportAborted).toBe(true);expect(calls).toBe(1);}finally{release.resolve();server.stop(true);}
},30000);

test('promptly drained live output has no lifetime event limit',async()=>{
 const count=8300;let calls=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(){calls++;return new Response(Array.from({length:count},(_,i)=>chunk({content:i.toString(36).padStart(4,'0')})).join('')+chunk({},'stop')+'data: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});}});
 try{const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:65536,maxTokens:16384,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:1,delayMs:1})});const output=stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]});let deltas=0;for await(const event of output)if(event.type==='text_delta')deltas++;const result=await output.result();expect(result.stopReason).toBe('stop');expect(deltas).toBe(count);expect(result.content).toContainEqual(expect.objectContaining({type:'text',text:Array.from({length:count},(_,i)=>i.toString(36).padStart(4,'0')).join('')}));expect(calls).toBe(1);}finally{server.stop(true);}
},30000);

test('a stalled live consumer stops and aborts its upstream attempt',async()=>{
 let calls=0,aborted=false;const encoder=new TextEncoder();const payload=Array.from({length:1200},(_,i)=>chunk({content:i.toString(36).padStart(4,'0')})).join('');
 const capture:typeof fetch=Object.assign(async(_input:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{calls++;init?.signal?.addEventListener('abort',()=>{aborted=true;},{once:true});return new Response(new ReadableStream<Uint8Array>({start(controller){controller.enqueue(encoder.encode(payload));}}),{headers:{'content-type':'text/event-stream'}});},{preconnect:fetch.preconnect});
 const endpoint='https://gateway.example',binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});const output=stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]},{fetch:capture});await expect(output.result()).rejects.toMatchObject({code:'inference-failed'});expect(aborted).toBe(true);expect(calls).toBe(1);
},30000);

test('closing a live iterator aborts its still-open transport',async()=>{
 let calls=0,aborted=false;const encoder=new TextEncoder();const capture:typeof fetch=Object.assign(async(_input:Parameters<typeof fetch>[0],init?:Parameters<typeof fetch>[1])=>{calls++;init?.signal?.addEventListener('abort',()=>{aborted=true;},{once:true});return new Response(new ReadableStream<Uint8Array>({start(controller){controller.enqueue(encoder.encode(chunk({content:'partial'})));}}),{headers:{'content-type':'text/event-stream'}});},{preconnect:fetch.preconnect});
 const endpoint='https://gateway.example',binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();const model=buildModel({id:'live',name:'live',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,liveDelivery:()=>true,currentBinding:()=>binding,currentModelApi:()=> 'openai-completions',currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:2,delayMs:1})});const output=stream(model,{messages:[{role:'user',content:'hi',timestamp:1}],tools:[]},{fetch:capture}),iterator=output[Symbol.asyncIterator]();let found=false;for(let i=0;i<8;i++){const next=await iterator.next();if(next.done)break;if(next.value.type==='text_delta'){found=true;break;}}expect(found).toBe(true);await iterator.return?.();expect(aborted).toBe(true);expect(calls).toBe(1);
},30000);

test('shared canonical route identities preserve a configured gateway prefix',async()=>{
 for(const [api,suffix] of [['openai-completions','chat/completions'],['openai-responses','responses']] as const){
  const paths:string[]=[];const capture:typeof fetch=Object.assign(async(input:Parameters<typeof fetch>[0])=>{paths.push(new URL(String(input)).pathname);return new Response('{}');},{preconnect:fetch.preconnect});
  const guarded=createSingleDispatchFetch('https://gateway.example/proxy',api,capture,()=>true,'fixture-key');
  await guarded(`https://gateway.example/proxy/v1/${suffix}`,{method:'POST',body:'{}'});
  expect(paths).toEqual([`/proxy/v1/${suffix}`]);
 }
});
