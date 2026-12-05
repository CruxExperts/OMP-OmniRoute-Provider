import {copyFileSync,realpathSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageManagementProxy(root:string,parent:string,lane:'native'|'failure'){
 if(realpathSync(root)!==root||realpathSync(parent)!==parent)throw Error('invalid stage roots');const out=stageSqliteReadNative(root,parent,lane),fixture=resolve(out.stage,'test/fixtures/pinned-ingress');
 copyFileSync(resolve(root,'test/fixtures/management-proxy-native/lifecycle.mjs'),resolve(fixture,'sqlite-read-native-lifecycle.mjs'));copyFileSync(resolve(root,'src/admin/source-management-proxy-views.ts'),resolve(fixture,'sqlite-read-projection.ts'));
 if(lane==='failure'){copyFileSync(resolve(root,'test/fixtures/management-proxy-native/failure.mjs'),resolve(fixture,'sqlite-read-native-failure.mjs'));const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),before="{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}",after="{'proxies', 'assignments', 'health', 'subscriptions', 'subscription', 'nodes'}";if(source.split(before).length!==2)throw Error('unexpected fault owner');writeFileSync(owner,source.replace(before,after));}return out;
}
