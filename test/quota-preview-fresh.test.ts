import {expect,test} from 'bun:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {stageQuotaPreview} from '../scripts/quota-preview-native-stage.ts';
import {validateFreshUsageReportingNative} from '../scripts/usage-reporting-fresh.ts';
import {validateFreshQuotaStock} from '../scripts/quota-groups-fresh.ts';
import {QUOTA_PREVIEW_NATIVE,QUOTA_PREVIEW_HTTP,QUOTA_PREVIEW_CONTROLLER,validateQuotaPreviewResearch} from '../scripts/quota-preview-evidence.ts';
const read=(name:string)=>readFileSync(`provenance/qualification/${name}`),native=JSON.parse(read(`quota-preview-native-${QUOTA_PREVIEW_NATIVE}.json`).toString()),bytes=read(`quota-preview-http-${QUOTA_PREVIEW_HTTP}.json`),result=JSON.parse(bytes.toString()),controller=JSON.parse(read(`quota-preview-controller-${QUOTA_PREVIEW_CONTROLLER}.json`).toString());
test('preview receipts bind actual fail-open, blocked and authentication observations',()=>{
 expect(()=>validateQuotaPreviewResearch(process.cwd())).not.toThrow();const parent=mkdtempSync(resolve(tmpdir(),'quota-preview-test-'));try{const {stage}=stageQuotaPreview(process.cwd(),parent);expect(()=>validateFreshUsageReportingNative(native,native,stage)).not.toThrow();const bad=structuredClone(native);bad.observations[0].cases.previewFailOpen.projection.decision='block';expect(()=>validateFreshUsageReportingNative(bad,native,stage)).toThrow();}finally{rmSync(parent,{recursive:true,force:true});}expect(()=>validateFreshQuotaStock(controller,bytes,controller,result,QUOTA_PREVIEW_NATIVE,controller.driverSha256,controller.groupSha256)).not.toThrow();const wrong=structuredClone(result);wrong.auth.preview.invalid=200;expect(()=>validateFreshQuotaStock(controller,bytes,controller,wrong,QUOTA_PREVIEW_NATIVE,controller.driverSha256,controller.groupSha256)).toThrow();
});
