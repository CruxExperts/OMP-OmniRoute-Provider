/** Stage pinned quota read handlers in the reviewed offline SQLite owner. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageQuotaReadVariants(root:string,parent:string){
 const out=stageSqliteReadNative(root,parent,'native');copyFileSync(resolve(root,'test/fixtures/quota-read-variants/native.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),anchor="ROUTES += ('src/app/api/analytics/auto-routing/route.ts'";if(source.split(anchor).length!==2)throw Error('unexpected source owner');
 writeFileSync(owner,source.replace(anchor,"ROUTES += ('src/app/api/quota/groups/route.ts', 'src/app/api/quota/keys/[id]/models/route.ts', 'src/app/api/quota/plans/route.ts', 'src/app/api/quota/plans/[connectionId]/route.ts', 'src/app/api/quota/pools/route.ts', 'src/app/api/quota/pools/[id]/route.ts', 'src/app/api/quota/pools/[id]/log/route.ts', 'src/app/api/quota/pools/[id]/schedules/route.ts', 'src/app/api/quota/pools/[id]/usage/route.ts', 'src/app/api/quota/preview/route.ts', 'src/lib/db/quotaPools.ts', 'src/lib/db/quotaConsumption.ts', 'src/lib/db/quotaSchedules.ts', 'src/lib/db/quotaGroups.ts', 'src/lib/db/providerPlans.ts', 'src/lib/quota/QuotaStore.ts', 'src/lib/quota/enforce.ts')\n"+anchor));return out;
}
