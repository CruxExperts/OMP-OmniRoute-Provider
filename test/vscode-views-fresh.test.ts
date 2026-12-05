import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateFreshVscodeViewsObservation,verifyFreshVscodeViews} from '../scripts/vscode-views-fresh.ts';
import {validateFreshVscodeViewsNative,validateVscodeViewsFault} from '../scripts/vscode-views-native-replay.ts';
import {VSCODE_VIEW_HTTP,VSCODE_VIEW_CONTROLLER,VSCODE_VIEW_IDS} from '../scripts/vscode-views-evidence.ts';
const result=readFileSync(`provenance/qualification/vscode-views-http-${VSCODE_VIEW_HTTP}.json`),reference=JSON.parse(result.toString()),controller=JSON.parse(readFileSync(`provenance/qualification/vscode-views-controller-${VSCODE_VIEW_CONTROLLER}.json`,'utf8')),driver=controller.driverSha256;
test('fresh proof rejects altered auth, redirect, controller and partial groups',()=>{
 expect(()=>validateFreshVscodeViewsObservation(controller,result,reference,driver)).not.toThrow();
 for(const mutate of [(r:any)=>r.cases.raw_tags.invalidStatus=200,(r:any)=>r.redirectProof.normal.locationContainsCredential=false,(r:any)=>r.slugVariants.version.projection.value='other']){const r=structuredClone(reference);mutate(r);const bytes=Buffer.from(JSON.stringify(r));const c={...controller,resultSha256:createHash('sha256').update(bytes).digest('hex')};expect(()=>validateFreshVscodeViewsObservation(c,bytes,reference,driver)).toThrow();}
 expect(()=>validateFreshVscodeViewsObservation({...controller,network:'host'},result,reference,driver)).toThrow();expect(()=>verifyFreshVscodeViews([{operationId:VSCODE_VIEW_IDS[0],status:'verified'}],process.cwd())).toThrow();
});

test('native comparison rejects target drift and foreign source',()=>{
 const native=JSON.parse(readFileSync('provenance/qualification/vscode-catalog-native-88308b4c503154ef9fee798c03adf94bf5e29998d2b973c34655d842884e83d1.json','utf8'));expect(()=>validateFreshVscodeViewsNative(native,native)).not.toThrow();
 for(const mutate of [(v:any)=>v.observations[0].cases.raw_tags.modelCount++, (v:any)=>v.observations[1].cases.normal_version.status=500,(v:any)=>v.observations[0].cases.normal_root.changedTables=['api_keys'],(v:any)=>v.sourceIdentity.effectiveTreeSha256='0'.repeat(64)]){const current=structuredClone(native);mutate(current);expect(()=>validateFreshVscodeViewsNative(current,native)).toThrow();}
});

test('fault evidence requires every observed failure and recovery',()=>{const f=JSON.parse(readFileSync('provenance/qualification/vscode-views-fault-4ed2573171a7a63f06bc14c0a2fb306f42f9836c79e760e9696f276239e66433.json','utf8'));expect(()=>validateVscodeViewsFault(f)).not.toThrow();for(const mutate of [(v:any)=>v.cases.normal_tags.recoveredStatus=500,(v:any)=>v.cases.raw_combos.faultCalls=0,(v:any)=>v.cases.combo_slug.leaked=false,(v:any)=>delete v.cases.raw_root]){const changed=structuredClone(f);mutate(changed);expect(()=>validateVscodeViewsFault(changed)).toThrow();}});
