import { afterAll,expect,test } from 'bun:test';
import { mkdir,writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createPinnedKeyHandlers } from './fixtures/pinned-key-handlers.fixture.ts';
import { keyTemplateDatabase } from './fixtures/key-template-database.fixture.ts';
import { keyTemplateReadContract, keyTemplateWriteContract, observeKeyTemplateWrite } from '../src/admin/source-key-templates.ts';
import { operationContractTemplate, operationEvidenceBinding, outcomeArtifactPath, testCaseSourceHash, testOutcomeHash } from '../scripts/generate-contracts.ts';
import { canonicalizeJson, getOperation, projectResponse } from '../src/admin/registry.ts';
import { createAdminExecutor } from '../src/admin/executor.ts';
import { fixtureRegistry } from './fixtures/admin-qualification.fixture.ts';
const readContract=(id:string)=>keyTemplateReadContract(id,operationContractTemplate(id) as never);
const project=(id:string,value:unknown)=>projectResponse({...getOperation(id)!,...readContract(id)},value);
const observed=new Map<string,{before:unknown;after:unknown;result:{status:number;body:unknown}}>();
afterAll(async()=>{const ids=['GET /api/key-templates','GET /api/key-templates/{id}','GET /api/keys/{id}/template-policy','POST /api/key-templates','PATCH /api/key-templates/{id}','DELETE /api/key-templates/{id}'];if(observed.size!==ids.length)return;const testId='test/admin-key-templates-direct.test.ts',caseSha256=testCaseSourceHash(testId);for(const id of ids){const contract=id.startsWith('GET ')?readContract(id):keyTemplateWriteContract(id,operationContractTemplate(id) as never),binding=operationEvidenceBinding(id,contract),path=outcomeArtifactPath(id);await mkdir(resolve(path,'..'),{recursive:true,mode:0o700});await writeFile(resolve(path),`${canonicalizeJson({operationId:id,testId,caseSha256,binding,observation:observed.get(id)})}\n`,{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,contract,path);}});

test('original template handlers retain revision, missing references, and post-write effects',async()=>{
 const db=keyTemplateDatabase();let backups=0;const audits:unknown[]=[];
 const f=createPinnedKeyHandlers(db,{onBackup:()=>{backups++;},onAudit:e=>audits.push(e)});const token='fixture-manage';
 try {
  const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();
  const req=(method:'GET'|'POST'|'PATCH'|'DELETE',path:string,body?:unknown)=>f.templateRequest(method,path,{token,body});
  expect((await f.templateRequest('GET','/api/key-templates')).status).toBe(401);
  expect((await req('GET','/api/key-templates')).data).toEqual({templates:[],unreadable:[]});
  const created=await req('POST','/api/key-templates',{name:'fixture-template',policy});expect(created.status).toBe(201);const template=(created.data as any).template;expect(template.revision).toBe(1);expect(backups).toBe(1);observed.set('POST /api/key-templates',{before:{rows:0},after:{rows:1},result:{status:201,body:{revision:1,backupCompletion:'unknown'}}});
  const id=template.id;const countTemplates=()=>Number((db.query('SELECT count(*) AS n FROM key_templates').get() as {n:number}).n);const beforeItem=countTemplates();const item=await req('GET',`/api/key-templates/${id}`);const afterItem=countTemplates();expect(item.status).toBe(200);
  expect(observeKeyTemplateWrite({operationId:'POST /api/key-templates',requestBody:{name:'fixture-template',policy},writeStatus:created.status,writeBody:created.data,before:[],readStatus:item.status,readBody:item.data})).toBe('observed');
  expect(project('GET /api/key-templates/{id}',item.data)).toMatchObject({template:{id,name:'fixture-template',revision:1,policy:{key:{modelAccessMode:'all',isActive:true},related:{tokenLimits:[]}}},referenceIssues:[]});
  const beforeList=countTemplates();const listed=await req('GET','/api/key-templates');const afterList=countTemplates();expect(project('GET /api/key-templates',listed.data)).toMatchObject({templates:[{id,revision:1}],unreadable:[]});
  observed.set('GET /api/key-templates',{before:{rows:beforeList},after:{rows:afterList},result:{status:200,body:{templates:1,unreadable:0}}});
  observed.set('GET /api/key-templates/{id}',{before:{rows:beforeItem},after:{rows:afterItem},result:{status:200,body:{revision:template.revision,referenceIssues:0,modelAccessMode:template.policy.key.modelAccessMode}}});
  const patched=await req('PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-renamed'});expect(patched.status).toBe(200);expect((patched.data as any).template.revision).toBe(2);const updatedRead=await req('GET',`/api/key-templates/${id}`);expect(observeKeyTemplateWrite({operationId:'PATCH /api/key-templates/{id}',targetId:id,requestBody:{revision:1,name:'fixture-renamed'},writeStatus:patched.status,writeBody:patched.data,before:item.data,readStatus:updatedRead.status,readBody:updatedRead.data})).toBe('observed');observed.set('PATCH /api/key-templates/{id}',{before:{revision:1},after:{revision:2},result:{status:200,body:{revision:2,backupCompletion:'unknown'}}});
  const conflict=await req('PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-stale'});expect(conflict.status).toBe(409);expect((conflict.data as any).code).toBe('REVISION_CONFLICT');const conflictRead=await req('GET',`/api/key-templates/${id}`);expect(observeKeyTemplateWrite({operationId:'PATCH /api/key-templates/{id}',targetId:id,requestBody:{revision:1,name:'fixture-stale'},writeStatus:conflict.status,writeBody:conflict.data,before:updatedRead.data,readStatus:conflictRead.status,readBody:conflictRead.data})).toBe('conflict-observed');expect(backups).toBe(2);
  const del=await req('DELETE',`/api/key-templates/${id}`);expect(del.status).toBe(200);observed.set('DELETE /api/key-templates/{id}',{before:{rows:1},after:{rows:0},result:{status:200,body:{deleted:true,backupCompletion:'unknown'}}});const deletedRead=await req('GET',`/api/key-templates/${id}`);expect(deletedRead.status).toBe(404);expect(observeKeyTemplateWrite({operationId:'DELETE /api/key-templates/{id}',targetId:id,writeStatus:del.status,writeBody:del.data,before:conflictRead.data,readStatus:deletedRead.status,readBody:deletedRead.data})).toBe('observed');expect(backups).toBe(3);expect(audits.length).toBe(3);
  expect((await req('GET','/api/keys/missing/template-policy')).status).toBe(404);
 }finally{f.close();db.close();}
});

test('original key preview exposes warnings and unresolved references without secrets',async()=>{
 const db=keyTemplateDatabase(), statements:string[]=[];const f=createPinnedKeyHandlers(db,{onExec:sql=>statements.push(sql.trim())});const ghost='11111111-1111-4111-8111-111111111111';
 try {
  db.prepare(`INSERT INTO api_keys (id,name,key,created_at,revoked_at,is_active,allowed_connections) VALUES (?,?,?,?,?,?,?)`).run('fixture-id','fixture-label','fixture-fake-key','2025-01-01T00:00:00.000Z','2025-01-02T00:00:00.000Z',0,JSON.stringify([ghost]));
  db.prepare('INSERT INTO api_key_token_limits (id,api_key_id,scope_type,scope_value,token_limit,reset_interval,enabled) VALUES (?,?,?,?,?,?,?)').run('fixture-limit','fixture-id','global','',5000,'daily',1);
  const countKeys=()=>Number((db.query('SELECT count(*) AS n FROM api_keys').get() as {n:number}).n);const beforePreview=countKeys();const result=await f.templateRequest('GET','/api/keys/fixture-id/template-policy',{token:'fixture-manage'});const afterPreview=countKeys();expect(result.status).toBe(200);const data=result.data as any;
  expect(statements).toContain('BEGIN DEFERRED');expect(statements).toContain('COMMIT');
  expect(project('GET /api/keys/{id}/template-policy',data)).toMatchObject({policy:{related:{tokenLimits:[{scopeType:'global',scopeValue:'',tokenLimit:5000}]}},warnings:[{code:'KEY_REVOKED',requiresAcknowledgement:true},{code:'KEY_DISABLED',requiresAcknowledgement:true}],referenceIssues:[{code:'CONNECTION_NOT_FOUND'}]});
  expect(data.warnings.map((x:any)=>x.code)).toContain('KEY_REVOKED');expect(data.warnings.map((x:any)=>x.code)).toContain('KEY_DISABLED');
  expect(data.referenceIssues.some((x:any)=>x.code==='CONNECTION_NOT_FOUND')).toBe(true);
  observed.set('GET /api/keys/{id}/template-policy',{before:{keys:beforePreview},after:{keys:afterPreview},result:{status:200,body:{warningCodes:data.warnings.map((x:any)=>x.code).sort(),referenceIssueCodes:data.referenceIssues.map((x:any)=>x.code).sort(),privateFieldsExcluded:true}}});
  expect(JSON.stringify(data)).not.toContain('fixture-fake-key');expect(JSON.stringify(data)).not.toContain('fixture-label');
  expect(result.headers.get('cache-control')).toBe('no-store');
  const denied=await f.templateRequest('POST','/api/key-templates',{token:'fixture-manage',body:{name:'fixture-captured',fromKeyId:'fixture-id'}});
  expect(denied.status).toBe(409);expect((denied.data as any).code).toBe('ACKNOWLEDGEMENT_REQUIRED');
  expect((db.query('SELECT count(*) AS n FROM key_templates').get() as {n:number}).n).toBe(0);
  const acknowledge=data.warnings.filter((x:any)=>x.requiresAcknowledgement).map((x:any)=>x.code);
  const accepted=await f.templateRequest('POST','/api/key-templates',{token:'fixture-manage',body:{name:'fixture-captured',fromKeyId:'fixture-id',acknowledge}});
  expect(accepted.status).toBe(201);expect(JSON.stringify(accepted.data)).not.toContain('fixture-fake-key');
 }finally{f.close();db.close();}
});

test('read contracts are pinned and reject altered semantics',()=>{
 for(const id of ['GET /api/key-templates','GET /api/key-templates/{id}','GET /api/keys/{id}/template-policy']){
  const c=readContract(id);expect(c.confirmation.required).toBe(true);expect(c.retry.allowed).toBe(false);expect(operationEvidenceBinding(id,c).sideEffect).toBe('lifecycle');expect(()=>operationEvidenceBinding(id,{...c,sideEffect:'read'})).toThrow();
 }
});

test('template reads require confirmation and never replay a lost result',async()=>{
 for(const id of ['GET /api/key-templates','GET /api/key-templates/{id}','GET /api/keys/{id}/template-policy']){
  const registry=fixtureRegistry([{...getOperation(id)!,...readContract(id),coverage:{status:'invokable',adapterId:`typed.fixture.${id.replace(/[^a-z]+/g,'.')}`,reason:null}}]);
  let calls=0;const executor=createAdminExecutor({registry,now:()=>1000,dispatch:async()=>{calls++;throw Object.assign(new Error('lost response'),{uncertain:true,code:'network-lost-response'});},readTarget:async()=>{throw Error('unexpected preflight');},reconcile:async()=>({status:'unknown'})});
  try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});const plan=await executor.plan(id,id.includes('{id}')?{path:{id:'fixture-id'}}:{});expect((await executor.apply(plan.planId,{confirmed:false})).status).toBe('denied');expect(calls).toBe(0);expect((await executor.apply(plan.planId,{confirmed:true})).status).toBe('unknown');await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(calls).toBe(1);}finally{executor.shutdown();}
 }
});

test('write candidates confirm once and keep a lost response unknown',async()=>{
 const db=keyTemplateDatabase(), f=createPinnedKeyHandlers(db);
 const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();
 try {for(const id of ['POST /api/key-templates','PATCH /api/key-templates/{id}']){
  const contract=keyTemplateWriteContract(id,operationContractTemplate(id) as never);expect(contract.confirmation.required).toBe(true);expect(contract.retry.allowed).toBe(false);expect(contract.mutationSafety?.reconciliation.kind).toBe('unknown');
  // Synthetic ordinary reader exercises the adapter; the real lifecycle GET remains held.
  const readId='GET /api/key-templates/{id}',read={...getOperation(readId)!,...readContract(readId),sideEffect:'read' as const,confirmation:{required:false,reason:''},coverage:{status:'invokable' as const,adapterId:'typed.fixture.template-read',reason:null}};
  const write={...getOperation(id)!,...contract,coverage:{status:'invokable' as const,adapterId:`typed.fixture.${id.replace(/[^a-z]+/g,'.')}`,reason:null}};
  const registry=fixtureRegistry([read,write]);let calls=0,reads=0;
  const snapshot={kind:'resource',entries:[{identity:{id:'fixture-id'},state:{revision:1,name:'fixture',policy}}]};
  const executor=createAdminExecutor({registry,readTarget:async()=>{reads++;return {snapshot,digest:createHash('sha256').update(canonicalizeJson(snapshot)).digest('hex')};},dispatch:async()=>{calls++;throw Error('lost acknowledgement');}});
  try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});const input=id.startsWith('POST')?{body:{name:'fixture',policy}}:id.startsWith('PATCH')?{path:{id:'fixture-id'},body:{revision:1,name:'fixture'}}:{path:{id:'fixture-id'}};const plan=await executor.plan(id,input);const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(calls).toBe(1);expect(reads).toBe(0);}finally{executor.shutdown();}
 }
 expect(keyTemplateWriteContract('DELETE /api/key-templates/{id}',operationContractTemplate('DELETE /api/key-templates/{id}') as never).mutationSafety?.preflight.kind).toBe('unavailable');
 }finally{f.close();db.close();}
});

test('preview failures expose only reviewed diagnostic codes through the executor',async()=>{
 const id='GET /api/keys/{id}/template-policy',registry=fixtureRegistry([{...getOperation(id)!,...readContract(id),coverage:{status:'invokable',adapterId:'typed.fixture.template-preview',reason:null}}]);
 const executor=createAdminExecutor({registry,dispatch:async()=>({kind:'response',status:422,body:{code:'SOURCE_POLICY_UNREADABLE',error:'private-error',issues:[{path:'key.allowedModels.0',code:'UNREADABLE_SOURCE_FIELD',blocking:true,message:'private-detail',value:'private-value'}],warnings:[{code:'KEY_REVOKED',requiresAcknowledgement:true,message:'private-warning'}]}}),readTarget:async()=>{throw Error('unexpected');},reconcile:async()=>({status:'unknown'})});
 try {executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});const plan=await executor.plan(id,{path:{id:'fixture-id'}});const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toEqual({code:'SOURCE_POLICY_UNREADABLE',issues:[{path:'key.allowedModels.0',code:'UNREADABLE_SOURCE_FIELD',blocking:true}],warnings:[{code:'KEY_REVOKED',requiresAcknowledgement:true}]});expect(JSON.stringify(result.output)).not.toContain('private-');}finally{executor.shutdown();}
});

test('unreadable stored templates remain visible and deletable',async()=>{
 const db=keyTemplateDatabase();const f=createPinnedKeyHandlers(db);const token='fixture-manage';
 try {db.prepare('INSERT INTO key_templates(id,name,revision,schema_version,policy,created_at,updated_at) VALUES (?,?,?,?,?,?,?)').run('fixture-corrupt','fixture-name',3,1,'{','2026-01-01','2026-01-01');
  const list=await f.templateRequest('GET','/api/key-templates',{token});expect(list.status).toBe(200);expect((list.data as any).unreadable).toMatchObject([{id:'fixture-corrupt',revision:3,code:'VALIDATION_FAILED'}]);
  const item=await f.templateRequest('GET','/api/key-templates/fixture-corrupt',{token});expect(item.status).toBe(422);expect((item.data as any).code).toBe('VALIDATION_FAILED');
  expect((await f.templateRequest('DELETE','/api/key-templates/fixture-corrupt',{token})).status).toBe(200);
 }finally{f.close();db.close();}
});

test('successful create only establishes backup was requested, not that one completed',async()=>{
 const db=keyTemplateDatabase();let backups=0;const f=createPinnedKeyHandlers(db,{onBackup:()=>{backups++;}});
 try {const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();
  const response=await f.templateRequest('POST','/api/key-templates',{token:'fixture-manage',body:{name:'fixture-ambiguous',policy}});
  expect(response.status).toBe(201);expect((response.data as any).template.revision).toBe(1);expect(backups).toBe(1);
  expect((db.query('SELECT count(*) AS n FROM key_templates').get() as {n:number}).n).toBe(1);
 }finally{f.close();db.close();}
});

test('management-scoped policies require credentials even when regular authentication is disabled',async()=>{
 const db=keyTemplateDatabase();const f=createPinnedKeyHandlers(db);
 try {const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();policy.key.scopes=['manage'];
  const denied=await f.templateRequest('POST','/api/key-templates',{authRequired:false,body:{name:'fixture-admin-scope',policy}});expect(denied.status).toBe(401);
  expect((db.query('SELECT count(*) AS n FROM key_templates').get() as {n:number}).n).toBe(0);
 }finally{f.close();db.close();}
});


test('executor retains revision conflict as a redacted unknown outcome',async()=>{
 const id='PATCH /api/key-templates/{id}',contract=keyTemplateWriteContract(id,operationContractTemplate(id) as never);
 const registry=fixtureRegistry([{...getOperation(id)!,...contract,coverage:{status:'invokable',adapterId:'typed.fixture.template-conflict',reason:null}}]);let calls=0;
 const executor=createAdminExecutor({registry,dispatch:async()=>{calls++;return {kind:'response',status:409,body:{code:'REVISION_CONFLICT',currentRevision:2,message:'private-message'}};}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});const plan=await executor.plan(id,{path:{id:'fixture-id'},body:{revision:1,name:'fixture'}});const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toEqual({code:'REVISION_CONFLICT'});expect(JSON.stringify(result.output)).not.toContain('private');expect(calls).toBe(1);}finally{executor.shutdown();}
});

test('executor projects an acknowledged direct create without claiming backup completion',async()=>{
 const db=keyTemplateDatabase(),f=createPinnedKeyHandlers(db),id='POST /api/key-templates';let calls=0;
 const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();
 const contract=keyTemplateWriteContract(id,operationContractTemplate(id) as never);
 const registry=fixtureRegistry([{...getOperation(id)!,...contract,coverage:{status:'invokable',adapterId:'typed.fixture.template-create',reason:null}}]);
 const executor=createAdminExecutor({registry,dispatch:async request=>{calls++;const response=await f.templateRequest('POST',request.path,{token:'fixture-manage',body:request.body});return {kind:'response',status:response.status,body:response.data};}});
 try {executor.setAdminBinding({profileId:'fixture',endpoint:'http://127.0.0.1:3190'},true);executor.bindCredential({profileId:'fixture',endpoint:'http://127.0.0.1:3190',cookie:'auth_token=fixture'});const plan=await executor.plan(id,{body:{name:'fixture-create',policy}});const result=await executor.apply(plan.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toMatchObject({template:{name:'fixture-create',revision:1}});expect(JSON.stringify(result.output)).not.toContain('private-description');expect(calls).toBe(1);}finally{executor.shutdown();f.close();db.close();}
});

test('normal HTTP adapter enforces the observed create and revision-checked patch variants',async()=>{
 const {invokeJsonAdapter}=await import('../src/admin/adapters.ts');const {dispatchResult}=await import('../src/admin/runtime.ts');
 const db=keyTemplateDatabase(),f=createPinnedKeyHandlers(db),policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>any)();let requests=0;
 const server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(req){requests++;if(req.headers.get('cookie')!=='auth_token=fixture')return Response.json({error:'unauthorized'},{status:401});const url=new URL(req.url),method=req.method as 'POST'|'PATCH';const response=await f.templateRequest(method,url.pathname,{token:'fixture-manage',body:await req.json()});return Response.json(response.data,{status:response.status});}});
 const endpoint=`http://127.0.0.1:${server.port}`;const ids=['POST /api/key-templates','PATCH /api/key-templates/{id}'];
 const registry=fixtureRegistry(ids.map(id=>({...getOperation(id)!,...keyTemplateWriteContract(id,operationContractTemplate(id) as never),mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:`typed.fixture.${id.startsWith('POST')?'create':'patch'}`,reason:null}})));
 const executor=createAdminExecutor({registry,dispatch:async(request,context)=>{const adapter=registry.require(request.operationId),response=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,body:request.body,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(response,adapter.risk);}});
 try{executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});
  await expect(executor.plan(ids[0]!,{body:{name:'unsafe',fromKeyId:'fixture-id'}})).rejects.toThrow();expect(requests).toBe(0);
  const create=await executor.plan(ids[0]!,{body:{name:'fixture-create',policy}});expect((await executor.apply(create.planId,{confirmed:false})).status).toBe('denied');expect(requests).toBe(0);
  const created=await executor.apply(create.planId,{confirmed:true});expect(created.status).toBe('unknown');const id=(created.output as any).template.id;expect(typeof id).toBe('string');expect(requests).toBe(1);
  await expect(executor.plan(ids[1]!,{path:{id},body:{revision:1,policy}})).rejects.toThrow();await expect(executor.plan(ids[1]!,{path:{id},body:{name:'missing-revision'}})).rejects.toThrow();expect(requests).toBe(1);
  const patch=await executor.plan(ids[1]!,{path:{id},body:{revision:1,name:'fixture-updated'}});const result=await executor.apply(patch.planId,{confirmed:true});expect(result.status).toBe('unknown');expect(result.output).toMatchObject({template:{id,revision:2,name:'fixture-updated'}});expect(requests).toBe(2);
  const stale=await executor.plan(ids[1]!,{path:{id},body:{revision:1,name:'fixture-stale'}});const conflict=await executor.apply(stale.planId,{confirmed:true});expect(conflict.status).toBe('unknown');expect(conflict.output).toEqual({code:'REVISION_CONFLICT'});expect(requests).toBe(3);
 }finally{executor.shutdown();server.stop(true);f.close();db.close();}
});
