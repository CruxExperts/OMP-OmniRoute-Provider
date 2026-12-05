import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {COMBO_EXPORT_ID} from '../src/admin/source-combo-export.ts';
test('actual eligibility parser requires combo export native and ingress domains',async()=>{
 const release=JSON.parse(await readFile('contracts/release-eligibility.json','utf8')),template=release.operations.find((r:any)=>r.operationId==='GET /api/combos/metrics'),upstream=await readFile('provenance/upstreams.json');expect(template?.effectEvidence).toBeDefined();
 for(const variant of ['valid','wrong-effect','missing-ingress'] as const){const dir=await mkdtemp(join(tmpdir(),'combo-export-eligibility-'));try{await mkdir(join(dir,'src'),{recursive:true});await cp('src/admin',join(dir,'src/admin'),{recursive:true});await mkdir(join(dir,'contracts'));await mkdir(join(dir,'provenance'));const row=structuredClone(template);row.operationId=COMBO_EXPORT_ID;row.effectEvidence.artifact=`provenance/qualification/${variant==='wrong-effect'?'combo-lifecycle':'combo-export-native'}-${row.effectEvidence.sha256}.json`;if(variant==='missing-ingress')delete row.ingressEvidence;await writeFile(join(dir,'contracts/release-eligibility.json'),JSON.stringify({...release,operations:[row]}));await writeFile(join(dir,'provenance/upstreams.json'),upstream);const reader=await import(pathToFileURL(join(dir,'src/admin/eligibility.ts')).href);expect(reader.eligibilityFor(COMBO_EXPORT_ID,reader.createEligibilityIndex()).status).toBe(variant==='valid'?'verified':'unavailable');}finally{await rm(dir,{recursive:true,force:true})}}
});
