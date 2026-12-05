import {afterAll,expect,test} from 'bun:test';
import {Database} from 'bun:sqlite';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {createPinnedKeyHandlers} from './fixtures/pinned-key-handlers.fixture.ts';
import {readPinnedSource} from './fixtures/pinned-handler.fixture.ts';
import {resolveQualificationSource} from '../scripts/route-source-store.ts';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {canonicalizeJson,getOperation} from '../src/admin/registry.ts';
import {keyTemplateWriteContract,KEY_TEMPLATE_IDENTITIES} from '../src/admin/source-key-templates.ts';
import {createAdminExecutor} from '../src/admin/executor.ts';
import {invokeJsonAdapter} from '../src/admin/adapters.ts';
import {dispatchResult} from '../src/admin/runtime.ts';
import {fixtureRegistry} from './fixtures/admin-qualification.fixture.ts';

const testId='test/key-template-storage-failure.test.ts',observations:Record<string,unknown>={};
const inputPaths=[testId,'test/key-template-storage-failure.test.ts.inputs.json','package.json','bun.lock','scripts/generate-contracts.ts','src/admin/eligibility.ts','src/admin/authorization-policy.ts','provenance/route-sources.json','provenance/derivations/omniroute-3.8.54-startup/manifest.json','test/fixtures/pinned-key-handlers.fixture.ts','test/fixtures/pinned-handler.fixture.ts','test/fixtures/admin-qualification.fixture.ts','src/admin/source-key-templates.ts','src/admin/executor.ts','src/admin/adapters.ts','src/admin/runtime.ts','src/admin/registry.ts','scripts/route-source-store.ts'];
afterAll(()=>{
 if(Object.keys(observations).length!==2)return;
 const record={schemaVersion:1,classification:'research-only-not-qualification',boundary:'Pinned source handlers and synthetic SQLite failure in a disposable file; an independent connection observes committed state. No image or hosted fault is claimed.',testId,inputSha256:Object.fromEntries(inputPaths.map(path=>[path,createHash('sha256').update(readFileSync(path)).digest('hex')])),sourceDerivation:{record:'provenance/derivations/omniroute-3.8.54-startup/manifest.json',sha256:'f2b898a24644ee6f08fb08d06a1246bba31aeaa85577af233aa4097fe1d39f07'},effectiveTreeSha256:'1cbc191d385292ab32db2ff56cfce3cfcefc4843096fd0c531649dcbb429e8e4',routes:{'POST /api/key-templates':KEY_TEMPLATE_IDENTITIES['POST /api/key-templates'],'PATCH /api/key-templates/{id}':KEY_TEMPLATE_IDENTITIES['PATCH /api/key-templates/{id}']},observations};
 const parent=resolve('.agents/state/key-template-failure');mkdirSync(parent,{recursive:true,mode:0o700});writeFileSync(resolve(parent,'observation.json'),`${canonicalizeJson(record)}\n`,{mode:0o600});
});
function openFixture(path:string):Database{
 const source=readFileSync(resolve(resolveQualificationSource(process.cwd()).root,'tests/unit/key-templates-core.test.mjs'),'utf8');
 expect(createHash('sha256').update(source).digest('hex')).toBe('fef51f8347edd1d5383b29dbb401eaf0ec53246db7bbfd6d49e984b067724afe');
 const begin=source.indexOf('  db.exec(`\n  CREATE TABLE api_keys (');const end=source.indexOf('  INSERT INTO provider_connections VALUES',begin);expect(begin).toBeGreaterThanOrEqual(0);expect(end).toBeGreaterThan(begin);
 const db=new Database(path);db.exec('PRAGMA journal_mode=WAL');db.exec(source.slice(begin+'  db.exec(`\n'.length,end));db.exec(readPinnedSource('src/lib/db/migrations/236_key_templates.sql'));return db;
}

test('failed create and revision update roll back after a write and never retry',async()=>{
 const dir=mkdtempSync(resolve(tmpdir(),'key-template-sqlite-fault-')),path=resolve(dir,'disposable.sqlite'),db=openFixture(path),reader=new Database(path,{readonly:true});
 let phase:'create'|'patch'|null=null;const transactions:string[]=[];let atRollback:{writerRows:number;readerRows:number;writerRevision:number;readerRevision:number}|undefined;let backups=0,audits=0;
 const rows=(d:Database)=>d.query('SELECT id,name,revision,policy FROM key_templates ORDER BY id').all() as Array<{id:string;name:string;revision:number;policy:string}>;
 const f=createPinnedKeyHandlers(db,{onBackup:()=>{backups++;},onAudit:()=>{audits++;},onExec:sql=>{if(!phase)return;transactions.push(sql.trim());if(sql.trim()==='ROLLBACK'){const writer=rows(db),other=rows(reader);atRollback={writerRows:writer.length,readerRows:other.length,writerRevision:writer.find(x=>x.name==='fixture-renamed')?.revision??0,readerRevision:other[0]?.revision??0};}}});
 const policy=(f.loadTemplateSource('src/shared/types/keyTemplates.ts').createDefaultKeyTemplatePolicy as ()=>unknown)();
 let requests=0;const statuses:number[]=[],server=Bun.serve({hostname:'127.0.0.1',port:0,async fetch(req){requests++;if(req.headers.get('cookie')!=='auth_token=fixture')return Response.json({error:'unauthorized'},{status:401});const response=await f.templateRequest(req.method as 'POST'|'PATCH',new URL(req.url).pathname,{token:'fixture-manage',body:await req.json()});statuses.push(response.status);expect(response.data).toEqual({error:'Key template operation failed',code:'INTERNAL_ERROR'});expect(JSON.stringify(response.data)).not.toContain('fixture-private-fault');expect(response.headers.get('cache-control')).toBe('no-store');return Response.json(response.data,{status:response.status});}});
 const endpoint=`http://127.0.0.1:${server.port}`,ids=['POST /api/key-templates','PATCH /api/key-templates/{id}'];
 const registry=fixtureRegistry(ids.map(id=>({...getOperation(id)!,...keyTemplateWriteContract(id,operationContractTemplate(id) as never),mediaType:{request:'application/json',response:'application/json'},coverage:{status:'invokable' as const,adapterId:`typed.fixture.${id.startsWith('POST')?'create':'patch'}`,reason:null}})));
 const executor=createAdminExecutor({registry,dispatch:async(request,context)=>{const adapter=registry.require(request.operationId);const response=await invokeJsonAdapter({descriptor:{...adapter.descriptor,adapterId:adapter.adapterId},endpoint:context.auth.endpoint,resolvedPath:request.path,queryParameters:request.queryParameters,body:request.body,...(context.auth.credential?{credential:context.auth.credential}:{})});return dispatchResult(response,adapter.risk);}});
 try{
  const seed=await f.templateRequest('POST','/api/key-templates',{token:'fixture-manage',body:{name:'fixture-existing',policy}});expect(seed.status).toBe(201);const id=(seed.data as any).template.id;expect(backups).toBe(1);expect(audits).toBe(1);const before=rows(reader);expect(before.length).toBe(1);expect(before[0]?.revision).toBe(1);
  db.exec("CREATE TRIGGER fixture_fail_insert AFTER INSERT ON key_templates BEGIN SELECT RAISE(FAIL,'fixture-private-fault'); END");
  db.exec("CREATE TRIGGER fixture_fail_update AFTER UPDATE ON key_templates BEGIN SELECT RAISE(FAIL,'fixture-private-fault'); END");
  executor.setAdminBinding({profileId:'fixture',endpoint},true);executor.bindCredential({profileId:'fixture',endpoint,cookie:'auth_token=fixture'});
  for(const operationId of ids){
   phase=operationId.startsWith('POST')?'create':'patch';atRollback=undefined;transactions.length=0;const requestBefore=requests;
   const input=phase==='create'?{body:{name:'fixture-new',policy}}:{path:{id},body:{revision:1,name:'fixture-renamed'}};
   const plan=await executor.plan(operationId,input);const result=await executor.apply(plan.planId,{confirmed:true});
   expect(result.status).toBe('unknown');expect(JSON.stringify(result)).not.toContain('fixture-private-fault');expect(requests).toBe(requestBefore+1);expect(statuses.at(-1)).toBe(500);
   expect(transactions).toContain('BEGIN IMMEDIATE');expect(transactions).toContain('ROLLBACK');expect(transactions).not.toContain('COMMIT');
   expect(atRollback as unknown).toEqual(phase==='create'?{writerRows:2,readerRows:1,writerRevision:0,readerRevision:1}:{writerRows:1,readerRows:1,writerRevision:2,readerRevision:1});
   expect(rows(reader)).toEqual(before);expect(backups).toBe(1);expect(audits).toBe(1);await expect(executor.apply(plan.planId,{confirmed:true})).rejects.toMatchObject({code:'plan-already-applied'});expect(requests).toBe(requestBefore+1);
   observations[operationId]={injectedAfterWrite:true,begin:'IMMEDIATE',rollback:true,writerSawTentativeChange:true,independentReaderSawPriorState:true,committedStateUnchanged:true,httpStatus:500,responseCode:'INTERNAL_ERROR',diagnosticExcluded:true,clientStatus:'unknown',requests:1,retryDisabled:true,auditBackupNotInvoked:true};
  }
 }finally{executor.shutdown();server.stop(true);f.close();reader.close();db.close();rmSync(dir,{recursive:true,force:true});}
});
