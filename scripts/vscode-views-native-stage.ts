/** Stage the approved native owner for VS Code view success or storage failure. */
import {copyFileSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {stageV1Catalog} from './v1-catalog-native-stage.ts';
import {stageSharedCatalogFault} from './shared-catalog-fault-stage.ts';
export function stageVscodeViews(root:string,parent:string,lane:'native'|'failure'):{stage:string;output:string}{
 if(lane==='native'){const v=stageV1Catalog(root,parent);copyFileSync(resolve(root,'test/fixtures/shared-catalog/native-lifecycle.mjs'),resolve(v.stage,'test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs'));return v;}
 const v=stageSharedCatalogFault(root,parent);copyFileSync(resolve(root,'test/fixtures/vscode-views/storage-fault.mjs'),resolve(v.stage,'test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs'));
 const owner=resolve(v.stage,'scripts/pinned-ingress.py'),source=readFileSync(owner,'utf8'),before="{'models', 'management', 'normal', 'raw', 'combos', 'provider', 'normal_alias', 'raw_alias'}",after="{'normal_root', 'normal_tags', 'normal_combos', 'raw_root', 'raw_tags', 'raw_combos', 'combo_slug'}";if(source.split(before).length!==2)throw Error('unexpected storage fault case set');writeFileSync(owner,source.replace(before,after));return v;
}
