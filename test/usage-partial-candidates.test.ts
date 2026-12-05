import {expect,test} from 'bun:test';
import {validateFamilyCandidate} from '../scripts/assemble-qualification-candidate.ts';
import {usageCacheHealthEnvelope} from '../scripts/build-usage-cache-health-candidate.ts';
import {usageReportingEnvelope} from '../scripts/build-usage-reporting-candidate.ts';
const revision='a'.repeat(40),inventory='b'.repeat(64);
test('source-backed analytics, cache health and history envelopes can be assembled',()=>{
 const cache=usageCacheHealthEnvelope(revision,inventory,[{operationId:'GET /api/usage/cache-health'}]);expect(validateFamilyCandidate(cache,revision,inventory)).toBe(cache);
 const analytics=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'},{operationId:'GET /api/usage/analytics'}],'all');expect(validateFamilyCandidate(analytics,revision,inventory)).toBe(analytics);
 expect(()=>usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/analytics'}],'history')).toThrow();
 const addition=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/analytics'}],'analytics');
 expect(validateFamilyCandidate(addition,revision,inventory)).toBe(addition);
 expect(()=>usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'}],'analytics')).toThrow();
 const history=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'}],'history');expect(validateFamilyCandidate(history,revision,inventory)).toBe(history);
});
