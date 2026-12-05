import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateCompressionCombosResearch, COMPRESSION_COMBOS_HTTP, COMPRESSION_COMBOS_CONTROLLER } from '../scripts/compression-combos-evidence.ts';
import { validateFreshCompressionCombos, verifyFreshCompressionCombos } from '../scripts/compression-combos-fresh.ts';
const read=(prefix:string,digest:string)=>readFileSync(`provenance/qualification/compression-combos-${prefix}-${digest}.json`),bytes=read('result',COMPRESSION_COMBOS_HTTP),result=JSON.parse(bytes.toString()),controller=JSON.parse(read('controller',COMPRESSION_COMBOS_CONTROLLER).toString()),sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),driverSha=sha(readFileSync('test/fixtures/compression-combos/http-driver.mjs'));
test('native and stock receipts bind all three operations and failures',()=>{expect(()=>validateCompressionCombosResearch(process.cwd())).not.toThrow();expect(()=>validateFreshCompressionCombos(controller,bytes,result,driverSha)).not.toThrow();
 for(const changed of [{...controller,network:'host'},{...controller,removed:false},{...controller,driverSha256:'0'.repeat(64)}])expect(()=>validateFreshCompressionCombos(changed,bytes,result,driverSha)).toThrow();
 for(const mutate of [(v:any)=>{delete v.cases[Object.keys(v.cases)[0]!];},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].successStatus=201;},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].faultStatus=200;}]){const altered=structuredClone(result);mutate(altered);const data=Buffer.from(JSON.stringify(altered));expect(()=>validateFreshCompressionCombos({...controller,resultSha256:sha(data)},data,result,driverSha)).toThrow();}
});
test('fresh replay rejects partial or nonverified selection',()=>{expect(verifyFreshCompressionCombos([],process.cwd())).toBe(0);expect(()=>verifyFreshCompressionCombos([{operationId:'GET /api/context/combos',status:'verified'}],process.cwd())).toThrow();});
