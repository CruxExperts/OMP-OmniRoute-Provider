import {afterAll,test,expect} from 'bun:test';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createExtraHarness} from './harness.ts';
const root=process.env.CLI_SETTINGS_SOURCE_ROOT,names=['codex','droid','qwen'],cases:Record<string,unknown>={};
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
afterAll(()=>{if(Object.keys(cases).length!==names.length)return;const files=['test/fixtures/cli-settings-extra/harness.ts','test/fixtures/cli-settings-extra/source.test.ts','provenance/route-sources.json'];const out=resolve('.agents/state/cli-settings-extra');mkdirSync(out,{recursive:true,mode:0o700});writeFileSync(join(out,'native.json'),JSON.stringify({classification:'research-only-not-qualification',boundary:'confined synthetic home, SQLite, pinned handlers and helpers, synthetic key lookup and management guard',dependencySha256:'4909da857f775ea729461e552fdc85966e7825c1020605066b3a9ad29642dbdc',inputSha256:Object.fromEntries(files.map(p=>[p,digest(readFileSync(p,'utf8'))])),cases},null,2)+'\n',{mode:0o600});});
for(const name of names)test.skipIf(!root)(`${name}: source file, backup, SQL and failure lifecycle`,async()=>{const f=createExtraHarness(name,root!);try{
 mkdirSync(dirname(f.config),{recursive:true});writeFileSync(f.config,name==='codex'?'# original\n':'{}');if(name==='codex')writeFileSync(f.auth,'{}');if(name==='qwen')writeFileSync(f.env,'# original\n');
 expect((await f.request('POST',false)).status).toBe(401);expect((await f.request('DELETE',false)).status).toBe(401);
 const post=await f.request('POST');expect(post.status).toBe(200);expect(f.getKeyLookups()).toBe(1);expect([f.config,f.auth,f.env].some(p=>{try{return readFileSync(p,'utf8').includes('synthetic-fixture-key')}catch{return false}})).toBe(true);expect(f.db.query("SELECT key FROM key_value WHERE namespace='cliToolLastConfig'").all()).toHaveLength(1);
 const backupDir=join(f.home,'data/backups',name),backups=existsSync(backupDir)?readdirSync(backupDir).filter(x=>!x.endsWith('.meta.json')):[];expect(backups.some(x=>['{}','# original\n'].includes(readFileSync(join(backupDir,x),'utf8')))).toBe(true);
 const catalog=join(dirname(f.config),'omniroute-models.json');if(name==='codex')writeFileSync(catalog,'{}');
 const del=await f.request('DELETE');if(name==='codex')expect(existsSync(catalog)).toBe(false);expect(del.status).toBe(200);expect(f.db.query("SELECT key FROM key_value WHERE namespace='cliToolLastConfig'").all()).toHaveLength(0);
 f.setFault(true);const failed=await f.request('POST');f.setFault(false);expect(failed.status).not.toBe(200);expect((await f.request('POST')).status).toBe(200);f.setFault(true);const failedDelete=await f.request('DELETE');f.setFault(false);expect(failedDelete.status).not.toBe(200);
 cases[name]={...(name==='codex'?{catalogRemoved:true}:{}),deniedPost:401,deniedDelete:401,postStatus:post.status,deleteStatus:del.status,credentialLookup:true,postDbRow:true,deleteDbRowRemoved:true,backupPreserved:true,faultStatus:failed.status,deleteFaultStatus:failedDelete.status,unknownOnFailure:true};
 }finally{f.close();}});
