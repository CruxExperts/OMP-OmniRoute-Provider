import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { validateHealthIngressEvidence } from '../scripts/generate-contracts.ts';
import { CLI_MASKED_IDS } from '../src/admin/source-cli-masked.ts';
import { CLI_SEVEN_IDS } from '../src/admin/source-cli-seven.ts';
import { checkCandidateLifecycles, validateCoreCaptures, validateIngressCaptures, validateCliReplacements, validateFamilyCandidate, validateRun } from '../scripts/assemble-qualification-candidate.ts';

const revision = 'a'.repeat(40);
const files = ['test/a.test.ts', 'test/b.test.ts'];
const log = `Source ${revision} files 2\nbun test\ntest/a.test.ts:\n(pass) selected a [1ms]\ntest/b.test.ts:\n(pass) selected b [1ms]\n(skip) windows only\n 2 pass\n 1 skip\n 0 fail\nRan 3 tests across 2 files.\n`;

test('keeps partial family evidence out of a complete operation batch', () => {
  const inventoryHash = 'b'.repeat(64);
  const family = { status: 'held-not-production-qualification', baselineRevision: revision, baselineEligibilitySha256: inventoryHash, operations: [] };
  expect(validateFamilyCandidate(family, revision, inventoryHash)).toBe(family);
  expect(() => validateFamilyCandidate({ ...family, coverageScope: 'partial-input-variants' }, revision, inventoryHash)).toThrow('scoped research');
  expect(() => validateFamilyCandidate(family, revision, 'c'.repeat(64))).toThrow('invalid builder result');
});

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

test('shared lifecycle inputs are verified once per pass and changed inputs fail the final pass', () => {
  const input = Buffer.from('fixture');
  const digest = createHash('sha256').update(input).digest('hex');
  const receipt = Buffer.from(JSON.stringify({ inputSha256: { 'fixture.ts': digest } }));
  const ref = { artifact: 'receipt.json', sha256: createHash('sha256').update(receipt).digest('hex') };
  const rows = [{ lifecycleEvidence: ref }, {}, { lifecycleEvidence: { ...ref } }];
  let reads = 0;
  const check = (bytes: Buffer) => checkCandidateLifecycles(rows, () => receipt, () => {
    reads++;
    return bytes;
  });
  check(input);
  expect(reads).toBe(1);
  expect(() => check(Buffer.from('changed'))).toThrow('lifecycle input changed');
  expect(reads).toBe(2);
  const conflicting = { lifecycleEvidence: { ...ref, sha256: '0'.repeat(64) } };
  expect(() => checkCandidateLifecycles([...rows, conflicting], () => receipt, () => input)).toThrow('conflicting lifecycle references');
});


test('core captures require every shared receipt, complete bindings, and unchanged observations and non-workflow inputs', () => {
 const names=['core-lifecycle','a2a-lifecycle','csrf-lifecycle','combo-lifecycle','concurrency-lifecycle','deprecated-provider-sweep'];
 const wf='.github/workflows/qualification.yml', oldWorkflow=Buffer.from('old workflow'), newWorkflow=Buffer.from('new workflow'), fixture=Buffer.from('fixture');
 const blobs=new Map<string,Buffer>(), paths=new Map<string,Buffer>();
 const rows:any[]=[], captures=names.map((name,i)=>{
  const base={status:'research-observed',qualification:false,identity:{source:'pinned'},observations:{ok:true}};
  const before=Buffer.from(JSON.stringify({...base,inputSha256:{[wf]:digest(oldWorkflow),'fixture.ts':digest(fixture)}}));
  const after=Buffer.from(JSON.stringify({...base,inputSha256:{[wf]:digest(newWorkflow),'fixture.ts':digest(fixture)}}));
  const sha256=digest(before),old={artifact:`provenance/qualification/${name}-${sha256}.json`,sha256};
  const newPath=`/private/${name}.json`;blobs.set(old.artifact,before);paths.set(newPath,after);
  const operationId=`GET /${i}`,field=i?'effectEvidence':'lifecycleEvidence';rows.push({operationId,[field]:old});
  return {old,newPath,newSha256:digest(after),bindings:[{operationId,field}]};
 });
 const manifest={previousRevision:'a'.repeat(40),captures};
 const old=(ref:{artifact:string})=>blobs.get(ref.artifact)!;
 const fresh=(path:string)=>paths.get(path)!;
 const input=(name:string,previous:boolean)=>name===wf?(previous?oldWorkflow:newWorkflow):fixture;
 expect(validateCoreCaptures(manifest,rows,old,fresh,input).size).toBe(6);
 for (const mutate of [
   (x:any)=>x.captures.pop(),
   (x:any)=>{x.captures[1].bindings=[];},
   (x:any)=>{x.captures[0].newSha256='0'.repeat(64);},
   (x:any)=>{x.captures[1].old=x.captures[0].old;},
 ]) {const x=structuredClone(manifest);mutate(x);expect(()=>validateCoreCaptures(x,rows,old,fresh,input)).toThrow();}
 const target=captures[0]!,original=paths.get(target.newPath)!, changed=JSON.parse(original.toString());changed.observations.ok=false;
 const bytes=Buffer.from(JSON.stringify(changed));paths.set(target.newPath,bytes);
 const changedManifest=structuredClone(manifest);changedManifest.captures[0]!.newSha256=digest(bytes);
 expect(()=>validateCoreCaptures(changedManifest,rows,old,fresh,input)).toThrow('observations');
 paths.set(target.newPath,original);
 expect(()=>validateCoreCaptures(manifest,rows,old,fresh,(name,previous)=>name==='fixture.ts'&&!previous?Buffer.from('changed'):input(name,previous))).toThrow('input mismatch');
});


test('ingress captures require exact coverage, original and staged inputs, and stable observations', () => {
 const profiles=['api-preflight','local-pricing-defaults','management-config-reads','public-lifecycle','public-readiness','settings-local-reads','settings-thinking-budget','stored-usage','default'];
 const wf='.github/workflows/qualification.yml', oldW=Buffer.from('old'), newW=Buffer.from('new'), fixture=Buffer.from('fixture');
 const blobs=new Map<string,Buffer>(),paths=new Map<string,Buffer>(),rows:any[]=[];
 const captures=profiles.map((profile,i)=>{
  const original=(w:Buffer)=>({[wf]:digest(w),'fixture.ts':digest(fixture)});
  const make=(w:Buffer,timestamp:string)=>profile==='default'?{classification:'research-only-not-qualification',inputs:{sha256:original(w)},health:[{timestamp},{timestamp}],observation:'ok'}:{producer:'ingress-cohort',profile,inputs:original(w),export:{inputs:{...original(w),'staged.ts':'a'.repeat(64)},observation:'ok'}};
  const before=Buffer.from(JSON.stringify(make(oldW,'2026-01-01T00:00:00.000Z'))), after=Buffer.from(JSON.stringify(make(newW,'2026-02-01T00:00:00.000Z')));
  const sha256=digest(before),old={artifact:`provenance/qualification/ingress-${sha256}.json`,sha256},newPath=`/private/${profile}.json`,operationId=`GET /${i}`;
  blobs.set(old.artifact,before);paths.set(newPath,after);rows.push({operationId,ingressEvidence:old});
  return {old,newPath,newSha256:digest(after),bindings:[{operationId,field:'ingressEvidence'}]};
 });
 const manifest={previousRevision:'a'.repeat(40),captures},readOld=(ref:{artifact:string})=>blobs.get(ref.artifact)!,readNew=(path:string)=>paths.get(path)!,readInput=(name:string,old:boolean)=>name===wf?(old?oldW:newW):fixture;
 let checks=0;expect(validateIngressCaptures(manifest,rows,readOld,readNew,readInput,()=>{checks++;}).size).toBe(9);expect(checks).toBe(9);
 for(const mutate of [(x:any)=>x.captures.pop(),(x:any)=>{x.captures[0].bindings=[];},(x:any)=>{x.captures[0].newSha256='0'.repeat(64);},(x:any)=>{x.captures[1].old=x.captures[0].old;}]){const x=structuredClone(manifest);mutate(x);expect(()=>validateIngressCaptures(x,rows,readOld,readNew,readInput,()=>{})).toThrow();}
 const altered=structuredClone(manifest),target=altered.captures[0]!,data=JSON.parse(readNew(target.newPath).toString());data.export.inputs['staged.ts']='b'.repeat(64);const bytes=Buffer.from(JSON.stringify(data));paths.set(target.newPath,bytes);target.newSha256=digest(bytes);
 expect(()=>validateIngressCaptures(altered,rows,readOld,readNew,readInput,()=>{})).toThrow('staged inputs');
 const duplicate=JSON.parse(blobs.get(captures[0]!.old.artifact)!.toString());duplicate.extra=true;
 const duplicateBytes=Buffer.from(JSON.stringify(duplicate)), duplicateSha=digest(duplicateBytes), duplicateRef={artifact:`provenance/qualification/ingress-${duplicateSha}.json`,sha256:duplicateSha};blobs.set(duplicateRef.artifact,duplicateBytes);
 expect(()=>validateIngressCaptures(manifest,[...rows,{operationId:'GET /extra',ingressEvidence:duplicateRef}],readOld,readNew,readInput,()=>{})).toThrow('ambiguous ingress');
});


test('explicit ingress bytes still require a matching content-addressed reference', () => {
 const bytes=Buffer.from('{}'), sha256=digest(bytes), ref={artifact:`provenance/qualification/ingress-${sha256}.json`,sha256};
 expect(()=>validateHealthIngressEvidence(ref,{} as never,'GET /api/health',[],undefined,Buffer.from('{ }'))).toThrow('digest mismatch');
 expect(()=>validateHealthIngressEvidence({...ref,artifact:'.agents/state/omp-provider-release/qualification-observations/health-ingress.json'},{} as never,'GET /api/health',[],undefined,bytes)).toThrow('artifact is invalid');
});
