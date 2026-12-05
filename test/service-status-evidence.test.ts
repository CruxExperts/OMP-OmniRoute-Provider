import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateServiceStatusResearch, SERVICE_STATUS_HTTP, SERVICE_STATUS_CONTROLLER } from '../scripts/service-status-evidence.ts';
import { validateFreshServiceStatus, verifyFreshServiceStatus } from '../scripts/service-status-fresh.ts';
const read=(prefix:string,digest:string)=>readFileSync(`provenance/qualification/service-status-${prefix}-${digest}.json`),bytes=read('result',SERVICE_STATUS_HTTP),result=JSON.parse(bytes.toString()),controller=JSON.parse(read('controller',SERVICE_STATUS_CONTROLLER).toString()),sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),driverSha=sha(readFileSync('test/fixtures/service-status/http-driver.mjs'));
test('native and stock receipts bind all seven operations and failures',()=>{expect(()=>validateServiceStatusResearch(process.cwd())).not.toThrow();expect(()=>validateFreshServiceStatus(controller,bytes,result,driverSha)).not.toThrow();
 for(const changed of [{...controller,network:'host'},{...controller,removed:false},{...controller,driverSha256:'0'.repeat(64)}])expect(()=>validateFreshServiceStatus(changed,bytes,result,driverSha)).toThrow();
 for(const mutate of [(v:any)=>{delete v.cases[Object.keys(v.cases)[0]!];},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].missingRows=1;},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].faultStatus=200;}]){const altered=structuredClone(result);mutate(altered);const data=Buffer.from(JSON.stringify(altered));expect(()=>validateFreshServiceStatus({...controller,resultSha256:sha(data)},data,result,driverSha)).toThrow();}
});
test('fresh replay rejects partial or nonverified selection',()=>{expect(verifyFreshServiceStatus([],process.cwd())).toBe(0);expect(()=>verifyFreshServiceStatus([{operationId:'GET /api/services/bifrost/status',status:'verified'}],process.cwd())).toThrow();});
