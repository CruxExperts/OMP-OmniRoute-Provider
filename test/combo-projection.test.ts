import {expect,test} from 'bun:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {getOperation} from '../src/admin/registry.ts';
import {COMBO_EXPORT_ID,comboExportContract} from '../src/admin/source-combo-export.ts';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {projectionFacts} from './fixtures/combo-projection/project.ts';
import {projectionHarness} from '../scripts/combo-projection-stage.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';

test('the real client projection reports only synthetic shape and redaction facts',()=>{
 const base=getOperation(COMBO_EXPORT_ID)!,descriptor={...base,...comboExportContract(operationContractTemplate(COMBO_EXPORT_ID) as unknown as OperationSourceContract)};
 const body={_meta:{version:'omniroute-combos-v1',exportedAt:'2026-01-01T00:00:00.000Z'},combos:[{name:'fixture-visible',models:['openrouter/fixture-free:free','openai/fixture-paid'],config:{apiKey:'fixture-private-marker'}}]};
 expect(projectionFacts(body,descriptor)).toEqual({versionMatched:true,comboCount:1,modelCount:2,freePresent:true,paidPresent:true,privateDataAbsent:true});expect(()=>projectionFacts({...body,combos:[]},descriptor)).toThrow();
});
test('native and stock stages embed the same reproducible client projector and descriptor',()=>{const parent=mkdtempSync(resolve(tmpdir(),'combo-projection-test-'));try{const a=projectionHarness(process.cwd(),parent),b=projectionHarness(process.cwd(),parent);expect(a.bundleSha256).toBe(b.bundleSha256);expect(a.descriptorSha256).toBe(b.descriptorSha256);expect(a.nativeSha256).toBe(b.nativeSha256);expect(a.driverSha256).toBe(b.driverSha256);expect(a.inputs).toEqual(b.inputs);expect(a.graph).toEqual(b.graph);expect(Object.keys(a.inputs)).toContain('src/admin/source-key-groups-reads.ts');expect(Object.keys(a.inputs)).toContain('src/admin/source-usage-reporting.ts');expect(Object.keys(a.inputs)).toContain('src/admin/source-eval-reads.ts');expect(Object.keys(a.inputs)).toContain('src/admin/source-teams-read.ts');expect(a.native).toContain('projectionFacts(body,projectionDescriptor)');expect(a.stock).toContain('projectionFacts(r.body,projectionDescriptor)');}finally{rmSync(parent,{recursive:true,force:true})}});

test('retained native and stock projections require both separately observed modes',async()=>{
 const {readFileSync}=await import('node:fs');const {COMBO_PROJECTION_NATIVE,COMBO_PROJECTION_HTTP,COMBO_PROJECTION_CONTROLLER,validateComboProjectionNative,validateComboProjectionStock,validateComboProjectionResearch}=await import('../scripts/combo-projection-evidence.ts');
 const load=(lane:string,digest:string)=>readFileSync(`provenance/qualification/combo-projection-${lane}-${digest}.json`),native=JSON.parse(load('native',COMBO_PROJECTION_NATIVE).toString()),http=load('http',COMBO_PROJECTION_HTTP),controller=JSON.parse(load('controller',COMBO_PROJECTION_CONTROLLER).toString());validateComboProjectionResearch(process.cwd());
 const p=JSON.parse(readFileSync('provenance/qualification/combo-projection-refresh-c0c18df026a48435666f8cd6f5c07c132258a2c8309ec095a8b7f4276f272522.json','utf8'));{const c=structuredClone(native);c.observations[0].cases.export.normal.projection.modelCount=1;expect(()=>validateComboProjectionNative(c,process.cwd(),p.nativeFixtureSha256)).toThrow();const d=structuredClone(native);d.observations[1].cases.export.filtered.projection.paidPresent=true;expect(()=>validateComboProjectionNative(d,process.cwd(),p.nativeFixtureSha256)).toThrow();const bad=JSON.parse(http.toString());bad.cases.export.filtered.projection.modelCount=2;const bytes=Buffer.from(JSON.stringify(bad));const {createHash}=require('node:crypto');const modifiedController={...controller,resultSha256:createHash('sha256').update(bytes).digest('hex')};expect(()=>validateComboProjectionStock(modifiedController,bytes,native,COMBO_PROJECTION_NATIVE,p.driverSha256,controller.groupSha256)).toThrow();}
});
