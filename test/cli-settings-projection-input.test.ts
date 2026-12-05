import {expect,test} from 'bun:test';
import {cliDescriptors} from '../scripts/cli-seven-stage.ts';
import {CLI_MASKED_IDS} from '../src/admin/source-cli-masked.ts';
import {CLI_SEVEN_IDS} from '../src/admin/source-cli-seven.ts';
import {CLI_SETTINGS_IDENTITIES} from '../src/admin/source-cli-settings-reads.ts';
import {getOperation} from '../src/admin/registry.ts';
test('CLI producer descriptors carry only the exact source-bound family identity',()=>{
 for(const ids of [CLI_SEVEN_IDS,CLI_MASKED_IDS]){const descriptors=cliDescriptors(ids);expect(Object.keys(descriptors)).toEqual([...ids]);for(const id of ids){const [sha256,gitBlobSha]=CLI_SETTINGS_IDENTITIES[id]!;expect(descriptors[id]).toEqual({operationId:id,sha256,gitBlobSha});expect(getOperation(id)?.source).toMatchObject({sha256,gitBlobSha});expect(descriptors[id]).not.toHaveProperty('qualification');}}
 expect(()=>cliDescriptors(['GET /api/cli-tools/omp-settings'])).toThrow();expect(()=>cliDescriptors([CLI_SEVEN_IDS[0],CLI_SEVEN_IDS[0]])).toThrow();expect(()=>cliDescriptors(['GET /api/cli-tools/unknown-settings'])).toThrow();
});
