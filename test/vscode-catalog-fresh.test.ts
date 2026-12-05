import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateFreshVscodeObservation,verifyFreshVscodeCatalog} from '../scripts/vscode-catalog-fresh.ts';
import {VSCODE_CONTROLLER,VSCODE_HTTP} from '../scripts/vscode-catalog-evidence.ts';
const read=(prefix:string,digest:string)=>JSON.parse(readFileSync(`provenance/qualification/${prefix}-${digest}.json`,'utf8'));
const prior=read('vscode-catalog-http',VSCODE_HTTP),original=read('vscode-catalog-controller',VSCODE_CONTROLLER);
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const driverSha=sha(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'));
test('fresh check compares four route auth, visibility and storage outcomes',()=>{
 const result=structuredClone(prior);
 const bytes=readFileSync(`provenance/qualification/vscode-catalog-http-${VSCODE_HTTP}.json`);
 const controller=original;
 expect(()=>validateFreshVscodeObservation(controller,bytes,prior,driverSha)).not.toThrow();
 expect(()=>validateFreshVscodeObservation({...controller,groupSha256:'0'.repeat(64)},bytes,prior,driverSha)).toThrow();
 result.vscodeProof.raw_alias.invalidStatus=200;const changed=Buffer.from(JSON.stringify(result));expect(()=>validateFreshVscodeObservation({...controller,resultSha256:sha(changed)},changed,prior,driverSha)).toThrow();expect(verifyFreshVscodeCatalog([],process.cwd())).toBe(0);});
