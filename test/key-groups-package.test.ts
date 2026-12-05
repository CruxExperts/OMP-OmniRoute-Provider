import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {releaseContentRejected} from '../scripts/export-release.ts';
import {KEY_GROUP_NATIVE} from '../scripts/key-groups-evidence.ts';
import {keyGroupsRelocatedImports,scanImports} from '../scripts/verify-package.ts';
test('package admits only the exact relocated key-group fixtures and source owners',async()=>{
 const root=await mkdtemp(join(tmpdir(),'key-groups-package-')),source=process.cwd(),fixtures=['test/fixtures/key-groups-native/lifecycle.mjs','test/fixtures/key-groups-native/failure.mjs'];
 const files=[...fixtures,'scripts/key-groups-native-stage.ts','src/admin/source-key-groups-reads.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','test/fixtures/sqlite-read-native/failure.patch','provenance/route-sources.json'];
 const capsule=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
 try{for(const file of files){await mkdir(dirname(join(root,file)),{recursive:true});await cp(join(source,file),join(root,file));}const approved=await keyGroupsRelocatedImports(root,files,capsule),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,fixtures,issues,new Set(),approved);expect(issues).toEqual([]);await expect(keyGroupsRelocatedImports(root,files,new Set())).rejects.toThrow('signed core');await expect(keyGroupsRelocatedImports(root,files.filter(x=>x!==fixtures[0]),capsule)).rejects.toThrow('Incomplete');await writeFile(join(root,fixtures[0]!),"import './unexpected';");await expect(keyGroupsRelocatedImports(root,files,capsule)).rejects.toThrow('Invalid');}finally{await rm(root,{recursive:true,force:true});}
});

test('native receipt export exception is exact and rejects altered bytes',async()=>{const path=`provenance/qualification/key-groups-native-${KEY_GROUP_NATIVE}.json`,bytes=await readFile(path);expect(releaseContentRejected(path,bytes)).toBe(false);expect(releaseContentRejected(path,Buffer.concat([bytes,Buffer.from(' ')]))).toBe(true);});
