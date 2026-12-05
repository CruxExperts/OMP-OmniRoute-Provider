import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateFreshVscodeObservation,verifyFreshVscodeCatalog} from '../scripts/vscode-catalog-fresh.ts';
import {VSCODE_CONTROLLER,VSCODE_HTTP} from '../scripts/vscode-catalog-evidence.ts';
const read=(prefix:string,digest:string)=>JSON.parse(readFileSync(`provenance/qualification/${prefix}-${digest}.json`,'utf8'));
const prior=read('vscode-catalog-http',VSCODE_HTTP),original=read('vscode-catalog-controller',VSCODE_CONTROLLER);
const sha=(bytes:Uint8Array)=>createHash('sha256').update(bytes).digest('hex');
const driverSha=sha(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-vscode-catalog/http-driver.mjs'));
function sample(){const result=structuredClone(prior);result.cases=Object.fromEntries(['models_get','normal_models','normal_alias','raw_models','raw_alias'].map(name=>[name,result.cases[name]]));const bytes=Buffer.from(JSON.stringify(result));const controller={...original,group:'vscode-catalog',groupSha256:'fcde87bb74a47b87838f131563498c0d34e3bde42a1618d08a4a7a768fde058c',driverSha256:driverSha,resultSha256:sha(bytes)};return {result,bytes,controller};}
test('fresh check compares four route auth, visibility and storage outcomes',()=>{const {result,bytes,controller}=sample();expect(()=>validateFreshVscodeObservation(controller,bytes,prior,driverSha)).not.toThrow();result.vscodeProof.raw_alias.invalidStatus=200;const changed=Buffer.from(JSON.stringify(result));expect(()=>validateFreshVscodeObservation({...controller,resultSha256:sha(changed)},changed,prior,driverSha)).toThrow();expect(verifyFreshVscodeCatalog([],process.cwd())).toBe(0);});
