import {expect,test} from 'bun:test';
import {validateFamilyCandidate} from '../scripts/assemble-qualification-candidate.ts';
import {usageCacheHealthEnvelope} from '../scripts/build-usage-cache-health-candidate.ts';
import {usageReportingEnvelope} from '../scripts/build-usage-reporting-candidate.ts';
const revision='a'.repeat(40),inventory='b'.repeat(64);
test('incomplete analytics and cache health cannot be assembled as complete',()=>{
 for(const candidate of [usageCacheHealthEnvelope(revision,inventory,[{operationId:'GET /api/usage/cache-health'}]),usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'},{operationId:'GET /api/usage/analytics'}],'all')]) expect(()=>validateFamilyCandidate(candidate,revision,inventory)).toThrow('scoped research');
 expect(()=>usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/analytics'}],'history')).toThrow();
 const history=usageReportingEnvelope(revision,inventory,[{operationId:'GET /api/usage/history'}],'history');expect(validateFamilyCandidate(history,revision,inventory)).toBe(history);
});
