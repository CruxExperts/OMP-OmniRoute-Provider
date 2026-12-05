/** Stage only the cache-health research fixture in the existing offline owner. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageUsageCacheHealth(root:string,parent:string){
 const out=stageSqliteReadNative(root,parent,'native');copyFileSync(resolve(root,'test/fixtures/usage-cache-health/native.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),anchor="ROUTES += ('src/app/api/analytics/auto-routing/route.ts'";if(source.split(anchor).length!==2)throw Error('unexpected source owner');
 const fields="{'phase', 'beforeImport', 'afterImport', 'driver', 'cases', 'countsUnchanged'}";if(source.split(fields).length!==2)throw Error('unexpected native observation owner');
 writeFileSync(owner,source.replace(anchor,"ROUTES += ('src/app/api/usage/cache-health/route.ts', 'src/lib/usage/cacheHealth.ts', 'src/lib/usage/cacheWriteSummary.ts')\n"+anchor).replace(fields,"{'phase', 'beforeImport', 'afterImport', 'driver', 'cases', 'faults', 'countsUnchanged'}"));return out;
}
