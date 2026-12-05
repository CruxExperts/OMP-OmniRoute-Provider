import { COMPRESSION_CONFIG_IDENTITIES } from '../src/admin/source-compression-config.ts';
import { USAGE_MODELS_IDENTITIES } from '../src/admin/source-usage-models.ts';
import { VSCODE_IDS, VSCODE_NATIVE, VSCODE_INGRESS } from '../scripts/vscode-catalog-evidence.ts';
import { SETTINGS_READ_IDENTITIES } from '../src/admin/source-settings-read.ts';
import { MANAGEMENT_CONFIG_IDENTITIES } from '../src/admin/source-management-config.ts';
import { STORED_USAGE_IDENTITIES } from '../src/admin/source-stored-usage.ts';
import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateHealthIngressEvidence } from '../scripts/generate-contracts.ts';
import { CLI_MASKED_IDS } from '../src/admin/source-cli-masked.ts';
import { CLI_SEVEN_IDS } from '../src/admin/source-cli-seven.ts';
import { validateProviderProofRefresh, readBuiltProviderProof, validateExistingProviderProof, validateAssemblyToolChanges, checkCandidateLifecycles, validateCoreCaptures, validateIngressCaptures, validateCliReplacements, requireCurrentCliEvidence, validateFamilyEvidenceReplacements, validateEffectOnlyReplacements, validateAdditionalReplacements, sameAdditionalSource, sameDiscoveryObservations, validateFamilyFreshTest, requireCurrentFamilyEvidence, validateFamilyCandidate, validateRun } from '../scripts/assemble-qualification-candidate.ts';
import { HEALTH_HEAD_ID } from '../src/admin/source-health-head.ts';
import { SERVICE_STATUS_IDENTITIES } from '../src/admin/source-service-status.ts';
import { SERVICE_TOGGLE_IDENTITIES } from '../src/admin/source-service-toggles.ts';
import { SPECIALTY_FIVE_IDS } from '../src/admin/source-specialty-five.ts';
import { COMBO_EXPORT_ID } from '../src/admin/source-combo-export.ts';
import { HEALTH_HEAD_NATIVE, HEALTH_HEAD_INGRESS } from '../scripts/health-head-evidence.ts';
import { SERVICE_STATUS_NATIVE, SERVICE_STATUS_INGRESS } from '../scripts/service-status-evidence.ts';
import { SERVICE_TOGGLES_NATIVE, SERVICE_TOGGLES_INGRESS } from '../scripts/service-toggles-evidence.ts';
import { SPECIALTY_FIVE_NATIVE, SPECIALTY_FIVE_INGRESS } from '../scripts/specialty-five-evidence.ts';
import { V1_HEAD_IDS, V1_HEAD_INGRESS } from '../scripts/v1-catalog-head-evidence.ts';
import { V1_CATALOG_NATIVE } from '../scripts/v1-catalog-evidence.ts';
import { COMBO_EXPORT_NATIVE, COMBO_EXPORT_INGRESS } from '../scripts/combo-export-evidence.ts';
import { KEY_TEMPLATE_IDENTITIES, supportedKeyTemplateIdentity } from '../src/admin/source-key-templates.ts';
import { SQLITE_READ_IDENTITIES } from '../src/admin/source-sqlite-settings-usage-reads.ts';
import { GAMIFICATION_READ_IDENTITIES } from '../src/admin/source-gamification-reads.ts';
import { KEY_TEMPLATE_NATIVE_SHA256, KEY_TEMPLATE_INGRESS_SHA256 } from '../scripts/key-template-evidence.ts';
import { SQLITE_NATIVE_SHA256, SQLITE_INGRESS_SHA256 } from '../scripts/sqlite-read-evidence.ts';
import { GAMIFICATION_NATIVE_SHA256, GAMIFICATION_INGRESS_SHA256 } from '../scripts/gamification-read-evidence.ts';

import { DISCOVERY_NATIVE_SHA256, DISCOVERY_INGRESS_SHA256 } from '../scripts/discovery-evidence.ts';
import { SETTINGS_STORE_NATIVE_SHA256, SETTINGS_STORE_INGRESS_SHA256 } from '../scripts/settings-store-evidence.ts';
import { SETTINGS_STORE_IDENTITIES } from '../src/admin/source-settings-store-reads.ts';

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

test('identically named cases must pass in each required file', () => {
  const required = files.map(testId => ({testId, name: 'selected a'}));
  expect(() => validateRun(log, files.join('\n'), revision, files, required, ['windows only'])).toThrow('test/b.test.ts');
  expect(() => validateRun(log.replace('selected b', 'selected a'), files.join('\n'), revision, files, required, ['windows only'])).not.toThrow();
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
function familyReplacementFixture() {
 const specs = [
  {ids:[HEALTH_HEAD_ID],name:'health-head',native:HEALTH_HEAD_NATIVE,ingress:HEALTH_HEAD_INGRESS},
  {ids:Object.keys(SERVICE_STATUS_IDENTITIES),name:'service-status',native:SERVICE_STATUS_NATIVE,ingress:SERVICE_STATUS_INGRESS},
  {ids:Object.keys(SERVICE_TOGGLE_IDENTITIES),name:'service-toggles',native:SERVICE_TOGGLES_NATIVE,ingress:SERVICE_TOGGLES_INGRESS},
  {ids:[...SPECIALTY_FIVE_IDS],name:'specialty-five',native:SPECIALTY_FIVE_NATIVE,ingress:SPECIALTY_FIVE_INGRESS},
  {ids:[...V1_HEAD_IDS],name:'v1-catalog',native:V1_CATALOG_NATIVE,ingress:V1_HEAD_INGRESS},
  {ids:[COMBO_EXPORT_ID],name:'combo-export',native:COMBO_EXPORT_NATIVE,ingress:COMBO_EXPORT_INGRESS},
  {ids:Object.keys(KEY_TEMPLATE_IDENTITIES).filter(id=>supportedKeyTemplateIdentity(id)),name:'key-template',native:KEY_TEMPLATE_NATIVE_SHA256,ingress:KEY_TEMPLATE_INGRESS_SHA256},
  {ids:Object.keys(SQLITE_READ_IDENTITIES),name:'sqlite-read',native:SQLITE_NATIVE_SHA256,ingress:SQLITE_INGRESS_SHA256},
  {ids:Object.keys(GAMIFICATION_READ_IDENTITIES),name:'gamification-read',native:GAMIFICATION_NATIVE_SHA256,ingress:GAMIFICATION_INGRESS_SHA256},
  {ids:['GET /api/pricing/models','GET /api/provider-models'],name:'discovery',native:DISCOVERY_NATIVE_SHA256,ingress:DISCOVERY_INGRESS_SHA256},
  {ids:Object.keys(SETTINGS_STORE_IDENTITIES),name:'settings-store',native:SETTINGS_STORE_NATIVE_SHA256,ingress:SETTINGS_STORE_INGRESS_SHA256},
 ];
 const historical:Record<string,readonly [string,string]>={
  'discovery':['f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb','8d8693593c9354d48c7f4db43e828a29391d95c7d48c7b12192020edf4670433'],
  'settings-store':['4942cdc506a19eabb12c4316ca4f39534d551954b2e4b4a3561fb8281cfd86b9','11f311e683ee6225cecd586f1198a8104eba75eb87f64b4d95e449f148e4b554'],
  'health-head':['0f5ea6b31758772b6ab3d151ee783ce2c245cc8c36a1d4c667ca554434933d51','fd0a1f9870f2c7d45f9688e3722c53b0df99e6d9c4d25398806d7019296f052d'],
  'service-status':['307ca9691029cab01acc9b77b48ca5b85b00852603739353e6502bf1ea207b21','a2ad424b10494ddcdb8a97023ccd2a86b7f6691576854da264d7221240e561e6'],
  'service-toggles':['8e4dd9e49ba4b12c071bfe8cce2b0beed725b6036a9e794b99f32bd2a7a4e981','fc77ecb616113f5665ae546076992c39573239b1ba6a58d6f2cd7a7384ef5f10'],
  'specialty-five':['947872ba109a22b2173aac28f99a516e1187eb84143c27390266136afc1d7dd7','bcd9ec5091c272b005112e166fd913e4c5c7992b4e963f812810c7cad133c636'],
  'v1-catalog':['f97505c43cefb21ba1985c0ac5bd20bbbb7d158bc18a52adde9a09016b157b44','598576e64cea5c380c47ab6dc2dad25754c53626e2d574fac71fdf6a1ede02a0'],
  'combo-export':['a1aaa5615093fa38925f0ccc8df67526e34556b06845df4801a9aceb44d06e96','d00ff5e3826f47e38b791b40af539863099caf31398e0fec96fcd04ee1085f1c'],
  'key-template':['7c09ab07d1b8d2dec3954236b01b05e834a9b907e7e9526596c12577cf2d75d4','d3e091b88c697bed3161d7e76eaa00f9215622f2fcad1404c34846c2fbeb5214'],
  'sqlite-read':['a2a12f8b1c45a98759b615b95fd29afccb26b06c4926e4ecd641a9ac4c8a76f0','705a9c90642d5e7937c38ee6cdeea439dc0214309dce40a920746b2d87afae2e'],
  'gamification-read':['9ab8a1f2f36e954ea99a64981e0eec775011de71e067eac6442afd371be2353d','cb97dcf93522871a904fafafba50ec2e66c90245a9980256f7056e5245ffd038'],
 };
 const oldTest={id:'test/fixture.test.ts',caseSha256:'c'.repeat(64),outcomeSha256:'d'.repeat(64),observedOutcome:`provenance/qualification/${'e'.repeat(64)}.json`};
 const baseline=specs.flatMap(spec=>spec.ids.map(operationId=>{const [native,ingress]=historical[spec.name]!;return {operationId,effectEvidence:{artifact:`provenance/qualification/${spec.name}-native-${native}.json`,sha256:native},ingressEvidence:{artifact:`provenance/qualification/ingress-${ingress}.json`,sha256:ingress},test:{...oldTest}};}));
 const operations=specs.flatMap(spec=>spec.ids.map(id=>{const row=baseline.find(entry=>entry.operationId===id)!;return {operationId:id,oldEffect:row.effectEvidence,oldIngress:row.ingressEvidence,newEffect:{artifact:`provenance/qualification/${spec.name}-native-${spec.native}.json`,sha256:spec.native},newIngress:{artifact:`provenance/qualification/ingress-${spec.ingress}.json`,sha256:spec.ingress},oldTest:row.test,newTest:row.test};}));
 const overrides=new Map<string,Buffer>();
 const read=(ref:{artifact:string;sha256:string})=>overrides.get(ref.artifact)??readFileSync(ref.artifact);
 return {baseline,operations,overrides,read,value:{sourceRevision:'b'.repeat(40),operations}};
}
test('family replacements require all owned references and preserve signed observations',()=>{
 const f=familyReplacementFixture();let validated=0;
 expect(()=>requireCurrentFamilyEvidence(f.baseline,undefined)).toThrow('outdated family evidence');
 expect(()=>requireCurrentFamilyEvidence(f.baseline,f.value)).not.toThrow();
 expect(validateFamilyEvidenceReplacements(f.value,f.baseline,f.read,()=>{validated++;}).size).toBe(54);expect(validated).toBe(54);
 expect(()=>validateFamilyFreshTest(f.operations[0]!,f.operations[0]!.newTest,HEALTH_HEAD_ID)).not.toThrow();
 expect(()=>validateFamilyFreshTest(f.operations[0]!,{...f.operations[0]!.newTest,outcomeSha256:'0'.repeat(64)},HEALTH_HEAD_ID)).toThrow('family fresh test mismatch');
 for(const mutate of [
  (v:any)=>v.operations.pop(),
  (v:any)=>{v.operations[1]=structuredClone(v.operations[0]);},
  (v:any)=>{v.operations[0].operationId='GET /api/unknown';},
  (v:any)=>{delete v.operations[0].newIngress;},
  (v:any)=>{v.operations[0].newEffect=v.operations[0].oldEffect;},
  (v:any)=>{v.operations[0].newTest.id='test/other.test.ts';},
 ]){const changed=structuredClone(f.value);mutate(changed);expect(()=>validateFamilyEvidenceReplacements(changed,f.baseline,f.read,()=>{})).toThrow();}
 expect(()=>validateFamilyEvidenceReplacements(f.value,f.baseline,f.read,()=>{throw Error('owner denied');})).toThrow('owner denied');
 const changed=structuredClone(f.value),rows=structuredClone(f.baseline),entry=changed.operations.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!;
 const oldSource=JSON.parse(f.read(entry.oldEffect).toString());oldSource.observations[0].cases.health_head.status=500;
 const sourceBytes=Buffer.from(JSON.stringify(oldSource)),sourceHash=digest(sourceBytes),oldIngress=JSON.parse(f.read(entry.oldIngress).toString());oldIngress.nativeSha256=sourceHash;
 const ingressBytes=Buffer.from(JSON.stringify(oldIngress)),ingressHash=digest(ingressBytes);
 entry.oldEffect={artifact:`provenance/qualification/health-head-native-${sourceHash}.json`,sha256:sourceHash};entry.oldIngress={artifact:`provenance/qualification/ingress-${ingressHash}.json`,sha256:ingressHash};
 const row=rows.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!;row.effectEvidence=entry.oldEffect;row.ingressEvidence=entry.oldIngress;
 f.overrides.set(entry.oldEffect.artifact,sourceBytes);f.overrides.set(entry.oldIngress.artifact,ingressBytes);
 expect(()=>validateFamilyEvidenceReplacements(changed,rows,f.read,()=>{})).toThrow('family observations changed');
 const forged=familyReplacementFixture(), altered=structuredClone(forged.value), alteredRows=structuredClone(forged.baseline), health=altered.operations.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!;
 const alteredIngress=JSON.parse(forged.read(health.oldIngress).toString());alteredIngress.stockResultSha256='0'.repeat(64);
 const alteredBytes=Buffer.from(JSON.stringify(alteredIngress)),alteredHash=digest(alteredBytes);health.oldIngress={artifact:`provenance/qualification/ingress-${alteredHash}.json`,sha256:alteredHash};
 alteredRows.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!.ingressEvidence=health.oldIngress;forged.overrides.set(health.oldIngress.artifact,alteredBytes);
 expect(()=>validateFamilyEvidenceReplacements(altered,alteredRows,forged.read,()=>{})).toThrow('family ingress observations changed');
 const missing=familyReplacementFixture(), missingValue=structuredClone(missing.value), missingRows=structuredClone(missing.baseline), missingHealth=missingValue.operations.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!;
 const noController=JSON.parse(missing.read(missingHealth.oldIngress).toString());delete noController.stockControllerSha256;
 const noControllerBytes=Buffer.from(JSON.stringify(noController)),noControllerHash=digest(noControllerBytes);missingHealth.oldIngress={artifact:`provenance/qualification/ingress-${noControllerHash}.json`,sha256:noControllerHash};
 missingRows.find((item:any)=>item.operationId===HEALTH_HEAD_ID)!.ingressEvidence=missingHealth.oldIngress;missing.overrides.set(missingHealth.oldIngress.artifact,noControllerBytes);
 expect(()=>validateFamilyEvidenceReplacements(missingValue,missingRows,missing.read,()=>{})).toThrow('missing family controller binding');
});
test('only complete stale families are selected from a mixed baseline',()=>{
 const f=familyReplacementFixture(),baseline=structuredClone(f.baseline);
 for(const item of f.operations)if(item.operationId!==HEALTH_HEAD_ID){const row=baseline.find((entry:any)=>entry.operationId===item.operationId)!;row.effectEvidence=item.newEffect;row.ingressEvidence=item.newIngress;}
 const health=f.operations.find(item=>item.operationId===HEALTH_HEAD_ID)!;
 expect(validateFamilyEvidenceReplacements({sourceRevision:revision,operations:[health]},baseline,f.read,()=>{}).size).toBe(1);
 expect(()=>validateFamilyEvidenceReplacements({sourceRevision:revision,operations:[]},baseline,f.read,()=>{})).toThrow('incomplete family replacement set');
 expect(()=>validateFamilyEvidenceReplacements({sourceRevision:revision,operations:[health,f.operations[1]]},baseline,f.read,()=>{})).toThrow('incomplete family replacement set');
 const current=structuredClone(baseline),row=current.find((entry:any)=>entry.operationId===HEALTH_HEAD_ID)!;row.effectEvidence=health.newEffect;row.ingressEvidence=health.newIngress;
 expect(()=>requireCurrentFamilyEvidence(current,undefined)).not.toThrow();
 expect(()=>validateFamilyEvidenceReplacements({sourceRevision:revision,operations:[health]},current,f.read,()=>{})).toThrow('no stale family');
 const partial=baseline.filter((entry:any)=>entry.operationId!=='GET /api/services/bifrost/status');
 expect(()=>requireCurrentFamilyEvidence(partial,undefined)).toThrow('partial family baseline');
 const ingressOnly=structuredClone(health), historical=JSON.parse(f.read(health.newIngress).toString());historical.stockControllerSha256='1'.repeat(64);
 const historicalBytes=Buffer.from(JSON.stringify(historical)),historicalHash=digest(historicalBytes);ingressOnly.oldEffect=health.newEffect;ingressOnly.oldIngress={artifact:`provenance/qualification/ingress-${historicalHash}.json`,sha256:historicalHash};f.overrides.set(ingressOnly.oldIngress.artifact,historicalBytes);
 const ingressBaseline=structuredClone(current),healthRow=ingressBaseline.find((entry:any)=>entry.operationId===HEALTH_HEAD_ID)!;healthRow.ingressEvidence=ingressOnly.oldIngress;
 expect(validateFamilyEvidenceReplacements({sourceRevision:revision,operations:[ingressOnly]},ingressBaseline,f.read,()=>{}).size).toBe(1);
});
test('typed family envelopes reject substituted stock results and altered fault observations',()=>{
 const f=familyReplacementFixture(),value=structuredClone(f.value),baseline=structuredClone(f.baseline);
 const entry=value.operations.find((item:any)=>item.operationId==='GET /api/key-templates')!,envelope=JSON.parse(f.read(entry.oldIngress).toString());
 envelope.result={artifact:`provenance/qualification/key-template-image-result-${'0'.repeat(64)}.json`,sha256:'0'.repeat(64)};
 const bytes=Buffer.from(JSON.stringify(envelope)),hash=digest(bytes),ref={artifact:`provenance/qualification/ingress-${hash}.json`,sha256:hash};f.overrides.set(ref.artifact,bytes);
 for(const item of value.operations.filter((item:any)=>item.oldIngress.artifact===entry.oldIngress.artifact)){item.oldIngress=ref;baseline.find((row:any)=>row.operationId===item.operationId)!.ingressEvidence=ref;}
 expect(()=>validateFamilyEvidenceReplacements(value,baseline,f.read,()=>{})).toThrow('family stock observations changed');
 const g=familyReplacementFixture(),changed=structuredClone(g.value),rows=structuredClone(g.baseline),sqlite=changed.operations.find((item:any)=>item.operationId==='GET /api/settings/database')!;
 const oldEnvelope=JSON.parse(g.read(sqlite.oldIngress).toString()),fault=JSON.parse(g.read(oldEnvelope.fault).toString());fault.cases.database.status=200;
 const faultBytes=Buffer.from(JSON.stringify(fault)),faultHash=digest(faultBytes);oldEnvelope.fault={artifact:`provenance/qualification/sqlite-read-native-failure-${faultHash}.json`,sha256:faultHash};g.overrides.set(oldEnvelope.fault.artifact,faultBytes);
 const envelopeBytes=Buffer.from(JSON.stringify(oldEnvelope)),envelopeHash=digest(envelopeBytes),ingress={artifact:`provenance/qualification/ingress-${envelopeHash}.json`,sha256:envelopeHash};g.overrides.set(ingress.artifact,envelopeBytes);
 for(const item of changed.operations.filter((item:any)=>item.oldIngress.artifact===sqlite.oldIngress.artifact)){item.oldIngress=ingress;rows.find((row:any)=>row.operationId===item.operationId)!.ingressEvidence=ingress;}
 expect(()=>validateFamilyEvidenceReplacements(changed,rows,g.read,()=>{})).toThrow('family fault observations or inputs changed');
});
function replacementFixture() {
 const blobs=new Map<string,Buffer>(),oldFile=Buffer.from('old'),newFile=Buffer.from('new');
 const put=(prefix:string,value:unknown)=>{const b=Buffer.from(JSON.stringify(value)),sha256=digest(b),artifact=`provenance/qualification/${prefix}-${sha256}.json`;blobs.set(artifact,b);return {artifact,sha256};};
 const test={id:'test/fixture.test.ts',caseSha256:'c'.repeat(64),outcomeSha256:'d'.repeat(64),observedOutcome:`provenance/qualification/${'e'.repeat(64)}.json`};
 const groups=[{ids:CLI_MASKED_IDS,name:'cli-masked',key:'src/admin/registry.ts'},{ids:CLI_SEVEN_IDS,name:'cli-seven',key:'src/admin/registry.ts'},{ids:['GET /api/cli-tools/omp-settings'],name:'cli-settings-omp',key:'package.json'}].map(({ids,name,key})=>{
  const cases=Object.fromEntries(ids.map(id=>[id,{status:200,configured:true}]));
  const oldEffect=put(`${name}-source`,{classification:'research-only-not-qualification',cases,inputSha256:{[key]:digest(oldFile)}}),newEffect=put(`${name}-source`,{classification:'research-only-not-qualification',cases,inputSha256:{[key]:digest(newFile)}});
  const ingress=(effect:{sha256:string})=>{if(name!=='cli-settings-omp')return {schemaVersion:1,classification:'research-only-not-qualification',profile:name,operations:ids,sourceSha256:effect.sha256,httpSha256:'a'.repeat(64),controllerSha256:'b'.repeat(64)};const result=put('omp-result',{status:200}),controller=put('omp-controller',{nativeCapsuleSha256:effect.sha256,resultSha256:result.sha256,groupSha256:effect.sha256});return {schemaVersion:1,classification:'research-only-not-qualification',profile:name,controller,result};};
  return {ids,oldEffect,newEffect,oldIngress:put('ingress',ingress(oldEffect)),newIngress:put('ingress',ingress(newEffect))};
 });
 const operations=groups.flatMap(group=>group.ids.map(operationId=>({operationId,oldEffect:group.oldEffect,newEffect:group.newEffect,oldIngress:group.oldIngress,newIngress:group.newIngress,oldTest:test,newTest:test})));
 const baseline=operations.map(x=>({operationId:x.operationId,effectEvidence:x.oldEffect,ingressEvidence:x.oldIngress,test:x.oldTest}));
 const read=(ref:{artifact:string;sha256:string})=>{const b=blobs.get(ref.artifact);if(!b||digest(b)!==ref.sha256)throw Error('bad evidence');return b;};
 const input=(_name:string,old:boolean)=>old?oldFile:newFile;
 const current=groups.map(g=>({ids:g.ids,effect:g.newEffect,ingress:g.newIngress}));
 return {current,value:{previousRevision:'a'.repeat(40),sourceRevision:'b'.repeat(40),operations},baseline,read,input,blobs,put};
}

test('CLI replacements require all 13 signed source and direct test bindings',()=>{
 const f=replacementFixture();let checked=0;
 expect(validateCliReplacements(f.value,f.baseline,f.read,()=>{checked++;},f.input,f.current).size).toBe(13);expect(checked).toBe(13);
 for(const mutate of [(v:any)=>v.operations.pop(),(v:any)=>{v.operations[1]=structuredClone(v.operations[0]);},(v:any)=>{v.operations[0].operationId='GET /unknown';},(v:any)=>{v.operations[0].oldEffect=v.operations[0].newEffect;},(v:any)=>{v.operations[0].newTest.id='test/other.test.ts';},(v:any)=>{delete v.operations[0].newIngress;}]){const changed=structuredClone(f.value);mutate(changed);expect(()=>validateCliReplacements(changed,f.baseline,f.read,()=>{},f.input,f.current)).toThrow();}
 expect(()=>validateCliReplacements(f.value,f.baseline,f.read,()=>{throw Error('owner denied');},f.input,f.current)).toThrow('owner denied');
 expect(()=>validateCliReplacements(f.value,f.baseline,f.read,()=>{},()=>Buffer.from('changed'),f.current)).toThrow('CLI signed input mismatch');
 const fresh=structuredClone(f.value);fresh.operations[0]!.newTest={...fresh.operations[0]!.newTest,caseSha256:'f'.repeat(64)};const checkedNew=validateCliReplacements(fresh,f.baseline,f.read,()=>{},f.input,f.current).get(fresh.operations[0]!.operationId)!;expect(()=>validateFamilyFreshTest(checkedNew,fresh.operations[0]!.newTest,fresh.operations[0]!.operationId)).not.toThrow();expect(()=>validateFamilyFreshTest(checkedNew,fresh.operations[0]!.oldTest,fresh.operations[0]!.operationId)).toThrow('fresh test mismatch');
 const omp=structuredClone(f.value),selected=omp.operations.find(x=>x.operationId==='GET /api/cli-tools/omp-settings')!,envelope=JSON.parse(f.read(selected.newIngress).toString()),wrongResult=f.put('omp-result',{status:500}),controller=JSON.parse(f.read(envelope.controller).toString());controller.resultSha256=wrongResult.sha256;envelope.result=wrongResult;envelope.controller=f.put('omp-controller',controller);selected.newIngress=f.put('ingress',envelope);expect(()=>validateCliReplacements(omp,f.baseline,f.read,()=>{},f.input,f.current)).toThrow('OMP stock observations changed');

 const changedCase=structuredClone(f.value),row=changedCase.operations[0]!,source=JSON.parse(f.read(row.newEffect).toString());source.cases[row.operationId].status=500;row.newEffect=f.put('changed-source',source);
 expect(()=>validateCliReplacements(changedCase,f.baseline,f.read,()=>{},f.input,f.current)).toThrow();
 const changedHttp=structuredClone(f.value),entry=changedHttp.operations[0]!,receipt=JSON.parse(f.read(entry.newIngress).toString());receipt.httpSha256='b'.repeat(64);entry.newIngress=f.put('ingress',receipt);
 expect(()=>validateCliReplacements(changedHttp,f.baseline,f.read,()=>{},f.input,f.current)).toThrow();
});

test('CLI replacement selects exactly the stale families',()=>{
 for(const unchanged of [['GET /api/cli-tools/omp-settings'], [...CLI_SEVEN_IDS], [...CLI_MASKED_IDS], [...CLI_SEVEN_IDS,...CLI_MASKED_IDS]]){
  const f=replacementFixture(),baseline=structuredClone(f.baseline),value=structuredClone(f.value);
  for(const row of baseline.filter(row=>unchanged.includes(row.operationId))){const old=value.operations.find(item=>item.operationId===row.operationId)!;row.effectEvidence=old.newEffect;row.ingressEvidence=old.newIngress;}
  value.operations=value.operations.filter(item=>!unchanged.includes(item.operationId));
  expect(()=>requireCurrentCliEvidence(baseline,undefined,f.current)).toThrow('stale CLI evidence requires replacements');
  expect(validateCliReplacements(value,baseline,f.read,()=>{},f.input,f.current).size).toBe(13-unchanged.length);
  const missing=structuredClone(value);missing.operations.pop();expect(()=>validateCliReplacements(missing,baseline,f.read,()=>{},f.input,f.current)).toThrow('replacement operation set mismatch');
  const extra=structuredClone(value);extra.operations.push(f.value.operations.find(item=>unchanged.includes(item.operationId))!);expect(()=>validateCliReplacements(extra,baseline,f.read,()=>{},f.input,f.current)).toThrow('replacement operation set mismatch');
  const duplicate=structuredClone(value);duplicate.operations.push(duplicate.operations[0]!);expect(()=>validateCliReplacements(duplicate,baseline,f.read,()=>{},f.input,f.current)).toThrow('replacement operation set mismatch');
 }
});

test('CLI migration accepts only the reviewed reduced producer closure',()=>{
 const f=replacementFixture(),value=structuredClone(f.value),rows=structuredClone(f.baseline),entry=value.operations.find(x=>x.operationId===CLI_MASKED_IDS[0])!;
 const oldSource=JSON.parse(f.read(entry.oldEffect).toString()),newSource=JSON.parse(f.read(entry.newEffect).toString()),oldBytes=Buffer.from('old'),newBytes=Buffer.from('new'),common=Buffer.from('common');
 const family='src/admin/source-cli-settings-reads.ts',harness='test/fixtures/cli-settings/route-harness.ts',source='test/cli-masked-source.test.ts';
 oldSource.inputSha256={[family]:digest(common),[harness]:digest(common),[source]:digest(oldBytes),'src/admin/registry.ts':digest(oldBytes),'src/admin/source-cli-settings-contracts.ts':digest(oldBytes)};
 newSource.inputSha256={[family]:digest(common),[harness]:digest(common),[source]:digest(newBytes)};
 const oldRef=f.put('cli-masked-source',oldSource),newRef=f.put('cli-masked-source',newSource),a=JSON.parse(f.read(entry.oldIngress).toString()),b=JSON.parse(f.read(entry.newIngress).toString());a.sourceSha256=oldRef.sha256;b.sourceSha256=newRef.sha256;const oldIngress=f.put('ingress',a),newIngress=f.put('ingress',b);
 for(const item of value.operations.filter(x=>CLI_MASKED_IDS.includes(x.operationId as typeof CLI_MASKED_IDS[number]))){item.oldEffect=oldRef;item.newEffect=newRef;item.oldIngress=oldIngress;item.newIngress=newIngress;const row=rows.find(x=>x.operationId===item.operationId)!;row.effectEvidence=oldRef;row.ingressEvidence=oldIngress;}
 const input=(name:string,old:boolean)=>name===family||name===harness?common:old?oldBytes:newBytes;
 expect(validateCliReplacements(value,rows,f.read,()=>{},input,f.current).size).toBe(13);
 const bad=structuredClone(value),target=bad.operations.find(x=>x.operationId===CLI_MASKED_IDS[0])!,changed=JSON.parse(f.read(target.newEffect).toString());changed.inputSha256['unreviewed.ts']=digest(newBytes);const changedRef=f.put('cli-masked-source',changed),changedIngress=JSON.parse(f.read(target.newIngress).toString());changedIngress.sourceSha256=changedRef.sha256;const changedIngressRef=f.put('ingress',changedIngress);for(const item of bad.operations.filter(x=>CLI_MASKED_IDS.includes(x.operationId as typeof CLI_MASKED_IDS[number]))){item.newEffect=changedRef;item.newIngress=changedIngressRef;}
 expect(()=>validateCliReplacements(bad,rows,f.read,()=>{},input,f.current)).toThrow('unexpected CLI migration input closure');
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


test('discovery accepts only bounded cold traffic count drift',()=>{
 const previous=JSON.parse(readFileSync('provenance/qualification/discovery-native-f2e6f8ed658f5d346cce48c10f17dae69699df8bf83243ff35f076f5ad82b8bb.json','utf8')).observations;
 const current=JSON.parse(readFileSync(`provenance/qualification/discovery-native-${DISCOVERY_NATIVE_SHA256}.json`,'utf8')).observations;
 expect(sameDiscoveryObservations(previous,current)).toBe(true);
 const count=structuredClone(current);count[0].cases.catalog.changes=8;
 expect(()=>sameDiscoveryObservations(previous,count)).toThrow('invalid discovery traffic attribution');
 const tables=structuredClone(current);tables[0].cases.catalog.changedTables=[];
 expect(()=>sameDiscoveryObservations(previous,tables)).toThrow('invalid discovery traffic attribution');
 const changed=structuredClone(current);changed[0].cases.catalog.status=599;
 expect(sameDiscoveryObservations(previous,changed)).toBe(false);
});

test('effect-only replacements require complete owned families and unchanged native observations',()=>{
 const groups=[
  {name:'settings-read-native', ids:Object.keys(SETTINGS_READ_IDENTITIES),old:'d2a95bf28b5bdbef1b18d59e5be5af693edba4890c1f20c21c13f05c9eeb82b1',fresh:'10d119a8c22f3ebd3301448aeac822417bf50b6ab5e393cdf9563e256f7c60b0'},
  {name:'management-read-native',ids:Object.keys(MANAGEMENT_CONFIG_IDENTITIES),old:'ed9c2f633927f244445068bafbbbabf57fb709619cf05394081d4fa840b7e710',fresh:'9c929b4736f1103ef887d7d78d5190e870d4a3836ac60cd4c8183fda0dfa68f8'},
  {name:'stored-usage-direct-native',ids:Object.keys(STORED_USAGE_IDENTITIES),old:'8f684e37a58b209aafa5bb311503a3d7969edba9c6ce127a9d5012735da104db',fresh:'20875cb787316742b23723b3d18ffa3bb9e2426c8d75d2883ff26427ec80655c'},
 ];
 const oldTest={id:'test/example.test.ts',caseSha256:'c'.repeat(64),outcomeSha256:'d'.repeat(64),observedOutcome:`provenance/qualification/${'e'.repeat(64)}.json`};
 const ref=(name:string,sha:string)=>({artifact:`provenance/qualification/${name}-${sha}.json`,sha256:sha});
 const baseline=groups.flatMap(g=>g.ids.map(operationId=>({operationId,effectEvidence:ref(g.name,g.old),test:oldTest})));
 const operations=groups.flatMap(g=>g.ids.map(operationId=>({operationId,oldEffect:ref(g.name,g.old),newEffect:ref(g.name,g.fresh),oldTest,newTest:oldTest})));
 const data={sourceRevision:revision,operations},overrides=new Map<string,Buffer>();
 const read=(r:{artifact:string})=>overrides.get(r.artifact)??readFileSync(r.artifact);
 let owners=0;expect(validateEffectOnlyReplacements(data,baseline,read,()=>{owners++;}).size).toBe(12);expect(owners).toBe(12);
 for(const mutate of [(x:any)=>x.operations.pop(),(x:any)=>x.operations[0].operationId='GET /unknown',(x:any)=>x.operations[0].newEffect=x.operations[0].oldEffect,(x:any)=>x.operations[0].oldTest.id='test/other.test.ts']){
  const x=structuredClone(data);mutate(x);expect(()=>validateEffectOnlyReplacements(x,baseline,read,()=>{})).toThrow();
 }
 expect(()=>validateEffectOnlyReplacements(data,baseline,read,()=>{throw Error('owner rejected');})).toThrow('owner rejected');
 const modified=structuredClone(data),rows=structuredClone(baseline),entry=modified.operations[0]!,old=JSON.parse(read(entry.oldEffect).toString());old.observations[0].status=599;
 const bytes=Buffer.from(JSON.stringify(old)),sha=digest(bytes),oldRef=ref(groups[0]!.name,sha);overrides.set(oldRef.artifact,bytes);
 for(const op of modified.operations.filter(x=>x.oldEffect.artifact===entry.oldEffect.artifact)){rows.find(row=>row.operationId===op.operationId)!.effectEvidence=oldRef;op.oldEffect=oldRef;}
 expect(()=>validateEffectOnlyReplacements(modified,rows,read,()=>{})).toThrow('effect-only observations or inputs changed');
 const one=groups[0]!, mixed=structuredClone(baseline);for(const row of mixed)if(!one.ids.includes(row.operationId)){const op=operations.find(x=>x.operationId===row.operationId)!;row.effectEvidence=op.newEffect;}
 expect(validateEffectOnlyReplacements({sourceRevision:revision,operations:operations.filter(x=>one.ids.includes(x.operationId))},mixed,read,()=>{}).size).toBe(5);
 expect(()=>validateEffectOnlyReplacements(data,mixed,read,()=>{})).toThrow('incomplete effect-only replacement set');
});

test('additional families require complete signed references and preserve target observations',()=>{
 const groups=[
  {name:'compression-config-native',ids:Object.keys(COMPRESSION_CONFIG_IDENTITIES),old:'73e77f2d779fa6fdf22da339f5bcceea30f8bef07ae5bc578df095796d84b0ad',fresh:'8b3a73ff6139338c7437ca8d022eff26ff06e06962463628381891dde069d55e',oldIngress:'9513933f2afff44271ac023a45719249d952a83a59675ab8a241cac85d76b89a',ingress:'e0eb48c481ab63e94d9e5ade945e669fc6563773c35a8da2a7e915ae80b2adcb'},
  {name:'usage-models-direct-native',ids:Object.keys(USAGE_MODELS_IDENTITIES),old:'31e8b219ac9a44850f1e2d4f04550a6619f99cc724e51e32a880dff846867fba',fresh:'b396c30521352764747ec87d4ba6d6f1270cd919f14480536304544ff55ca42b',oldIngress:'c372dbc80e2aebc37d97c7cb3e5abf39aef00de759d51c1f0ddfad55a5fa5ca1',ingress:'0a0838fbe8f68cec749061d38c8a1dbdf18e55957bd1149f3f6493f947e1c804'},
  {name:'vscode-catalog-native',ids:VSCODE_IDS,old:'2bf626c3ba25161f39ce6ffd2389a4cecafb519d5a8f580e00f95e4055a3aac8',fresh:VSCODE_NATIVE,oldIngress:'750cecb74f46f9cde377beab3acadb615249ff6839032314c55aa8593be5a6a2',ingress:VSCODE_INGRESS},
 ];
 const oldTest={id:'test/example.test.ts',caseSha256:'c'.repeat(64),outcomeSha256:'d'.repeat(64),observedOutcome:`provenance/qualification/${'e'.repeat(64)}.json`},ref=(name:string,sha:string)=>({artifact:`provenance/qualification/${name}-${sha}.json`,sha256:sha});
 const baseline=groups.flatMap(g=>g.ids.map(operationId=>({operationId,effectEvidence:ref(g.name,g.old),ingressEvidence:ref('ingress',g.oldIngress),test:oldTest})));
 const operations=groups.flatMap(g=>g.ids.map(operationId=>({operationId,oldEffect:ref(g.name,g.old),newEffect:ref(g.name,g.fresh),oldIngress:ref('ingress',g.oldIngress),newIngress:ref('ingress',g.ingress),oldTest,newTest:oldTest})));
 const value={sourceRevision:revision,operations},read=(r:{artifact:string})=>readFileSync(r.artifact);let owners=0;
 expect(validateAdditionalReplacements(value,baseline,read,()=>owners++).size).toBe(10);expect(owners).toBe(10);
 for(const mutate of [(x:any)=>x.operations.pop(),(x:any)=>x.operations[0].operationId='GET /unknown',(x:any)=>x.operations[0].newIngress=x.operations[0].oldIngress,(x:any)=>x.operations[0].oldTest.id='test/wrong.test.ts']){const x=structuredClone(value);mutate(x);expect(()=>validateAdditionalReplacements(x,baseline,read,()=>{})).toThrow();}
 expect(()=>validateAdditionalReplacements(value,baseline,read,()=>{throw Error('owner rejected');})).toThrow('owner rejected');
 const old=JSON.parse(readFileSync(ref(groups[2]!.name,groups[2]!.old).artifact,'utf8')),fresh=JSON.parse(readFileSync(ref(groups[2]!.name,groups[2]!.fresh).artifact,'utf8'));
 expect(sameAdditionalSource(old,fresh,true)).toBe(true);
 const target=structuredClone(fresh);target.observations[0].cases.normal_models.status=500;expect(sameAdditionalSource(old,target,true)).toBe(false);
 const attribution=structuredClone(fresh);attribution.observations[0].cases.models_get.changedTables=['settings'];expect(()=>sameAdditionalSource(old,attribution,true)).toThrow('invalid vscode traffic attribution');
 const high=structuredClone(fresh);high.observations[0].cases.models_get.changes=5;expect(()=>sameAdditionalSource(old,high,true)).toThrow('invalid vscode traffic attribution');
 const changed=structuredClone(fresh);changed.inputSha256['scripts/pinned-ingress.py']='0'.repeat(64);expect(sameAdditionalSource(old,changed,true)).toBe(false);
 const first=groups[0]!,mixed=structuredClone(baseline);for(const row of mixed)if(!first.ids.includes(row.operationId)){const op=operations.find(x=>x.operationId===row.operationId)!;row.effectEvidence=op.newEffect;row.ingressEvidence=op.newIngress;}
 expect(validateAdditionalReplacements({sourceRevision:revision,operations:operations.filter(x=>first.ids.includes(x.operationId))},mixed,read,()=>{}).size).toBe(3);
});


test('assembler-only fixes preserve evidence and reject runtime or fixture drift', () => {
  expect(() => validateAssemblyToolChanges(['scripts/assemble-qualification-candidate.ts'])).not.toThrow();
  for (const path of ['src/index.ts', 'package.json', 'test/provider-inference-candidates.test.ts']) {
    expect(() => validateAssemblyToolChanges([path])).toThrow();
  }
});

test('provider builder proof must bind its bytes, operation, and test', () => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'omp-builder-proof-'));
  try {
    const operationId = 'POST /api/v1/responses';
    const test = {id: 'test/provider-inference-candidates.test.ts'};
    const bytes = Buffer.from(JSON.stringify({kind: 'provider-inference', operationId, test}));
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const artifact = `provenance/qualification/provider-inference-${sha256}.json`;
    const row = {operationId, test, executionEvidence: {artifact, sha256}};
    mkdirSync(join(directory, 'provenance', 'qualification'), {recursive: true});
    writeFileSync(join(directory, artifact), bytes);
    expect(readBuiltProviderProof(directory, row)).toEqual(bytes);
    expect(() => readBuiltProviderProof(directory, {...row, operationId: 'other'})).toThrow();
    expect(() => readBuiltProviderProof(directory, {...row, test: {}})).toThrow();
    expect(() => readBuiltProviderProof(directory, {...row, executionEvidence: {artifact: '../other', sha256}})).toThrow();
    writeFileSync(join(directory, artifact), Buffer.concat([bytes, Buffer.from(' ')]));
    expect(() => readBuiltProviderProof(directory, row)).toThrow();
  } finally {
    rmSync(directory, {recursive: true, force: true});
  }
});


function tryFixtureSymlink(target: string, path: string, type: 'file' | 'dir'): boolean {
  try {
    symlinkSync(target, path, type);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (process.platform === 'win32' && ['EPERM', 'EACCES', 'ENOSYS', 'ENOTSUP', 'EOPNOTSUPP'].includes(code ?? '')) return false;
    throw error;
  }
}

test('existing provider proof rejects dangling links and non-ordinary ancestors', () => {
  const directory = mkdtempSync(join(realpathSync(tmpdir()), 'omp-proof-existing-'));
  const proof = Buffer.from('proof');
  const path = join(directory, 'proof.json');
  try {
    expect(() => validateExistingProviderProof(path, proof)).not.toThrow();
    if (tryFixtureSymlink(join(directory, 'missing'), path, 'file')) {
      expect(() => validateExistingProviderProof(path, proof)).toThrow();
      rmSync(path);
    }
    writeFileSync(path, proof);
    expect(() => validateExistingProviderProof(path, proof)).not.toThrow();
    expect(() => validateExistingProviderProof(path, Buffer.from('different'))).toThrow();
    rmSync(path);
    mkdirSync(path);
    expect(() => validateExistingProviderProof(path, proof)).toThrow();
    mkdirSync(join(directory, 'real'));
    if (tryFixtureSymlink(join(directory, 'real'), join(directory, 'link'), 'dir')) {
      expect(() => validateExistingProviderProof(join(directory, 'link', 'proof.json'), proof)).toThrow();
    }
  } finally { rmSync(directory, {recursive: true, force: true}); }
});


test('provider proof refresh preserves the route, runtime, fixture and direct outcome', () => {
  const dispatch = 'scripts/verify-qualification.ts';
  const previous = {kind: 'provider-inference', operationId: 'POST /api/v1/responses',
    test: {id: 'test/provider-inference-candidates.test.ts', caseSha256: 'a', outcomeSha256: 'b'},
    runtimeInputs: {provider: 'x'}, fixtureInputs: {[dispatch]: 'c', driver: 'y'}};
  const next = {...previous, test: {...previous.test, caseSha256: 'd'}, fixtureInputs: {...previous.fixtureInputs, [dispatch]: 'e'}};
  expect(() => validateProviderProofRefresh(previous, next, 'e')).not.toThrow();
  for (const change of [{operationId: 'POST /other'}, {runtimeInputs: {}}, {fixtureInputs: {[dispatch]: 'e'}},
    {fixtureInputs: {...next.fixtureInputs, driver: 'changed'}}, {test: {...next.test, outcomeSha256: 'changed'}}]) {
    expect(() => validateProviderProofRefresh(previous, {...next, ...change}, 'e')).toThrow();
  }
  expect(() => validateProviderProofRefresh(previous, next, 'wrong')).toThrow();
});
