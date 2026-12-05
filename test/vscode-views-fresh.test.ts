import {test,expect} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateFreshVscodeViewsObservation,verifyFreshVscodeViews} from '../scripts/vscode-views-fresh.ts';
import {VSCODE_VIEW_HTTP,VSCODE_VIEW_CONTROLLER,VSCODE_VIEW_IDS} from '../scripts/vscode-views-evidence.ts';
const result=readFileSync(`provenance/qualification/vscode-views-http-${VSCODE_VIEW_HTTP}.json`),reference=JSON.parse(result.toString()),controller=JSON.parse(readFileSync(`provenance/qualification/vscode-views-controller-${VSCODE_VIEW_CONTROLLER}.json`,'utf8')),driver=controller.driverSha256;
test('fresh proof rejects altered auth, redirect, controller and partial groups',()=>{
 expect(()=>validateFreshVscodeViewsObservation(controller,result,reference,driver)).not.toThrow();
 for(const mutate of [(r:any)=>r.cases.raw_tags.invalidStatus=200,(r:any)=>r.redirectProof.normal.locationContainsCredential=false,(r:any)=>r.slugVariants.version.projection.value='other']){const r=structuredClone(reference);mutate(r);const bytes=Buffer.from(JSON.stringify(r));const c={...controller,resultSha256:createHash('sha256').update(bytes).digest('hex')};expect(()=>validateFreshVscodeViewsObservation(c,bytes,reference,driver)).toThrow();}
 expect(()=>validateFreshVscodeViewsObservation({...controller,network:'host'},result,reference,driver)).toThrow();expect(()=>verifyFreshVscodeViews([{operationId:VSCODE_VIEW_IDS[0],status:'verified'}],process.cwd())).toThrow();
});
