import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,realpathSync} from 'node:fs';
import {relative,resolve} from 'node:path';
import {stageSpecialtyFive} from './specialty-five-native-stage.ts';
const root=realpathSync(process.cwd()),state=resolve(root,'.agents/state/specialty-five');mkdirSync(state,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(state,'native-')),{stage,output}=stageSpecialtyFive(root,parent);
const names=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const,values=names.map(n=>{const v=process.env[n];if(!v||realpathSync(v)!==v)throw Error(`missing ${n}`);return v;});
const out=JSON.parse(execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',values[0]!,'--source-archive',values[1]!,'--dependency-dir',values[2]!,'--bwrap',values[3]!,'--output-dir',output],{cwd:stage,encoding:'utf8',timeout:900000,maxBuffer:1024*1024}));
if(out.exitCode!==0||out.researchOnly!==true||!/^ingress-run-[a-f0-9]{12}$/.test(relative(output,out.output)))throw Error('native observation failed');console.log(JSON.stringify(out));
