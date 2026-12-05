/** Stage the existing isolated native owner with the four key-group read fixtures. */
import {copyFileSync,readFileSync,realpathSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageKeyGroups(root:string,parent:string,lane:'native'|'failure'):{stage:string;output:string} {
 if(realpathSync(root)!==root||realpathSync(parent)!==parent)throw Error('invalid stage roots');
 const {stage,output}=stageSqliteReadNative(root,parent,lane),fixture=resolve(stage,'test/fixtures/pinned-ingress');
 copyFileSync(resolve(root,'test/fixtures/key-groups-native/lifecycle.mjs'),resolve(fixture,'sqlite-read-native-lifecycle.mjs'));
 copyFileSync(resolve(root,'src/admin/source-key-groups-reads.ts'),resolve(fixture,'sqlite-read-projection.ts'));
 if(lane==='failure'){
  copyFileSync(resolve(root,'test/fixtures/key-groups-native/failure.mjs'),resolve(fixture,'sqlite-read-native-failure.mjs'));
  const owner=resolve(stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),before="{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}",after="{'list', 'detail', 'members', 'permissions'}";
  if(source.split(before).length!==2)throw Error('unexpected native fault owner');writeFileSync(owner,source.replace(before,after));
 }
 return {stage,output};
}
if(import.meta.main){const root=realpathSync(process.cwd()),parent=resolve(root,'.agents/state/key-groups-native');mkdirSync(parent,{recursive:true,mode:0o700});const lane=process.argv[2];if(lane!=='native'&&lane!=='failure')throw Error('expected native or failure');console.log(JSON.stringify(stageKeyGroups(root,realpathSync(parent),lane)));}
