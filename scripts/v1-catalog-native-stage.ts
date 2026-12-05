/** Reuse the approved isolated SQLite owner without changing its repository bytes. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageV1Catalog(root:string,parent:string):{stage:string;output:string}{
 const result=stageSqliteReadNative(root,parent,'native');
 copyFileSync(resolve(root,'test/fixtures/v1-catalog-native/lifecycle.mjs'),resolve(result.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));
 copyFileSync(resolve(root,'src/admin/source-v1-catalog-reads.ts'),resolve(result.stage,'test/fixtures/pinned-ingress/sqlite-read-projection.ts'));
 const owner=resolve(result.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),strict="row['countsUnchanged'] is True and isinstance(row['cases'], dict)";
 if(source.split(strict).length!==2)throw Error('unexpected native owner');
 writeFileSync(owner,source.replace(strict,"isinstance(row['countsUnchanged'], bool) and isinstance(row['cases'], dict)"));
 return result;
}
