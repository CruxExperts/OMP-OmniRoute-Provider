import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {CLI_MUTATION_IDS} from '../src/admin/source-cli-settings-mutations.ts';
test('eligibility requires mutation effect evidence for exactly the reviewed methods',async()=>{
 const release=JSON.parse(await readFile('contracts/release-eligibility.json','utf8')),template=release.operations.find((x:any)=>x.operationId==='GET /api/combos/metrics'),dir=await mkdtemp(join(tmpdir(),'cli-mutation-eligibility-'));
 try{await mkdir(join(dir,'src'),{recursive:true});await cp('src/admin',join(dir,'src/admin'),{recursive:true});await mkdir(join(dir,'contracts'));await mkdir(join(dir,'provenance'));const rows=CLI_MUTATION_IDS.map(id=>{const row=structuredClone(template);row.operationId=id;row.effectEvidence.artifact=`provenance/qualification/cli-settings-mutations-native-${row.effectEvidence.sha256}.json`;return row;});await writeFile(join(dir,'contracts/release-eligibility.json'),JSON.stringify({...release,operations:rows}));await writeFile(join(dir,'provenance/upstreams.json'),await readFile('provenance/upstreams.json'));const reader=await import(pathToFileURL(join(dir,'src/admin/eligibility.ts')).href),index=reader.createEligibilityIndex();for(const id of CLI_MUTATION_IDS)expect(reader.eligibilityFor(id,index).status).toBe('verified');expect(reader.eligibilityFor('POST /api/cli-tools/codex-settings',index).status).toBe('unavailable');expect(reader.operationRequiresEffectEvidence('POST /api/cli-tools/codex-settings')).toBe(false);}finally{await rm(dir,{recursive:true,force:true});}
});
