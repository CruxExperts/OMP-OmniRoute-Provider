/** Stage the existing isolated SQLite fault seam for catalog handlers. */
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stageSqliteReadNative } from './sqlite-read-native-replay.ts';
export function stageSharedCatalogFault(root:string,parent:string):{stage:string;output:string}{
 const {stage,output}=stageSqliteReadNative(root,parent,'failure');
 copyFileSync(resolve(root,'test/fixtures/shared-catalog/native-lifecycle.mjs'),resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 copyFileSync(resolve(root,'test/fixtures/shared-catalog/storage-fault.mjs'),resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs'));
 const owner=resolve(stage,'scripts/pinned-ingress.py');let source=readFileSync(owner,'utf8');
 for(const [from,to] of [["row['countsUnchanged'] is True and isinstance(row['cases'], dict)","isinstance(row['countsUnchanged'], bool) and isinstance(row['cases'], dict)"],["{'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}","{'models', 'management', 'normal', 'raw', 'combos', 'provider', 'normal_alias', 'raw_alias'}"]] as const){if(source.split(from).length!==2)throw Error('unexpected fault owner');source=source.replace(from,to);}
 writeFileSync(owner,source);return {stage,output};
}
if(import.meta.main){const root=realpathSync(process.cwd()),state=resolve(root,'.agents/state/shared-catalog');mkdirSync(state,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(state,'fault-'));process.stdout.write(JSON.stringify(stageSharedCatalogFault(root,parent))+'\n');}
