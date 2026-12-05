import {expect,test} from 'bun:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {stageQuotaReadVariants} from '../scripts/quota-read-variants-native-stage.ts';
import {validateFreshUsageReportingNative} from '../scripts/usage-reporting-fresh.ts';
import {validateFreshQuotaStock} from '../scripts/quota-groups-fresh.ts';
import {QUOTA_VARIANT_NATIVE,QUOTA_VARIANT_HTTP,QUOTA_VARIANT_CONTROLLER,validateQuotaListLogResearch} from '../scripts/quota-pool-list-log-evidence.ts';
const read=(name:string)=>readFileSync(`provenance/qualification/${name}`),native=JSON.parse(read(`quota-read-variants-native-${QUOTA_VARIANT_NATIVE}.json`).toString()),bytes=read(`quota-read-variants-http-${QUOTA_VARIANT_HTTP}.json`),result=JSON.parse(bytes.toString()),controller=JSON.parse(read(`quota-read-variants-controller-${QUOTA_VARIANT_CONTROLLER}.json`).toString());
test('expanded native and stock receipts reject changed limit, source and auth evidence',()=>{
 expect(()=>validateQuotaListLogResearch(process.cwd())).not.toThrow();const parent=mkdtempSync(resolve(tmpdir(),'quota-variants-test-'));try{const {stage}=stageQuotaReadVariants(process.cwd(),parent);expect(()=>validateFreshUsageReportingNative(native,native,stage)).not.toThrow();const bad=structuredClone(native);bad.observations[0].cases.logLarge.projection.count=199;expect(()=>validateFreshUsageReportingNative(bad,native,stage)).toThrow();}finally{rmSync(parent,{recursive:true,force:true});}expect(()=>validateFreshQuotaStock(controller,bytes,controller,result,QUOTA_VARIANT_NATIVE,controller.driverSha256,controller.groupSha256)).not.toThrow();const wrong=structuredClone(result);wrong.auth.log.invalid=200;expect(()=>validateFreshQuotaStock(controller,bytes,controller,wrong,QUOTA_VARIANT_NATIVE,controller.driverSha256,controller.groupSha256)).toThrow();
});
