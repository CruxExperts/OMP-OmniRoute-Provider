import {expect,test} from 'bun:test';
import {cp,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {releaseContentRejected} from '../scripts/export-release.ts';
import {DB_INVENTORY_NATIVE} from '../scripts/db-inventory-evidence.ts';
import {dbInventoryRelocatedImports,scanImports} from '../scripts/verify-package.ts';
test('package admits only the exact relocated inventory fixtures and source owners',async()=>{
 const root=await mkdtemp(join(tmpdir(),'db-inventory-package-')),source=process.cwd(),fixtures=['test/fixtures/db-inventory-native/lifecycle.mjs','test/fixtures/db-inventory-native/failure.mjs'];
 const files=[...fixtures,'scripts/db-inventory-native-stage.ts','src/admin/source-db-inventory-reads.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','test/fixtures/sqlite-read-native/failure.patch','provenance/route-sources.json'];
 const capsule=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
 try{for(const file of files){await mkdir(dirname(join(root,file)),{recursive:true});await cp(join(source,file),join(root,file));}const approved=await dbInventoryRelocatedImports(root,files,capsule),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,fixtures,issues,new Set(),approved);expect(issues).toEqual([]);await expect(dbInventoryRelocatedImports(root,files,new Set())).rejects.toThrow('signed core');await expect(dbInventoryRelocatedImports(root,files.filter(x=>x!==fixtures[0]),capsule)).rejects.toThrow('Incomplete');await writeFile(join(root,fixtures[0]!),"import './unexpected';");await expect(dbInventoryRelocatedImports(root,files,capsule)).rejects.toThrow('Invalid');}finally{await rm(root,{recursive:true,force:true});}
});

test('native receipt export exception is exact and rejects altered bytes',async()=>{const path=`provenance/qualification/db-inventory-native-${DB_INVENTORY_NATIVE}.json`,bytes=await readFile(path);expect(releaseContentRejected(path,bytes)).toBe(false);expect(releaseContentRejected(path,Buffer.concat([bytes,Buffer.from(' ')]))).toBe(true);});
