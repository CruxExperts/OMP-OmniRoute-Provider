import {expect,test} from 'bun:test';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {validateCliProjectionRebind} from '../scripts/cli-projection-rebind.ts';
test('migration binds the complete rebuilt graph while unrelated registry edits stay independent',()=>{
 const root=process.cwd(),tmp=mkdtempSync(resolve(tmpdir(),'cli-projection-rebind-'));
 const groups=[{kind:'seven',capture:'4cc57b1db3363d84d60d666ec2b3cd40926c1b623bfe14a4af78c65580baf35b'},{kind:'masked',capture:'e43f9e054cd8b7066e34b1d2c3dc7584584a7920d1b3c90001e41d0014205697'}];
 try{
  for(const {kind,capture} of groups){const manifest=`provenance/qualification/cli-${kind}-projection-migration-${capture}.json`,graph=JSON.parse(readFileSync(resolve(root,manifest),'utf8'));const paths=[...Object.keys(graph.inputs),manifest,'scripts/cli-seven-stage.ts','scripts/official-image-ingress.py',`test/fixtures/ingress-cohorts/sqlite-read-cli-${kind}/http-driver.mjs`,`provenance/qualification/cli-${kind}-projection-refresh-${graph.priorCaptureSha256}.json`,`provenance/qualification/cli-${kind}-source-${graph.priorSourceSha256}.json`,...['source','http','controller'].map(lane=>`provenance/qualification/cli-${kind}-${lane}-${graph[`${lane}Sha256`]}.json`)];for(const p of paths){const target=resolve(tmp,p);mkdirSync(dirname(target),{recursive:true});copyFileSync(resolve(root,p),target);}}
  expect(()=>validateCliProjectionRebind(tmp,'seven')).not.toThrow();expect(()=>validateCliProjectionRebind(tmp,'masked')).not.toThrow();
  mkdirSync(resolve(tmp,'src/admin'),{recursive:true});writeFileSync(resolve(tmp,'src/admin/registry.ts'),'unrelated registry change');writeFileSync(resolve(tmp,'src/admin/eligibility.ts'),'unrelated eligibility change');
  expect(()=>validateCliProjectionRebind(tmp,'seven')).not.toThrow();expect(()=>validateCliProjectionRebind(tmp,'masked')).not.toThrow();
  const p=resolve(tmp,'src/admin/source-cli-settings-reads.ts');writeFileSync(p,readFileSync(p,'utf8')+'\n');expect(()=>validateCliProjectionRebind(tmp,'seven')).toThrow();expect(()=>validateCliProjectionRebind(tmp,'masked')).toThrow();
 }finally{rmSync(tmp,{recursive:true,force:true});}
});

test('bundle graph rejects external or unbound family imports',async()=>{
 const {buildCliProjection}=await import('../scripts/cli-seven-stage.ts');const tmp=mkdtempSync(resolve(tmpdir(),'cli-build-graph-'));
 try{for(const p of ['test/fixtures/cli-seven/projection.ts','src/admin/source-cli-settings-reads.ts']){const target=resolve(tmp,p);mkdirSync(dirname(target),{recursive:true});copyFileSync(resolve(process.cwd(),p),target);}const good=buildCliProjection(tmp,tmp);expect(Object.keys(good.inputs).sort()).toEqual(['src/admin/source-cli-settings-reads.ts','test/fixtures/cli-seven/projection.ts']);writeFileSync(resolve(tmp,'src/admin/source-cli-settings-reads.ts'),"import {readFileSync} from 'node:fs'; export function projectCliSettings(){return readFileSync('/tmp/fixture')}");expect(()=>buildCliProjection(tmp,tmp)).toThrow('unbound CLI build import');}finally{rmSync(tmp,{recursive:true,force:true});}
});
