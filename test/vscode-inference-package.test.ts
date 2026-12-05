import {expect,test} from 'bun:test';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {scanImports,scanText,vscodeInferenceRelocatedImports} from '../scripts/verify-package.ts';
const catalog=['test/fixtures/v1-catalog-native/lifecycle.mjs','scripts/v1-catalog-native-stage.ts','scripts/sqlite-read-native-replay.ts','test/fixtures/sqlite-read-native/owner.patch','src/admin/source-v1-catalog-reads.ts','provenance/route-sources.json'],fixture='test/fixtures/vscode-inference-native/lifecycle.mjs',stage='scripts/vscode-inference-native-stage.ts',driver='test/fixtures/ingress-cohorts/sqlite-read-vscode-inference/http-driver.mjs',files=[...catalog,fixture,stage],capsule=new Set(['provenance/derivations/omniroute-3.8.54-startup/files/src/lib/db/core.ts']);
function copy(root:string,path:string){const target=resolve(root,path);mkdirSync(dirname(target),{recursive:true});copyFileSync(path,target)}
test('VS Code inference relocation requires exact staged source and revalidates mutations',async()=>{const root=mkdtempSync(resolve(tmpdir(),'vscode-inference-pack-'));try{
 for(const f of files)copy(root,f);const allowed=await vscodeInferenceRelocatedImports(root,files,capsule),issues:Parameters<typeof scanImports>[2]=[];expect(allowed.size).toBe(1);await scanImports(root,[fixture],issues,new Set(),allowed);expect(issues).toEqual([]);
 for(const path of [fixture,stage,'scripts/v1-catalog-native-stage.ts','provenance/route-sources.json']){const target=resolve(root,path),original=readFileSync(target);writeFileSync(target,Buffer.concat([original,Buffer.from('\n')]));await expect(vscodeInferenceRelocatedImports(root,files,capsule)).rejects.toThrow();writeFileSync(target,original)}
 for(const path of [fixture,stage])await expect(vscodeInferenceRelocatedImports(root,files.filter(x=>x!==path),capsule)).rejects.toThrow();await expect(vscodeInferenceRelocatedImports(root,files,new Set())).rejects.toThrow();
 const changed=resolve(root,fixture);writeFileSync(changed,"import '../../unreviewed/route.ts';\n");const unreviewed:Parameters<typeof scanImports>[2]=[];await scanImports(root,[fixture],unreviewed,new Set(),new Map());expect(unreviewed.some(x=>x.kind==='import')).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true})}},20000);
test('VS Code inference synthetic bearer is exempt only for exact driver bytes',async()=>{const root=mkdtempSync(resolve(tmpdir(),'vscode-inference-literal-'));try{
 copy(root,driver);const original=readFileSync(resolve(root,driver)),issues:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],issues);expect(issues).toEqual([]);
 writeFileSync(resolve(root,driver),Buffer.concat([original,Buffer.from('\n')]));const changed:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],changed);expect(changed.some(x=>x.kind==='secret')).toBe(true);
 const moved='copy/http-driver.mjs';mkdirSync(dirname(resolve(root,moved)),{recursive:true});writeFileSync(resolve(root,moved),original);const relocated:Parameters<typeof scanText>[2]=[];await scanText(root,[moved],relocated);expect(relocated.some(x=>x.kind==='secret')).toBe(true);
 writeFileSync(resolve(root,driver),Buffer.concat([original,Buffer.from('\nconst path=' + JSON.stringify(['', 'home', 'fixture', 'private'].join('/')) + ';\n')]));const privatePath:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],privatePath);expect(privatePath.some(x=>x.kind==='private-path')).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true})}});
