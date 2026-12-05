import {expect,test} from 'bun:test';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname,resolve} from 'node:path';
import {scanText} from '../scripts/verify-package.ts';
const driver='test/fixtures/ingress-cohorts/sqlite-read-vscode-views/http-driver.mjs';
function copy(root:string,path:string){const target=resolve(root,path);mkdirSync(dirname(target),{recursive:true});copyFileSync(path,target)}
test('VS Code views synthetic bearer is exempt only for exact driver bytes',async()=>{const root=mkdtempSync(resolve(tmpdir(),'vscode-inference-literal-'));try{
 copy(root,driver);const original=readFileSync(resolve(root,driver)),issues:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],issues);expect(issues).toEqual([]);
 writeFileSync(resolve(root,driver),Buffer.concat([original,Buffer.from('\n')]));const changed:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],changed);expect(changed.some(x=>x.kind==='secret')).toBe(true);
 const moved='copy/http-driver.mjs';mkdirSync(dirname(resolve(root,moved)),{recursive:true});writeFileSync(resolve(root,moved),original);const relocated:Parameters<typeof scanText>[2]=[];await scanText(root,[moved],relocated);expect(relocated.some(x=>x.kind==='secret')).toBe(true);
 writeFileSync(resolve(root,driver),Buffer.concat([original,Buffer.from('\nconst path=' + JSON.stringify(['', 'home', 'fixture', 'private'].join('/')) + ';\n')]));const privatePath:Parameters<typeof scanText>[2]=[];await scanText(root,[driver],privatePath);expect(privatePath.some(x=>x.kind==='private-path')).toBe(true);
 }finally{rmSync(root,{recursive:true,force:true})}});
