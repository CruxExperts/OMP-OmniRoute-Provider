import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {QUOTA_GROUPS_ID} from '../src/admin/source-quota-groups.ts';
import {QUOTA_PLAN_IDS} from '../src/admin/source-quota-plans.ts';
import {QUOTA_KEY_MODELS_ID} from '../src/admin/source-quota-key-models.ts';
import {QUOTA_POOL_DETAIL_IDS} from '../src/admin/source-quota-pool-details.ts';
import {QUOTA_SCHEDULES_ID} from '../src/admin/source-quota-schedules.ts';
import {QUOTA_POOL_LIST_LOG_IDS} from '../src/admin/source-quota-pool-list-log.ts';
import {QUOTA_PREVIEW_ID} from '../src/admin/source-quota-preview.ts';
test('runtime eligibility requires the exact native and ingress receipt names for all ten reads',async()=>{
 const release=JSON.parse(await readFile('contracts/release-eligibility.json','utf8')),template=release.operations.find((x:any)=>x.operationId==='GET /api/combos/metrics'),dir=await mkdtemp(join(tmpdir(),'quota-read-eligibility-')),ids=[QUOTA_GROUPS_ID,...QUOTA_PLAN_IDS,QUOTA_KEY_MODELS_ID,...QUOTA_POOL_DETAIL_IDS,QUOTA_SCHEDULES_ID,...QUOTA_POOL_LIST_LOG_IDS,QUOTA_PREVIEW_ID];
 try{await mkdir(join(dir,'src'),{recursive:true});await cp('src',join(dir,'src'),{recursive:true});await mkdir(join(dir,'contracts'));await mkdir(join(dir,'provenance'));await writeFile(join(dir,'provenance/upstreams.json'),await readFile('provenance/upstreams.json'));const rows=ids.map(id=>{const row=structuredClone(template),prefix=id===QUOTA_PREVIEW_ID?'quota-preview-native':QUOTA_POOL_LIST_LOG_IDS.includes(id)?'quota-read-variants-native':'quota-read-native';row.operationId=id;row.effectEvidence.artifact=`provenance/qualification/${prefix}-${row.effectEvidence.sha256}.json`;return row;});
  async function load(current:unknown[],id:string){await writeFile(join(dir,'contracts/release-eligibility.json'),JSON.stringify({...release,operations:current}));const script=`const m=await import(${JSON.stringify(pathToFileURL(join(dir,'src/admin/eligibility.ts')).href)});process.stdout.write(m.eligibilityFor(${JSON.stringify(id)},m.createEligibilityIndex()).status)`;return execFileSync(process.execPath,['-e',script],{encoding:'utf8'});}
  if(process.env.QUOTA_READ_CANDIDATE){const actual=JSON.parse(await readFile(process.env.QUOTA_READ_CANDIDATE,'utf8')).operations;for(const id of ids)expect(await load(actual,id)).toBe('verified');}
  for(const id of ids)expect(await load(rows,id)).toBe('verified');for(const [i,row] of rows.entries()){const bad=structuredClone(rows);const wrongPrefix=QUOTA_POOL_LIST_LOG_IDS.includes(ids[i]!)||ids[i]===QUOTA_PREVIEW_ID?'quota-read-native':'quota-read-variants-native';bad[i].effectEvidence.artifact=`provenance/qualification/${wrongPrefix}-${row.effectEvidence.sha256}.json`;expect(await load(bad,ids[i]!)).toBe('unavailable');}const bad=structuredClone(rows);bad[0].ingressEvidence.artifact=`provenance/qualification/wrong-${bad[0].ingressEvidence.sha256}.json`;expect(await load(bad,ids[0]!)).toBe('unavailable');
 }finally{await rm(dir,{recursive:true,force:true});}
});
