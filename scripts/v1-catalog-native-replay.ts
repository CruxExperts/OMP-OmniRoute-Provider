/** Run one v1 catalog native research replay with explicit offline inputs. */
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,realpathSync} from 'node:fs';
import {V1_CATALOG_IDENTITIES} from '../src/admin/source-v1-catalog-reads.ts';
import {relative,resolve} from 'node:path';
import {stageV1Catalog} from './v1-catalog-native-stage.ts';
const root=realpathSync(process.cwd()),parentRoot=resolve(root,'.agents/state/v1-catalog');mkdirSync(parentRoot,{recursive:true,mode:0o700});const parent=mkdtempSync(resolve(parentRoot,'native-'));
const {stage,output}=stageV1Catalog(root,parent),names=['PINNED_INGRESS_NODE','PINNED_INGRESS_ARCHIVE','PINNED_INGRESS_DEPENDENCIES','PINNED_INGRESS_BWRAP'] as const;
const values=names.map(name=>{const value=process.env[name];if(!value||realpathSync(value)!==value)throw Error(`missing canonical ${name}`);return value;});
const result=execFileSync('python3',[resolve(stage,'scripts/pinned-ingress.py'),'--real-core','--node',values[0]!,'--source-archive',values[1]!,'--dependency-dir',values[2]!,'--bwrap',values[3]!,'--output-dir',output],{cwd:stage,encoding:'utf8',timeout:900000,maxBuffer:1024*1024});
const summary=JSON.parse(result);if(summary.exitCode!==0||summary.researchOnly!==true||!/^ingress-run-[a-f0-9]{12}$/.test(relative(output,summary.output))||realpathSync(summary.output)!==summary.output)throw Error('invalid native replay');
const receipt=JSON.parse(readFileSync(resolve(summary.output,'export/sqlite-read-native.json'),'utf8'));
const declaration=JSON.parse(readFileSync(resolve(stage,'test/pinned-ingress.test.ts.inputs.json'),'utf8'));
const paths=['test/pinned-ingress.test.ts','test/pinned-ingress.test.ts.inputs.json',...declaration.files];
if(declaration.schemaVersion!==1||new Set(paths).size!==paths.length||JSON.stringify(Object.keys(receipt.inputSha256).sort())!==JSON.stringify(paths.slice().sort()))throw Error('invalid native input closure');
for(const path of paths){const actual=createHash('sha256').update(readFileSync(resolve(stage,path))).digest('hex');if(receipt.inputSha256[path]!==actual)throw Error('native input mismatch');}
const source=receipt.sourceIdentity.sourceFilesSha256;
for(const [id,identity] of Object.entries(V1_CATALOG_IDENTITIES)){const file=id.includes('{model}')?'src/app/api/v1/models/[...model]/route.ts':`src/app${id.slice(id.indexOf(' ')+1)}/route.ts`;if(source[file]!==identity[0])throw Error('native source mismatch');}
const cases=['models_get','models_head','query_get','query_head','query_post','model_get','model_head','embedding','multimodal','image','music','video'];
if(receipt.status!=='research-observed'||receipt.qualification!==false||!Array.isArray(receipt.observations)||receipt.observations.length!==2)throw Error('invalid native observation');
for(const [i,row] of receipt.observations.entries()){if(row.phase!==(i?'warm':'cold')||row.driver!=='node:sqlite'||JSON.stringify(Object.keys(row.cases).sort())!==JSON.stringify(cases.slice().sort()))throw Error('native cases missing');for(const name of cases){const item=row.cases[name];if(!Number.isInteger(item.status)||!Number.isSafeInteger(item.changes)||item.changes<0||!Array.isArray(item.changedTables))throw Error('invalid native case');}}
process.stdout.write(result);
