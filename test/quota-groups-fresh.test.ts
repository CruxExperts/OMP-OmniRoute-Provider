import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {QUOTA_NATIVE,QUOTA_HTTP,QUOTA_CONTROLLER} from '../scripts/quota-groups-evidence.ts';
import {validateQuotaReadStock} from '../scripts/quota-read-observation.ts';
import {validateFreshQuotaStock,verifyFreshQuotaGroups} from '../scripts/quota-groups-fresh.ts';
const read=(name:string)=>readFileSync(`provenance/qualification/${name}`),native=JSON.parse(read(`quota-read-native-${QUOTA_NATIVE}.json`).toString()),resultBytes=read(`quota-read-http-${QUOTA_HTTP}.json`),result=JSON.parse(resultBytes.toString()),controller=JSON.parse(read(`quota-read-controller-${QUOTA_CONTROLLER}.json`).toString());
test('fresh quota verification rejects changed auth, native matching and image identity',()=>{
 expect(()=>validateQuotaReadStock(native,result,controller)).not.toThrow();for(const mutate of [(r:any)=>r.auth.groups.anonymous=200,(r:any)=>r.cases.groups.nativeMatched=false,(r:any)=>r.cases.fault_quota_groups_groups.leaked=false]){const bad=structuredClone(result);mutate(bad);expect(()=>validateQuotaReadStock(native,bad,controller)).toThrow();}const bad=structuredClone(controller);bad.manifest='sha256:'+ '0'.repeat(64);expect(()=>validateQuotaReadStock(native,result,bad)).toThrow();expect(verifyFreshQuotaGroups([],process.cwd())).toBe(0);
});
test('fresh stock verifier binds exact receipts and fixture driver',()=>{
 const sha=(x:Uint8Array|string)=>createHash('sha256').update(x).digest('hex'),groupSha=controller.groupSha256;expect(()=>validateFreshQuotaStock(controller,resultBytes,controller,result,QUOTA_NATIVE,controller.driverSha256,groupSha)).not.toThrow();expect(()=>validateFreshQuotaStock(controller,resultBytes,controller,result,QUOTA_NATIVE,'0'.repeat(64),groupSha)).toThrow();expect(sha(resultBytes)).toBe(QUOTA_HTTP);expect(canonicalizeJson(result.auth.groups)).toBe(canonicalizeJson({anonymous:401,invalid:403}));
});
