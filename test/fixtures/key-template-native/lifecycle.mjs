// Original template handlers and native core; disposable SQLite, no raw key creation.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];
if(!['cold','warm'].includes(phase)||process.cwd()!=='/work/app'||process.env.INGRESS_APPROVED_SANDBOX!=='1'||process.env.DATA_DIR!=='/work/key-template-native')throw Error('invalid native template isolation');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const collection=await import('../../app/api/key-templates/route.ts'),item=await import('../../app/api/key-templates/[id]/route.ts'),preview=await import('../../app/api/keys/[id]/template-policy/route.ts');
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
const defaults=await import('../../shared/types/keyTemplates.ts');const auth={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const call=async(fn,method,url,body,id)=>{const headers={...auth,...(body===undefined?{}:{'content-type':'application/json'})};const req=new Request(`http://fixture.invalid${url}`,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});const response=await fn(req,{params:Promise.resolve({id})});return {status:response.status,body:await response.json()};};
try {
 if(phase==='cold'){
  assert.equal((await call(collection.GET,'GET','/api/key-templates')).body.templates.length,0);
  // Apply the same lazy schema additions used by the upstream API-key store.
  const { ensureApiKeyFallbackColumns } = await import('./apiKeyColumnFallbacks.ts');
  ensureApiKeyFallbackColumns(db);
  const now=new Date().toISOString();db.prepare('INSERT INTO api_keys (id,name,key,created_at,revoked_at,is_active) VALUES (?,?,?,?,?,?)').run('fixture-key-id','fixture-name','fixture-key-value',now,now,0);
  const captured=await call(preview.GET,'GET','/api/keys/fixture-key-id/template-policy',undefined,'fixture-key-id');assert.equal(captured.status,200);assert.ok(captured.body.warnings.some(x=>x.code==='KEY_REVOKED'));assert.ok(captured.body.warnings.some(x=>x.code==='KEY_DISABLED'));
  const blocked=await call(collection.POST,'POST','/api/key-templates',{name:'fixture-template',fromKeyId:'fixture-key-id'});assert.equal(blocked.status,409);assert.equal(blocked.body.code,'ACKNOWLEDGEMENT_REQUIRED');
  const acknowledge=captured.body.warnings.filter(x=>x.requiresAcknowledgement).map(x=>x.code);const created=await call(collection.POST,'POST','/api/key-templates',{name:'fixture-template',fromKeyId:'fixture-key-id',acknowledge});assert.equal(created.status,201);assert.equal(created.body.template.revision,1);
  const id=created.body.template.id;const patched=await call(item.PATCH,'PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-updated'},id);assert.equal(patched.status,200);assert.equal(patched.body.template.revision,2);
  const stale=await call(item.PATCH,'PATCH',`/api/key-templates/${id}`,{revision:1,name:'fixture-stale'},id);assert.equal(stale.status,409);assert.equal(stale.body.code,'REVISION_CONFLICT');
  const separate=await call(collection.POST,'POST','/api/key-templates',{name:'fixture-delete',policy:defaults.createDefaultKeyTemplatePolicy()});assert.equal(separate.status,201);const other=separate.body.template.id;assert.equal((await call(item.DELETE,'DELETE',`/api/key-templates/${other}`,undefined,other)).status,200);
 }
 const rows=(await call(collection.GET,'GET','/api/key-templates')).body.templates;assert.equal(rows.length,1);assert.equal(rows[0].revision,2);const read=await call(item.GET,'GET',`/api/key-templates/${rows[0].id}`,undefined,rows[0].id);assert.equal(read.status,200);assert.equal(read.body.template.revision,2);
 const snap=await call(preview.GET,'GET','/api/keys/fixture-key-id/template-policy',undefined,'fixture-key-id');assert.equal(snap.status,200);assert.ok(!JSON.stringify(snap.body).includes('fixture-key-value'));
 const count=db.prepare('SELECT count(*) AS n FROM key_templates').get().n;assert.equal(count,1);
 const projection={phase,beforeImport,afterImport,driver:db.driver,templateCount:count,revision:2,previewStatus:200,warningCodes:snap.body.warnings.map(x=>x.code).sort(),secretExcluded:true,unreplayed:true,backupCompletion:'unknown'};
 await writeFile(`/work/key-template-native-${phase}.json`,JSON.stringify(projection)+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
