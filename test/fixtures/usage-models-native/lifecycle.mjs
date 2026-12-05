// Original handlers and core, disposable native SQLite. No HTTP ingress claim.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];
if (!['cold','warm'].includes(phase) || process.cwd()!=='/work/app' || process.env.INGRESS_APPROVED_SANDBOX!=='1' || process.env.DATA_DIR!=='/work/usage-models-direct') throw Error('invalid native isolation');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));
if (beforeImport !== (phase==='warm')) throw Error('unexpected native phase');
const local=await import('../../app/api/usage/local-summary/route.ts');
const history=await import('../../app/api/settings/banked-reset-auto/history/route.ts');
const inbox=await import('../../app/api/models/new/route.ts');
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));
const core=await import('./core.ts'); await core.ensureDbInitialized(); const db=core.getDbInstance();
if(db.driver!=='node:sqlite') throw Error('unexpected SQLite driver');
const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const read=async(handler,url,status)=>{const r=await handler(new Request(`http://fixture.invalid${url}`,{headers}));assert.equal(r.status,status);return await r.json();};
try {
 await read(local.GET,'/api/usage/local-summary',400);
 await read(local.GET,'/api/usage/local-summary?connectionId=missing',404);
 await read(history.GET,'/api/settings/banked-reset-auto/history?limit=0',400);
 const blank=await read(history.GET,'/api/settings/banked-reset-auto/history',200);
 if(phase==='cold') {
  assert.deepEqual(blank.counts24h,{success:0,failed:0,dryRun:0});
  assert.equal((await read(inbox.GET,'/api/models/new',200)).totalUnseen,0);
  const now=new Date().toISOString();
  db.prepare('INSERT INTO provider_connections (id,provider,created_at,updated_at) VALUES (?,?,?,?)').run('fixture-chatgpt','chatgpt',now,now);
  db.prepare('INSERT INTO usage_history (provider,connection_id,tokens_input,tokens_output,timestamp) VALUES (?,?,?,?,?)').run('chatgpt','fixture-chatgpt',7,5,now);
  db.prepare('INSERT INTO seen_models (provider,model_id,is_free,first_seen_at) VALUES (?,?,?,?)').run('fixture-provider','fixture-model',1,now);
  db.prepare('INSERT INTO audit_log (timestamp,action,actor,target,status,details) VALUES (?,?,?,?,?,?)').run(now,'bankedReset.redeem','system','fixture-private','unknown','{}');
 }
 const count=()=>['usage_history','seen_models','audit_log'].map(table=>db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
 const before=count();
 const usage=await read(local.GET,'/api/usage/local-summary?connectionId=fixture-chatgpt',200);
 const banked=await read(history.GET,'/api/settings/banked-reset-auto/history?limit=1',200);
 const models=await read(inbox.GET,'/api/models/new',200);
 assert.equal(usage.source,'retained_local_history');assert.equal(usage.requests,1);assert.equal(usage.tokens,12);assert.equal(usage.activeDays,1);
 assert.equal(banked.entries.length,1);assert.equal(banked.entries[0].status,'unknown');assert.deepEqual(banked.counts24h,{success:0,failed:0,dryRun:0});
 assert.equal(models.totalUnseen,1);assert.equal(models.groups.flatMap(g=>g.models).length,1);assert.deepEqual(count(),before);
 const projection={usage:{requests:usage.requests,tokens:usage.tokens,activeDays:usage.activeDays},history:{entryStatus:banked.entries[0].status,counts24h:banked.counts24h},inbox:{totalUnseen:models.totalUnseen,returnedModels:models.groups.flatMap(g=>g.models).length}};
 assert.ok(!JSON.stringify(projection).includes('fixture-private'));
 await writeFile(`/work/usage-models-direct-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,countsUnchanged:true,projection,projectedPrivateTextExcluded:true})+'\n',{mode:0o600,flag:'wx'});
} finally { await core.closeDbInstance(); }
