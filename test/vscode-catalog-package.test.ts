import {expect,test} from 'bun:test';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {scanImports,scanText,sharedCatalogRelocatedImports} from '../scripts/verify-package.ts';
const files=['test/fixtures/shared-catalog/native-lifecycle.mjs','test/fixtures/shared-catalog/storage-fault.mjs','scripts/shared-catalog-fault-stage.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','test/fixtures/sqlite-read-native/failure.patch','provenance/route-sources.json'];
const capsule=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
test('relocated catalog fixtures require exact bytes and keep secret scanning active',async()=>{const root=mkdtempSync(resolve(tmpdir(),'vscode-package-'));try{for(const file of files){const target=resolve(root,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);}const relocated=await sharedCatalogRelocatedImports(root,files,capsule),issues:Parameters<typeof scanImports>[2]=[];await scanImports(root,files.slice(0,2),issues,new Set(),relocated);await scanText(root,files.slice(0,2),issues);expect(issues).toEqual([]);writeFileSync(resolve(root,files[0]!),"import '../../unreviewed/route.ts';\n");await expect(sharedCatalogRelocatedImports(root,files,capsule)).rejects.toThrow();}finally{rmSync(root,{recursive:true,force:true});}});
