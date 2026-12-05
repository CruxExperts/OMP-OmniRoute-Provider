/** Stage a fresh specialty group under the existing offline SQLite runner. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageSpecialtyFive(root:string,parent:string){
 const out=stageSqliteReadNative(root,parent,'native');
 copyFileSync(resolve(root,'test/fixtures/specialty-five-native/lifecycle.mjs'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 copyFileSync(resolve(root,'src/admin/source-v1-catalog-reads.ts'),resolve(out.stage,'test/fixtures/pinned-ingress/sqlite-read-projection.ts'));
 const owner=resolve(out.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),strict="row['countsUnchanged'] is True and isinstance(row['cases'], dict)";
 if(source.split(strict).length!==2)throw Error('unexpected native owner');writeFileSync(owner,source.replace(strict,"isinstance(row['countsUnchanged'], bool) and isinstance(row['cases'], dict)"));return out;
}
