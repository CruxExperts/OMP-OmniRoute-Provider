/** Verify retained migration captures against the complete current Bun bundle graph. */
import {createHash} from 'node:crypto';
import {lstatSync,mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {isAbsolute,relative,resolve,sep} from 'node:path';
import {buildCliProjection,cliDescriptors,renderCliDriver,renderCliImageProducer} from './cli-seven-stage.ts';
import {CLI_SEVEN_IDS} from '../src/admin/source-cli-seven.ts';
import {CLI_MASKED_IDS} from '../src/admin/source-cli-masked.ts';
const hash=(v:Uint8Array|string)=>createHash('sha256').update(v).digest('hex'),need=(x:unknown)=>{if(!x)throw Error('Invalid CLI projection rebind')},obj=(v:unknown):Record<string,any>=>{need(v&&typeof v==='object'&&!Array.isArray(v));return v as Record<string,any>};
const file=(root:string,name:string)=>{need(!isAbsolute(name)&&!name.includes('\\')&&name.split('/').every(p=>p&&p!=='.'&&p!=='..'));const p=resolve(root,name),r=relative(root,p),i=lstatSync(p);need(r!=='..'&&!r.startsWith(`..${sep}`)&&!isAbsolute(r)&&i.isFile()&&!i.isSymbolicLink()&&realpathSync(p)===p&&i.size<64*1024*1024);return readFileSync(p)};
const sameMap=(a:Record<string,unknown>,b:Record<string,unknown>)=>JSON.stringify(Object.entries(a).sort(([x],[y])=>x.localeCompare(y)))===JSON.stringify(Object.entries(b).sort(([x],[y])=>x.localeCompare(y)));
const captureHashFields = [
 'priorCaptureSha256', 'priorSourceSha256', 'sourceSha256', 'httpSha256', 'controllerSha256',
 'bundleSha256', 'descriptorSha256', 'driverSha256', 'producerSha256', 'stageSha256', 'driverTemplateSha256',
];
const captureFields = ['schemaVersion', 'classification', 'builder', 'inputs', 'graph', ...captureHashFields].sort();
export function validateCliProjectionRebind(root:string,kind:'seven'|'masked'){
 const known=kind==='seven'?{prior:'39d4bc131f286e18095420a8c3f511db91d46efa34b7eca04d2233e2c8890ec5',fresh:'4cc57b1db3363d84d60d666ec2b3cd40926c1b623bfe14a4af78c65580baf35b',oldSource:'8f4d255ea215738cf466f4c27e75a9ebc15439fa05ef84ba5e0399e232694f65'}:{prior:'3819faae9ae310e521d3dc7e57862c24bffcc1770f19369fc28dae0563310e53',fresh:'e43f9e054cd8b7066e34b1d2c3dc7584584a7920d1b3c90001e41d0014205697',oldSource:'0c0065a51ec9829f4dc70c218b3f4302455f612f0c137c998969b9bd9da89516'};
 const prior=file(root,`provenance/qualification/cli-${kind}-projection-refresh-${known.prior}.json`),bytes=file(root,`provenance/qualification/cli-${kind}-projection-migration-${known.fresh}.json`);need(hash(prior)===known.prior&&hash(bytes)===known.fresh);const capture=obj(JSON.parse(bytes.toString()));
 need(JSON.stringify(Object.keys(capture).sort())===JSON.stringify(captureFields)&&capture.schemaVersion===1&&capture.classification==='family-projection-migration-capture'&&capture.builder==='bun 1.4.2+744846f84'&&capture.priorCaptureSha256===known.prior&&capture.priorSourceSha256===known.oldSource);
 for(const [prefix,digest] of [[`cli-${kind}-source`,capture.sourceSha256],[`cli-${kind}-http`,capture.httpSha256],[`cli-${kind}-controller`,capture.controllerSha256]] as const)need(typeof digest==='string'&&/^[a-f0-9]{64}$/.test(digest)&&hash(file(root,`provenance/qualification/${prefix}-${digest}.json`))===digest);
 const beforeBytes=file(root,`provenance/qualification/cli-${kind}-source-${known.oldSource}.json`);need(hash(beforeBytes)===known.oldSource);const before=obj(JSON.parse(beforeBytes.toString())),after=obj(JSON.parse(file(root,`provenance/qualification/cli-${kind}-source-${capture.sourceSha256}.json`).toString()));need(JSON.stringify(before.cases)===JSON.stringify(after.cases));
 need(hash(file(root,'scripts/cli-seven-stage.ts'))===capture.stageSha256&&hash(file(root,`test/fixtures/ingress-cohorts/sqlite-read-cli-${kind}/http-driver.mjs`))===capture.driverTemplateSha256);
 for(const [name,digest] of Object.entries(obj(capture.inputs)))need(typeof digest==='string'&&hash(file(root,name))===digest);
 const parent=mkdtempSync(resolve(realpathSync(tmpdir()),'cli-projection-graph-'));try{const built=buildCliProjection(root,parent),ids=kind==='seven'?CLI_SEVEN_IDS:CLI_MASKED_IDS,descriptors=cliDescriptors(ids);need(sameMap(obj(capture.inputs),built.inputs)&&sameMap(obj(capture.graph),built.graph)&&hash(built.code)===capture.bundleSha256&&hash(JSON.stringify(descriptors))===capture.descriptorSha256&&hash(renderCliDriver(root,`cli-${kind}`,ids,built.code))===capture.driverSha256&&hash(renderCliImageProducer(root))===capture.producerSha256);}finally{rmSync(parent,{recursive:true,force:true});}
 return capture;
}
