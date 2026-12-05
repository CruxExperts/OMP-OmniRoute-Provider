import {afterAll,expect,test} from 'bun:test';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {buildModel} from '@oh-my-pi/pi-catalog/build';
// Include the registered provider and its transitive runtime in the direct test closure.
import '../src/index.ts';
import {createBoundInferenceStream,OMNIROUTE_GUARDED_API} from '../src/inference.ts';
import {PROVIDER_INFERENCE_ROUTES,type VscodeInferenceAlias} from '../src/inference-routes.ts';
import {providerInferenceContract} from '../src/admin/source-provider-inference-contract.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash} from '../scripts/generate-contracts.ts';

const completed=new Set<string>();
const item={id:'msg-fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'fixture reply',annotations:[]}]};
const responses=[{type:'response.created',response:{id:'resp-fixture',status:'in_progress'}},{type:'response.output_item.added',output_index:0,item:{...item,content:[]}},{type:'response.content_part.added',item_id:item.id,output_index:0,content_index:0,part:{type:'output_text',text:'',annotations:[]}},{type:'response.output_text.delta',item_id:item.id,output_index:0,content_index:0,delta:'fixture reply'},{type:'response.output_item.done',output_index:0,item},{type:'response.completed',response:{id:'resp-fixture',status:'completed',output:[item],usage:{input_tokens:1,output_tokens:1,total_tokens:2}}}];
const chat=(delta:object,finish:string|null=null)=>`data: ${JSON.stringify({id:'chatcmpl-fixture',object:'chat.completion.chunk',created:1,model:'fixture-model',choices:[{index:0,delta,finish_reason:finish}]})}\n\n`;

test.each([...PROVIDER_INFERENCE_ROUTES])('$operationId executes through the guarded provider',async route=>{
  let calls=0;const server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(request){calls++;expect(request.method).toBe('POST');expect(new URL(request.url).pathname).toBe(route.requestPath);expect(request.headers.get('authorization')).toBe('Bearer fixture-inference-key');const body=await request.json() as Record<string,unknown>;expect(body.stream).toBe(true);const text=route.protocol==='openai-responses'?responses.map(event=>`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(''):chat({content:'fixture reply'})+chat({},'stop')+'data: [DONE]\n\n';return new Response(text,{headers:{'content-type':'text/event-stream'}});}});
  try{
    const endpoint=server.url.origin,binding={endpoint,credential:'fixture-inference-key',generation:1},generation=new AbortController();
    const model=buildModel({id:'fixture-model',name:'fixture-model',api:OMNIROUTE_GUARDED_API,provider:'omniroute',baseUrl:`${endpoint}/v1`,reasoning:false,input:['text'],contextWindow:4096,maxTokens:512,cost:{input:0,output:0,cacheRead:0,cacheWrite:0}});
    const stream=createBoundInferenceStream({expectedEndpoint:endpoint,expectedGeneration:1,vscodeAlias:()=>route.selector==='canonical'?undefined:route.operationId as VscodeInferenceAlias,currentBinding:()=>binding,currentModelApi:()=>route.protocol,currentSignal:()=>generation.signal,stopped:()=>false,reconnectSettings:()=>({maxAttempts:1,delayMs:1})});
    const output=await stream(model,{messages:[{role:'user',content:'fixture prompt',timestamp:1}],tools:[]}).result();expect(output.stopReason).toBe('stop');expect(output.content).toContainEqual(expect.objectContaining({type:'text',text:'fixture reply'}));expect(calls).toBe(1);expect(JSON.stringify(output)).not.toContain(binding.credential);completed.add(route.operationId);
  }finally{server.stop(true);}
},30000);

afterAll(()=>{
  if(completed.size!==PROVIDER_INFERENCE_ROUTES.length)return;
  const testId='test/provider-inference-candidates.test.ts',caseSha256=testCaseSourceHash(testId);
  for(const route of PROVIDER_INFERENCE_ROUTES){
    const contract=providerInferenceContract(route.operationId,operationContractTemplate(route.operationId) as unknown as OperationSourceContract),binding=operationEvidenceBinding(route.operationId,contract),artifact=outcomeArtifactPath(route.operationId);
    const observation={before:{providerCalls:0},after:{providerCalls:1},result:{status:200,body:{text:'fixture reply'}}};
    mkdirSync(resolve(artifact,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(artifact),canonicalizeJson({operationId:route.operationId,testId,caseSha256,binding,observation})+'\n',{mode:0o600});testOutcomeHash(route.operationId,testId,caseSha256,binding,contract,artifact);
  }
});
