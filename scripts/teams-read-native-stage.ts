/** Stage the reviewed team GET handlers in the existing offline SQLite owner. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageTeamsRead(root:string,parent:string){
 const out=stageSqliteReadNative(root,parent,'native');copyFileSync(resolve(root,'test/fixtures/teams-read/native.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),anchor="ROUTES += ('src/app/api/analytics/auto-routing/route.ts'";if(source.split(anchor).length!==2)throw Error('unexpected source owner');
 writeFileSync(owner,source.replace(anchor,"ROUTES += ('src/app/api/teams/route.ts', 'src/app/api/teams/[id]/route.ts', 'src/app/api/teams/[id]/members/route.ts', 'src/app/api/teams/[id]/usage/route.ts', 'src/lib/db/teams.ts', 'src/lib/db/teamUsageAnalytics.ts', 'src/lib/usage/teamUsageLimits.ts')\n"+anchor));return out;
}
