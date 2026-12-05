import { expect, test } from 'bun:test';
import { validateHealthHeadResearch } from '../scripts/health-head-evidence.ts';
import { verifyFreshHealthHead } from '../scripts/health-head-fresh.ts';
test('health HEAD research validates pinned cold/warm and stock records',()=>{expect(()=>validateHealthHeadResearch(process.cwd())).not.toThrow();});
test('fresh verifier ignores unrelated entries and rejects incomplete health selection',()=>{
 expect(verifyFreshHealthHead([],process.cwd())).toBe(0);
 expect(()=>verifyFreshHealthHead([{operationId:'HEAD /api/v1/models/health',status:'unavailable'}],process.cwd())).toThrow();
 expect(()=>verifyFreshHealthHead([{operationId:'HEAD /api/v1/models/health',status:'verified'},{operationId:'HEAD /api/v1/models/health',status:'verified'}],process.cwd())).toThrow();
});
