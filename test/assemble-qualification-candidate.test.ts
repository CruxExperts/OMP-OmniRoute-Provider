import { expect, test } from 'bun:test';
import { validateRun } from '../scripts/assemble-qualification-candidate.ts';

const revision = 'a'.repeat(40);
const files = ['test/a.test.ts', 'test/b.test.ts'];
const log = `Source ${revision} files 2\nbun test\ntest/a.test.ts:\n(pass) selected a [1ms]\ntest/b.test.ts:\n(pass) selected b [1ms]\n(skip) windows only\n 2 pass\n 1 skip\n 0 fail\nRan 3 tests across 2 files.\n`;

test('accepts the complete exact run and explicit selected cases', () => {
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}, {name:'selected b',testId:files[1]!}], ['windows only'])).not.toThrow();
});

test('rejects incomplete, substituted, failed and skipped direct evidence', () => {
  expect(() => validateRun(log, 'test/a.test.ts\ntest/a.test.ts', revision, files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log.replace('(pass) selected b', '(skip) selected b'), files.join('\n'), revision, files, [{name:'selected b',testId:files[1]!}], ['windows only', 'selected b'])).toThrow();
  expect(() => validateRun(log.replace('0 fail', '1 fail'), files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[0]!}], [])).toThrow();
  expect(() => validateRun(log, files.join('\n'), revision, files, [{name:'selected a',testId:files[1]!}], ['windows only'])).toThrow();
  expect(() => validateRun(log, files.join('\n'), 'b'.repeat(40), files, [{name:'selected a',testId:files[0]!}], ['windows only'])).toThrow();
});

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { CLI_MASKED_IDS } from '../src/admin/source-cli-masked.ts';
import { CLI_SEVEN_IDS } from '../src/admin/source-cli-seven.ts';
import { CLI_MASKED_SOURCE, CLI_MASKED_INGRESS, validateCliMaskedReferences } from '../scripts/cli-masked-evidence.ts';
import { CLI_SEVEN_SOURCE, CLI_SEVEN_INGRESS, validateCliSevenReferences } from '../scripts/cli-seven-evidence.ts';
import { operationEvidenceBinding } from '../scripts/generate-contracts.ts';
import { validateCliReplacements } from '../scripts/assemble-qualification-candidate.ts';

const digest = (b: Buffer) => createHash('sha256').update(b).digest('hex');
function replacementFixture() {
 const blobs = new Map<string, Buffer>(), all = [...CLI_MASKED_IDS, ...CLI_SEVEN_IDS];
 const put = (prefix: string, value: unknown) => { const b = Buffer.from(JSON.stringify(value)), sha256 = digest(b), artifact = `provenance/qualification/${prefix}-${sha256}.json`; blobs.set(artifact, b); return {artifact, sha256}; };
 const groups = [CLI_MASKED_IDS, CLI_SEVEN_IDS].map((ids, i) => {
  const cases = Object.fromEntries(ids.map(id => [id, {status:200, configured:true}]));
  const oldEffect = put(`cli-${i}-source`, {classification:'research-only-not-qualification', cases, inputSha256:{file:'old'}});
  const newEffect = put(`cli-${i}-source`, {classification:'research-only-not-qualification', cases, inputSha256:{file:'new'}});
  const ingress = (effect: {sha256:string}, controller: string) => ({schemaVersion:1, classification:'research-only-not-qualification', profile:i?'cli-seven':'cli-masked', operations:ids, sourceSha256:effect.sha256, httpSha256:'a'.repeat(64), controllerSha256:controller});
  return {oldEffect,newEffect,oldIngress:put('ingress',ingress(oldEffect,'old')),newIngress:put('ingress',ingress(newEffect,'new'))};
 });
 const operations=all.map((operationId,i)=>({operationId,...groups[i<CLI_MASKED_IDS.length?0:1]!}));
 const baseline=operations.map(x=>({operationId:x.operationId,effectEvidence:x.oldEffect,ingressEvidence:x.oldIngress}));
 const read=(ref:{artifact:string;sha256:string})=>{const b=blobs.get(ref.artifact);if(!b||digest(b)!==ref.sha256)throw Error('bad evidence');return b;};
 return {value:{sourceRevision:'b'.repeat(40),operations},baseline,read,blobs,put};
}

test('optional CLI replacement requires complete exact mappings and preserved observations',()=>{
 const f=replacementFixture();let checked=0;
 expect(validateCliReplacements(f.value,f.baseline,f.read,()=>{checked++;}).size).toBe(12);expect(checked).toBe(12);
 for(const mutate of [
  (v:any)=>v.operations.pop(),
  (v:any)=>{v.operations[1]=structuredClone(v.operations[0]);},
  (v:any)=>{v.operations[0].operationId='GET /api/cli-tools/omp-settings';},
  (v:any)=>{v.operations[0].oldEffect=v.operations[0].newEffect;},
  (v:any)=>{v.operations[0].extra=true;},
  (v:any)=>{delete v.operations[0].newIngress;},
 ]){const changed=structuredClone(f.value);mutate(changed);expect(()=>validateCliReplacements(changed,f.baseline,f.read,()=>{})).toThrow();}
 expect(()=>validateCliReplacements({...f.value,unexpected:true},f.baseline,f.read,()=>{})).toThrow();
 expect(()=>validateCliReplacements(f.value,f.baseline,f.read,()=>{throw Error('owner denied');})).toThrow();
 const changedCase=structuredClone(f.value),row=changedCase.operations[0]!,source=JSON.parse(f.read(row.newEffect).toString());source.cases[row.operationId].status=500;row.newEffect=f.put('changed-source',source);
 expect(()=>validateCliReplacements(changedCase,f.baseline,f.read,()=>{})).toThrow();
 const changedHttp=structuredClone(f.value),entry=changedHttp.operations[0]!,receipt=JSON.parse(f.read(entry.newIngress).toString());receipt.httpSha256='b'.repeat(64);entry.newIngress=f.put('ingress',receipt);
 expect(()=>validateCliReplacements(changedHttp,f.baseline,f.read,()=>{})).toThrow();
});

const historicalReady=String(CLI_MASKED_SOURCE)==='7aea7184d824e33806bb08ec9d5a3836fc0ae5a7f194a904629dbdc0cfc21d4a' && String(CLI_SEVEN_SOURCE)==='78da7315b671df05cd9f8f18db3030222291fd9df774dd3c249ebee95f56a4c3';
test.skipIf(!historicalReady)('historical signed CLI recaptures pass their real owning validators',()=>{
 const baselineRevision='1d2cf35',newRevision='2486046';
 const get=(revision:string,path:string)=>execFileSync('git',['show',`${revision}:${path}`],{encoding:'buffer',maxBuffer:64*1024*1024});
 const baseline=JSON.parse(get(baselineRevision,'contracts/release-eligibility.json').toString()).operations;
 const ref=(prefix:string,sha256:string)=>({artifact:`provenance/qualification/${prefix}-${sha256}.json`,sha256});
 const operations=[...CLI_MASKED_IDS,...CLI_SEVEN_IDS].map(operationId=>{const row=baseline.find((r:any)=>r.operationId===operationId),masked=CLI_MASKED_IDS.includes(operationId as typeof CLI_MASKED_IDS[number]);return {operationId,oldEffect:row.effectEvidence,oldIngress:row.ingressEvidence,newEffect:ref(masked?'cli-masked-source':'cli-seven-source',masked?CLI_MASKED_SOURCE:CLI_SEVEN_SOURCE),newIngress:ref('ingress',masked?CLI_MASKED_INGRESS:CLI_SEVEN_INGRESS)};});
 const reader=(reference:{artifact:string;sha256:string},old:boolean)=>{const bytes=get(old?baselineRevision:newRevision,reference.artifact);expect(digest(bytes)).toBe(reference.sha256);return bytes;};
 const result=validateCliReplacements({sourceRevision:execFileSync('git',['rev-parse',newRevision],{encoding:'utf8'}).trim(),operations},baseline,reader,(row,item)=>{
  const binding=operationEvidenceBinding(row.operationId,row.contract);
  if(CLI_MASKED_IDS.includes(row.operationId as typeof CLI_MASKED_IDS[number]))validateCliMaskedReferences(item.newEffect,item.newIngress,row.operationId,binding,process.cwd());
  else validateCliSevenReferences(item.newEffect,item.newIngress,row.operationId,binding,process.cwd());
 });
 expect(result.size).toBe(12);
});
