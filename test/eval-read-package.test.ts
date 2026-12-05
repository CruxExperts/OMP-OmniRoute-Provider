import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {releaseContentRejected} from '../scripts/export-release.ts';
import {EVAL_READ_NATIVE} from '../scripts/eval-read-evidence.ts';
import {evalReadRelocatedImports,scanImports} from '../scripts/verify-package.ts';
test('package admits only the exact relocated evaluation fixtures and source owners',async()=>{
 const root=await mkdtemp(join(tmpdir(),'db-evaluation-package-')),source=process.cwd(),fixtures=['test/fixtures/eval-read-native/lifecycle.mjs','test/fixtures/eval-read-native/failure.mjs'];
 const files=[...fixtures,'scripts/eval-read-native-stage.ts','src/admin/source-eval-reads.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','test/fixtures/sqlite-read-native/failure.patch','provenance/route-sources.json'];
 const capsule=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
 try{for(const file of files){await mkdir(dirname(join(root,file)),{recursive:true});await cp(join(source,file),join(root,file));}const approved=await evalReadRelocatedImports(root,files,capsule),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,fixtures,issues,new Set(),approved);expect(issues).toEqual([]);await expect(evalReadRelocatedImports(root,files,new Set())).rejects.toThrow('signed core');await expect(evalReadRelocatedImports(root,files.filter(x=>x!==fixtures[0]),capsule)).rejects.toThrow('Incomplete');await writeFile(join(root,fixtures[0]!),"import './unexpected';");await expect(evalReadRelocatedImports(root,files,capsule)).rejects.toThrow('Invalid');}finally{await rm(root,{recursive:true,force:true});}
});

test('native receipt export exception is exact and rejects altered bytes',async()=>{const path=`provenance/qualification/eval-read-native-${EVAL_READ_NATIVE}.json`,bytes=await readFile(path);expect(releaseContentRejected(path,bytes)).toBe(false);expect(releaseContentRejected(path,Buffer.concat([bytes,Buffer.from(' ')]))).toBe(true);});
