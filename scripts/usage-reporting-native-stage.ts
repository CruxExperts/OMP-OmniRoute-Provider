/** Stage the two usage reporting routes in the existing offline SQLite owner. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageUsageReporting(root:string,parent:string){
 const out=stageSqliteReadNative(root,parent,'native');copyFileSync(resolve(root,'test/fixtures/usage-reporting/native.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),anchor="ROUTES += ('src/app/api/analytics/auto-routing/route.ts'";if(source.split(anchor).length!==2)throw Error('unexpected source owner');
 writeFileSync(owner,source.replace(anchor,"ROUTES += ('src/app/api/usage/history/route.ts', 'src/app/api/usage/analytics/route.ts', 'src/lib/usageDb.ts', 'src/lib/usage/usageStats.ts', 'src/lib/usage/usageHistory.ts', 'src/lib/usage/analyticsResponseCache.ts', 'src/lib/db/usageAnalytics.ts')\n"+anchor));return out;
}
