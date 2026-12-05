import {afterAll,test,expect} from 'bun:test';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createMutationHarness} from './harness.ts';
const root=process.env.CLI_SETTINGS_SOURCE_ROOT,names=['cline','codewhale','crush','deepseek-tui','forge','jcode','kilo','openclaw','smelt'],cases:Record<string,unknown>={};
let partialEffect=false;
const digest=(v:string)=>createHash('sha256').update(v).digest('hex');
afterAll(()=>{if(Object.keys(cases).length!==names.length||!partialEffect)return;const files=['test/fixtures/cli-settings-mutations/harness.ts','test/fixtures/cli-settings-mutations/source.test.ts','provenance/route-sources.json'];const out=resolve('.agents/state/cli-settings-mutations');mkdirSync(out,{recursive:true,mode:0o700});writeFileSync(join(out,'native.json'),JSON.stringify({classification:'research-only-not-qualification',boundary:'synthetic isolated home, in-memory SQLite, pinned source helpers, synthetic credential lookup and management guard',dependencySha256:'4909da857f775ea729461e552fdc85966e7825c1020605066b3a9ad29642dbdc',partialEffect,inputSha256:Object.fromEntries(files.map(p=>[p,digest(readFileSync(p,'utf8'))])),cases},null,2)+'\n',{mode:0o600});});
for(const name of names)test.skipIf(!root)(`${name}: source file, backup, SQL and failure lifecycle`,async()=>{const f=createMutationHarness(name,root!);try{
 const targets=name==='cline'?['.cline/data/globalState.json','.cline/data/secrets.json']:name==='kilo'?['.local/share/kilo/auth.json']:['config/config.json'];
 for(const p of targets){const file=join(f.home,p);mkdirSync(dirname(file),{recursive:true});writeFileSync(file,['codewhale','deepseek-tui','forge','jcode'].includes(name)?'# original\n':'{}');}
 expect((await f.request('POST',false)).status).toBe(401);expect((await f.request('DELETE',false)).status).toBe(401);
 const applied=await f.request('POST');expect(applied.status).toBe(200);expect(f.getKeyLookups()).toBe(1);expect(f.db.query("SELECT key FROM key_value WHERE namespace='cliToolLastConfig'").all().length).toBe(1);
 const written=targets.map(p=>readFileSync(join(f.home,p),'utf8'));expect(written.some(x=>x.includes('synthetic-fixture-key'))).toBe(true);
 const backupDir=join(f.home,'data','backups',name);const backups=existsSync(backupDir)?readdirSync(backupDir).filter(x=>!x.endsWith('.meta.json')):[];expect(backups.length).toBeGreaterThan(0);
 const backupPreserved=backups.some(x=>['{}','# original\n'].includes(readFileSync(join(backupDir,x),'utf8')));expect(backupPreserved).toBe(true);
 const removed=await f.request('DELETE');expect(removed.status).toBe(200);expect(f.db.query("SELECT key FROM key_value WHERE namespace='cliToolLastConfig'").all().length).toBe(0);
 f.setFault(true);const failed=await f.request('POST');f.setFault(false);expect(failed.status).not.toBe(200);
 expect((await f.request('POST')).status).toBe(200);f.setFault(true);const failedDelete=await f.request('DELETE');f.setFault(false);expect(failedDelete.status).not.toBe(200);
 cases[name]={deniedPost:401,deniedDelete:401,postStatus:applied.status,deleteStatus:removed.status,postDbRow:true,deleteDbRowRemoved:true,credentialLookup:true,backupPreserved,faultStatus:failed.status,deleteFaultStatus:failedDelete.status,unknownOnFailure:true};
 }finally{f.close();}});

test.skipIf(!root)('Cline second-file failure can leave a partial write',async()=>{const f=createMutationHarness('cline',root!);try{
 f.setFaultSuffix('/secrets.json');const result=await f.request('POST');expect(result.status).toBe(500);
 const first=join(f.home,'.cline/data/globalState.json'),second=join(f.home,'.cline/data/secrets.json');
 expect(existsSync(first)).toBe(true);expect(existsSync(second)).toBe(false);expect(f.db.query("SELECT key FROM key_value WHERE namespace='cliToolLastConfig'").all()).toHaveLength(0);partialEffect=true;
 }finally{f.close();}});
