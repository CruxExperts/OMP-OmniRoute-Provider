import { afterAll, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import * as zod from 'zod';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from '../scripts/generate-contracts.ts';
import { getOperation, projectResponse, isSecretOutputField, canonicalizeJson } from '../src/admin/registry.ts';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { usageModelsContract, usageModelsIdentity } from '../src/admin/source-usage-models.ts';
import { createPinnedManagementAuthorization, loadPinnedModule, readPinnedSource } from './fixtures/pinned-handler.fixture.ts';
import { ModelsInboxFixture } from './fixtures/models-inbox.fixture.ts';
import { createAdminExecutor } from '../src/admin/executor.ts';
import { operationRequiresEffectEvidence, operationRequiresIngressEvidence } from '../src/admin/eligibility.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';
const ids=['GET /api/usage/local-summary','GET /api/settings/banked-reset-auto/history','GET /api/models/new'] as const;
const contract=(id:string)=>usageModelsContract(id,operationContractTemplate(id) as never);
const project=(id:string,body:unknown)=>projectResponse({...getOperation(id)!,...contract(id)},body);
const observations=new Map<string,{before:unknown;after:unknown;result:{status:number;body:unknown}}>();
afterAll(async()=>{
 const testId='test/admin-usage-models-candidate.test.ts';
 if(observations.size!==ids.length)return;
 const caseSha256=testCaseSourceHash(testId);
 for(const id of ids){const c=contract(id),binding=operationEvidenceBinding(id,c),artifact=outcomeArtifactPath(id);await mkdir(resolve(artifact,'..'),{recursive:true,mode:0o700});await writeFile(resolve(artifact),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observations.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,c,artifact);}
});

test('candidate contracts are source-bound and retain only reviewed projections',()=>{
 for (const id of ids) {
   const c = contract(id);
   const [sha256, gitBlobSha] = usageModelsIdentity(id)!;
   expect(getOperation(id)?.source).toMatchObject({sha256, gitBlobSha});
   expect(operationRequiresEffectEvidence(id)).toBe(true);
   expect(operationRequiresIngressEvidence(id)).toBe(true);
   expect(c.confirmation.required).toBe(true);
   expect(c.retry.allowed).toBe(false);
   expect(operationEvidenceBinding(id, c).sideEffect).toBe('lifecycle');
   expect(() => operationEvidenceBinding(id, {...c, sideEffect: 'read'})).toThrow();
 }
 const id=ids[0], [sha256,gitBlobSha]=usageModelsIdentity(id)!;
 expect(isSecretOutputField('tokens',42,[],[],{operationId:id,sha256,gitBlobSha})).toBe(false);
 expect(isSecretOutputField('tokens','fixture-private',[],[],{operationId:id,sha256,gitBlobSha})).toBe(true);
 expect(isSecretOutputField('tokens',42,[],[],{operationId:id,sha256:'0'.repeat(64),gitBlobSha})).toBe(true);
 expect(()=>project(id,{source:'retained_local_history',from:'bad',to:'bad',requests:1,tokens:2,activeDays:1})).toThrow();
 expect(()=>project(ids[2],{totalUnseen:0,groups:[{provider:'fixture',models:[{modelId:'model',isFree:true,firstSeenAt:'2026-01-01T00:00:00.000Z'}]}]})).toThrow();
 for(const bad of ['/etc/private','C:\\private','fixture/../private','fixture/model\nname','sk-fixture-secret']) expect(()=>project(ids[2],{totalUnseen:1,groups:[{provider:'fixture',models:[{modelId:bad,isFree:true,firstSeenAt:'2026-01-01T00:00:00.000Z'}]}]})).toThrow();
});

test('executor requires confirmation and does not replay uncertain reads',async()=>{
 for(const id of ids) {
  const registry=fixtureRegistry([{...getOperation(id)!,...contract(id),coverage:{status:'invokable',adapterId:`typed.fixture.${id.replace(/[^a-z]+/g,'.')}`,reason:null}}]);
  let calls=0;const executor=createAdminExecutor({registry,now:()=>1000,dispatch:async()=>{calls++;throw Object.assign(new Error('lost response'),{uncertain:true,code:'network-lost-response'});},readTarget:async()=>{throw Error('unexpected preflight');},reconcile:async()=>({status:'unknown'})});
  try {executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',apiKey:'fixture-manage'});const plan=await executor.plan(id,id===ids[0]?{query:{connectionId:'chatgpt-1'}}:{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);expect((await executor.apply(plan.planId,{confirmed:true})).status).toBe('unknown');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(calls).toBe(1);} finally {executor.shutdown();}
 }
});

test('local usage and banked history use original handlers and report backend errors',async()=>{
 const db=new Database(':memory:');
 const ddl=readPinnedSource('src/lib/db/migrations/001_initial_schema.sql').match(/CREATE TABLE IF NOT EXISTS usage_history \([\s\S]*?\n\);/); if(!ddl) throw Error('missing usage schema'); db.exec(ddl[0]);
 let fail=false, unavailable=false; const guard=createPinnedManagementAuthorization({isDashboardSession:t=>t==='fixture-session',verifyAccessToken:t=>{const scope=/^oma_live_fixture_(read|write|admin)$/.exec(t)?.[1];return scope?{id:'fixture',name:'fixture',scope}:null;},validateApiKey:k=>['fixture-manage','fixture-admin','fixture-unscoped'].includes(k),getApiKeyMetadata:k=>k==='fixture-manage'?{id:'fixture',scopes:['manage']}:k==='fixture-admin'?{id:'fixture',scopes:['admin']}:k==='fixture-unscoped'?{id:'fixture',scopes:[]}:null});
 const local=loadPinnedModule('src/lib/db/connectionLocalUsage.ts',s=>{if(s==='./core.ts')return {getDbInstance:()=>{if(fail) throw Error('private failure');return db;}};throw Error(`unexpected ${s}`);});
 const rows=[{id:7,timestamp:new Date().toISOString(),action:'bankedReset.redeem',target:'private-connection',status:'unknown',details:{provider:'private-provider',reason:'private-reason'}},{id:8,timestamp:new Date(Date.now()-1000).toISOString(),action:'bankedReset.redeem',target:'private-connection',status:'success',details:{}}];
 const audit=loadPinnedModule('src/lib/usage/bankedResetAudit.ts',s=>{if(s==='@/lib/compliance/index')return {getAuditLog:({limit}:{limit:number})=>{if(fail)throw Error('private failure');return unavailable?[]:rows.slice(0,limit);},getAuditLogByActionSince:()=>{if(fail)throw Error('private failure');return unavailable?[]:rows;},logAuditEvent:()=>{throw Error('unexpected write');}};if(s==='@/lib/webhookDispatcher')return {notifyWebhookEvent:()=>{throw Error('unexpected webhook');}};throw Error(`unexpected ${s}`);});
 const modules:Record<string,unknown>={'next/server':{NextResponse:{json:Response.json.bind(Response)}},'zod':zod,'@/lib/api/requireManagementAuth':{requireManagementAuth:guard.requireManagementAuth},'@/lib/db/providers':{getProviderConnectionById:async(id:string)=>id==='chatgpt-1'?{provider:'chatgpt'}:id==='other'?{provider:'other'}:null},'@/lib/db/connectionLocalUsage':local,'@/lib/usage/bankedResetAudit':audit,'@omniroute/open-sse/utils/error':{errorResponse:(status:number,message:string)=>Response.json({error:{message}},{status})},'@omniroute/open-sse/utils/error.ts':{buildErrorBody:(_status:number,message:string)=>({error:{message}}),sanitizeErrorMessage:()=> 'safe'}};
 const handlers=ids.slice(0,2).map(id=>loadPinnedModule(`src/app${id.slice(4)}/route.ts`,s=>{if(Object.hasOwn(modules,s))return modules[s];throw Error(`unexpected ${s}`);}).GET as (request:Request)=>Promise<Response>);
 const send=(i:number,query:string,key='fixture-manage')=>guard.dispatch(new Request(`http://fixture.invalid${ids[i]!.slice(4)}${query}`,{headers:{authorization:`Bearer ${key}`}}),{centralAuthRequired:true,handlerAuthRequired:true},handlers[i]!);
 try {
  for(const key of ['fixture-manage','fixture-admin','oma_live_fixture_read','oma_live_fixture_write','oma_live_fixture_admin']) {expect((await send(1,'',key)).status).toBe(200);}expect((await send(1,'','fixture-unscoped')).status).toBe(403);expect((await send(0,'','invalid')).status).toBe(403);expect((await send(0,'')).status).toBe(400);expect((await send(0,'?connectionId=other')).status).toBe(404);expect((await send(0,'?connectionId=missing')).status).toBe(404);
  const empty=await send(0,'?connectionId=chatgpt-1');expect(empty.status).toBe(200);const emptyBody=await empty.json();expect(project(ids[0],emptyBody)).toMatchObject({source:'retained_local_history',requests:0,tokens:0,activeDays:0});
  const insert=db.prepare('INSERT INTO usage_history (timestamp,provider,connection_id,tokens_input,tokens_output) VALUES (?,?,?,?,?)');insert.run(new Date().toISOString(),'chatgpt','chatgpt-1',7,5);insert.run(new Date().toISOString(),'chatgpt','other',99,99);
  const summary=await (await send(0,'?connectionId=chatgpt-1')).json();const usageView=project(ids[0],summary);expect(usageView).toMatchObject({requests:1,tokens:12,activeDays:1});{const value=usageView as {from:string;to:string;requests:number;tokens:number;activeDays:number};const start=Date.parse(value.from),end=Date.parse(value.to);expect(value.from.endsWith('T00:00:00.000Z')).toBe(true);expect(end-start).toBeGreaterThanOrEqual(29*86400000);expect(end-start).toBeLessThan(30*86400000);observations.set(ids[0],{before:{rows:2},after:{rows:2},result:{status:200,body:{source:'retained_local_history',windowStartUtcMidnight:true,calendarDays:30,requests:value.requests,tokens:value.tokens,activeDays:value.activeDays}}});};
  expect((await send(1,'?limit=0')).status).toBe(400);const history=await (await send(1,'?limit=2')).json();const view=project(ids[1],history);expect(view).toMatchObject({counts24h:{success:1,failed:0,dryRun:0},entries:[{status:'unknown'},{status:'success'}]});const entries=(view as {entries:Array<{timestamp:string}>}).entries;expect(Date.parse(entries[0]!.timestamp)).toBeGreaterThan(Date.parse(entries[1]!.timestamp));expect(JSON.stringify(view)).not.toContain('private-');observations.set(ids[1],{before:{rows:2},after:{rows:2},result:{status:200,body:{availability:'unknown',counts24h:{success:1,failed:0,dryRun:0},entries:[{status:'unknown',timestampValid:true},{status:'success',timestampValid:true}],newestFirst:true}}});
  unavailable=true;expect(project(ids[1],await (await send(1,'')).json())).toEqual({availability:'unknown',counts24h:{success:0,failed:0,dryRun:0},entries:[]});unavailable=false;
  fail=true;expect((await send(0,'?connectionId=chatgpt-1')).status).toBe(500);expect((await send(1,'')).status).toBe(500);
 } finally { db.close(); }
});

test('inbox exposes bounded provider and model identities without extra fields',async()=>{
 const f=new ModelsInboxFixture();try {for(const key of ['fixture-manage','fixture-admin','oma_live_fixture_read','oma_live_fixture_write','oma_live_fixture_admin']) expect((await f.request('/api/models/new',{headers:{authorization:`Bearer ${key}`}})).status).toBe(200);expect((await f.request('/api/models/new',{headers:{authorization:'Bearer fixture-unscoped'}})).status).toBe(403);f.insert('fixture-provider','vendor/model',new Date().toISOString(),true); const before=f.rows().length;const result=await f.request('/api/models/new',{headers:{authorization:'Bearer fixture-manage'}});expect(result.status).toBe(200);const view=project(ids[2],await result.json());expect(view).toMatchObject({totalUnseen:1,returnedModels:1,freeModels:1,providerGroups:1,groups:[{provider:'fixture-provider',models:[{modelId:'vendor/model',isFree:true}]}]});expect(JSON.stringify(view)).not.toContain('providerName');const after=f.rows().length;expect(after).toBe(before);observations.set(ids[2],{before:{rows:before},after:{rows:after},result:{status:200,body:{totalUnseen:1,returnedModels:1,freeModels:1,providerGroups:1}}});}finally{f.close();}
});
