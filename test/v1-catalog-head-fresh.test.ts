import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {V1_HEAD_IDS,V1_HEAD_KEY,V1_HEAD_KEY_CONTROLLER} from '../scripts/v1-catalog-head-evidence.ts';
import {validateFreshV1HeadObservation,verifyFreshV1CatalogHeads} from '../scripts/v1-catalog-head-fresh.ts';
const read=(name:string)=>JSON.parse(readFileSync(`provenance/qualification/v1-catalog-head-key-${name==='result'?`result-${V1_HEAD_KEY}`:`controller-${V1_HEAD_KEY_CONTROLLER}`}.json`,'utf8'));
const result=read('result'),controller=read('controller'),driver=readFileSync('test/fixtures/ingress-cohorts/sqlite-read-v1-catalog-head-key/http-driver.mjs'),driverSha=createHash('sha256').update(driver).digest('hex');
const pack=(value:unknown)=>Buffer.from(JSON.stringify(value));
const rebind=(value:unknown)=>{const bytes=pack(value);return {bytes,controller:{...controller,resultSha256:createHash('sha256').update(bytes).digest('hex')}};};
test('fresh HEAD verifier rejects incomplete groups before running a producer',()=>{
 expect(verifyFreshV1CatalogHeads([],process.cwd())).toBe(0);
 expect(()=>verifyFreshV1CatalogHeads([{operationId:V1_HEAD_IDS[0],status:'verified'}],process.cwd())).toThrow();
 expect(()=>verifyFreshV1CatalogHeads(V1_HEAD_IDS.map(id=>({operationId:id,status:'unavailable'})),process.cwd())).toThrow();
 expect(()=>verifyFreshV1CatalogHeads([0,0,1].map(i=>({operationId:V1_HEAD_IDS[i],status:'verified'})),process.cwd())).toThrow();
});
test('fresh HEAD comparison checks all bodies, statuses, producer and isolation',()=>{
 const bytes=readFileSync(`provenance/qualification/v1-catalog-head-key-result-${V1_HEAD_KEY}.json`);
 expect(()=>validateFreshV1HeadObservation(controller,bytes,result,driverSha)).not.toThrow();
 expect(()=>validateFreshV1HeadObservation({...controller,network:'host'},bytes,result,driverSha)).toThrow();
 expect(()=>validateFreshV1HeadObservation({...controller,removed:false},bytes,result,driverSha)).toThrow();
 expect(()=>validateFreshV1HeadObservation({...controller,nativeCapsuleSha256:'0'.repeat(64)},bytes,result,driverSha)).toThrow();
 expect(()=>validateFreshV1HeadObservation({...controller,driverSha256:'0'.repeat(64)},bytes,result,driverSha)).toThrow();
 for(const name of ['models_head','query_head','model_head']){const changed=structuredClone(result);changed.cases[name].empty=false;const x=rebind(changed);expect(()=>validateFreshV1HeadObservation(x.controller,x.bytes,result,driverSha)).toThrow();}
 const rejected=structuredClone(result);rejected.cases.models_head.status=401;const denied=rebind(rejected);expect(()=>validateFreshV1HeadObservation(denied.controller,denied.bytes,result,driverSha)).toThrow();
 const missing=structuredClone(result);delete missing.cases.query_head;const m=rebind(missing);expect(()=>validateFreshV1HeadObservation(m.controller,m.bytes,result,driverSha)).toThrow();
 const timing=structuredClone(result);timing.cases.models_head.changedTables=['proxy_payload_traffic'];timing.rowsUnchanged=false;const t=rebind(timing);expect(()=>validateFreshV1HeadObservation(t.controller,t.bytes,result,driverSha)).not.toThrow();
});
