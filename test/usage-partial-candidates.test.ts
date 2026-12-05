import {expect,test} from 'bun:test';
import {validateFamilyCandidate} from '../scripts/assemble-qualification-candidate.ts';
import {usageCacheHealthEnvelope} from '../scripts/build-usage-cache-health-candidate.ts';
import {usageReportingEnvelope} from '../scripts/build-usage-reporting-candidate.ts';
const revision='a'.repeat(40),inventory='b'.repeat(64);
test('incomplete analytics cannot be assembled while covered cache health and history can',()=>{
 const cache=usageCacheHealthEnvelope(revision,inventory,[{operationId:'GET /api/usage/cache-health'}]);expect(validateFamilyCandidate(cache,revision,inventory)).toBe(cache);
 const analytics=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'},{operationId:'GET /api/usage/analytics'}],'all');expect(()=>validateFamilyCandidate(analytics,revision,inventory)).toThrow('scoped research');
 expect(()=>usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/analytics'}],'history')).toThrow();
 const history=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'}],'history');expect(validateFamilyCandidate(history,revision,inventory)).toBe(history);
});
