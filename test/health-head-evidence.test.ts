import { expect, test } from 'bun:test';
import { validateHealthHeadResearch } from '../scripts/health-head-evidence.ts';
import { verifyFreshHealthHead } from '../scripts/health-head-fresh.ts';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { validateHeldBodylessStock } from './fixtures/held-bodyless/stock/fresh.ts';
import { V1_CATALOG_NATIVE } from '../scripts/v1-catalog-evidence.ts';
test('health HEAD research validates pinned cold/warm and stock records',()=>{expect(()=>validateHealthHeadResearch(process.cwd())).not.toThrow();});
test('current health stock evidence rejects altered native or isolation binding',()=>{
 const result=readFileSync('test/fixtures/held-bodyless/stock/result.json'),driver=readFileSync('test/fixtures/held-bodyless/stock/http-driver.mjs'),sha=createHash('sha256').update(driver).digest('hex');
 const controller=JSON.parse(readFileSync('provenance/qualification/health-head-controller-03a281324c7056675d081d150f4cbd62b17f72ca53cdb10d330a3cfaa6dbaadc.json','utf8'));
 const binding={anchor:V1_CATALOG_NATIVE,group:'4f412e64db2216268a4284dc4ac38d669719e6419b5069179a54972b047fdb06'};
 expect(()=>validateHeldBodylessStock(controller,result,sha,binding)).not.toThrow();
 expect(()=>validateHeldBodylessStock({...controller,nativeCapsuleSha256:'0'.repeat(64)},result,sha,binding)).toThrow();
 expect(()=>validateHeldBodylessStock({...controller,network:'host'},result,sha,binding)).toThrow();
});
test('fresh verifier ignores unrelated entries and rejects incomplete health selection',()=>{
 expect(verifyFreshHealthHead([],process.cwd())).toBe(0);
 expect(()=>verifyFreshHealthHead([{operationId:'HEAD /api/v1/models/health',status:'unavailable'}],process.cwd())).toThrow();
 expect(()=>verifyFreshHealthHead([{operationId:'HEAD /api/v1/models/health',status:'verified'},{operationId:'HEAD /api/v1/models/health',status:'verified'}],process.cwd())).toThrow();
});
