/** Stage the reviewed disposable SQLite owner for inventory reads. */
import {copyFileSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageDbInventory(root:string,parent:string,lane:'native'|'failure'){
 if(realpathSync(root)!==root||realpathSync(parent)!==parent)throw Error('invalid stage roots');
 const out=stageSqliteReadNative(root,parent,lane),fixture=resolve(out.stage,'test/fixtures/pinned-ingress');
 copyFileSync(resolve(root,'test/fixtures/db-inventory-native/lifecycle.mjs'),resolve(fixture,'sqlite-read-native-lifecycle.mjs'));
 copyFileSync(resolve(root,'src/admin/source-db-inventory-reads.ts'),resolve(fixture,'sqlite-read-projection.ts'));
 if(lane==='failure'){copyFileSync(resolve(root,'test/fixtures/db-inventory-native/failure.mjs'),resolve(fixture,'sqlite-read-native-failure.mjs'));const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),before="{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}",after="{'discovery-list', 'discovery-detail', 'registered-list', 'registered-detail', 'relay-list', 'relay-detail'}";if(source.split(before).length!==2)throw Error('unexpected fault owner');writeFileSync(owner,source.replace(before,after));}
 return out;
}
if(import.meta.main){const root=realpathSync(process.cwd()),parent=resolve(root,'.agents/state/db-inventory');mkdirSync(parent,{recursive:true,mode:0o700});const lane=process.argv[2];if(lane!=='native'&&lane!=='failure')throw Error('expected native or failure');console.log(JSON.stringify(stageDbInventory(root,realpathSync(parent),lane)));}
