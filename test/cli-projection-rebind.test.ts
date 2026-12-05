import {expect,test} from 'bun:test';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {validateCliProjectionRebind} from '../scripts/cli-projection-rebind.ts';
test('fresh captures bind the complete graph and reject a changed source',()=>{
 const root=process.cwd(),tmp=mkdtempSync(resolve(tmpdir(),'cli-refresh-test-'));
 const groups=[{kind:'seven',old:'0de48c9c9849e1162b71e40fc38fd83c0ce3371ac706e61ab2da421e59f0b5ff',fresh:'af860e84e1d239f58842c5b2df9d584dc7c152aca706212047d872a22ead73c8',oldSource:'48b914b67ed404ee46480d9de97f9c59c750038f81e1f35f6175dae71099a874'},{kind:'masked',old:'cb3d5fefbe8f421d6ab7f528a90c35fe4d2a4569d42bed560da41f26a0e0bf12',fresh:'72193efe3e1aa6bed53669e1d37f94d27b235f10686d71faf6d78b114dfcd219',oldSource:'ce6c0c8a7dbcb0bae5b8de70f8156b8fb4a5503f0adbf7815bc4f0bca9e3a273'}];
 try{for(const {kind,old,fresh,oldSource} of groups){const manifest=`provenance/qualification/cli-${kind}-projection-refresh-${fresh}.json`,graph=JSON.parse(readFileSync(resolve(root,manifest),'utf8'));const paths=[...Object.keys(graph.inputs),manifest,`provenance/qualification/cli-${kind}-projection-refresh-${graph.priorCaptureSha256}.json`,`provenance/qualification/cli-${kind}-projection-rebind-${old}.json`,`provenance/qualification/cli-${kind}-source-${oldSource}.json`,...['source','http','controller'].map(lane=>`provenance/qualification/cli-${kind}-${lane}-${graph[`${lane}Sha256`]}.json`)];for(const p of paths){const target=resolve(tmp,p);mkdirSync(dirname(target),{recursive:true});copyFileSync(resolve(root,p),target);}}
  expect(()=>validateCliProjectionRebind(tmp,'seven')).not.toThrow();expect(()=>validateCliProjectionRebind(tmp,'masked')).not.toThrow();const p=resolve(tmp,'src/admin/eligibility.ts');writeFileSync(p,readFileSync(p,'utf8')+'\n');expect(()=>validateCliProjectionRebind(tmp,'seven')).toThrow();expect(()=>validateCliProjectionRebind(tmp,'masked')).toThrow();
 }finally{rmSync(tmp,{recursive:true,force:true});}
});
