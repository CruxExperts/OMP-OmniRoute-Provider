import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateServiceTogglesResearch, SERVICE_TOGGLES_HTTP, SERVICE_TOGGLES_CONTROLLER } from '../scripts/service-toggles-evidence.ts';
import { validateFreshServiceToggles, verifyFreshServiceToggles } from '../scripts/service-toggles-fresh.ts';
const read=(prefix:string,digest:string)=>readFileSync(`provenance/qualification/service-toggles-${prefix}-${digest}.json`),bytes=read('result',SERVICE_TOGGLES_HTTP),result=JSON.parse(bytes.toString()),controller=JSON.parse(read('controller',SERVICE_TOGGLES_CONTROLLER).toString()),sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),driverSha=sha(readFileSync('test/fixtures/service-toggles/http-driver.mjs'));
test('native and stock receipts bind all sixteen operations and failures',()=>{expect(()=>validateServiceTogglesResearch(process.cwd())).not.toThrow();expect(()=>validateFreshServiceToggles(controller,bytes,result,driverSha)).not.toThrow();
 for(const changed of [{...controller,network:'host'},{...controller,removed:false},{...controller,driverSha256:'0'.repeat(64)}])expect(()=>validateFreshServiceToggles(changed,bytes,result,driverSha)).toThrow();
 for(const mutate of [(v:any)=>{delete v.cases[Object.keys(v.cases)[0]!];},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].missingRows=1;},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].faultStatus=204;}]){const altered=structuredClone(result);mutate(altered);const data=Buffer.from(JSON.stringify(altered));expect(()=>validateFreshServiceToggles({...controller,resultSha256:sha(data)},data,result,driverSha)).toThrow();}
});
test('fresh replay rejects partial or nonverified selection',()=>{expect(verifyFreshServiceToggles([],process.cwd())).toBe(0);expect(()=>verifyFreshServiceToggles([{operationId:'POST /api/services/9router/auto-start',status:'verified'}],process.cwd())).toThrow();});
