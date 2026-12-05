import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {relative,resolve} from 'node:path';
import {stageSqliteReadNative} from './sqlite-read-native-replay.ts';
export function stageComboExportFailure(root:string,parent:string){
 const {stage,output}=stageSqliteReadNative(root,parent,'failure');
 copyFileSync(resolve(root,'test/fixtures/combo-export-native/failure.mjs'),resolve(stage,'test/fixtures/pinned-ingress/sqlite-read-native-failure.mjs'));
 const owner=resolve(stage,'scripts/pinned-ingress.py'),original=readFileSync(owner,'utf8'),cases="set(failure.get('cases', {})) == {'dates', 'filters', 'utilization', 'wakeups', 'pii', 'database'}";if(original.split(cases).length!==2)throw Error('unexpected failure owner');writeFileSync(owner,original.replace(cases,"set(failure.get('cases', {})) == {'export'}"));return {stage,output};
}
if(import.meta.main){
const root=realpathSync(process.cwd()),state=resolve(root,'.agents/state/combo-export');mkdirSync(state,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(state,'failure-')),{stage,output}=stageComboExportFailure(root,parent);
const names=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,values=names.map(n=>{const v=process.env[n];if(!v||realpathSync(v)!==v)throw Error(`missing ${n}`);return v;});
const out=JSON.parse(execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',values[0]!,'--source-archive',values[1]!,'--dependency-dir',values[2]!,'--bwrap',values[3]!,'--output-dir',output],{cwd:stage,encoding:'utf8',timeout:900000,maxBuffer:1024*1024}));if(out.exitCode!==0||out.researchOnly!==true||!/^ingress-run-[a-f0-9]{12}$/.test(relative(output,out.output)))throw Error('failure observation failed');console.log(JSON.stringify(out));

}
