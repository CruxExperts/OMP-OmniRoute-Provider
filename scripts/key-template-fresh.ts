/** A complete five-operation candidate requires fresh native and image evidence. */
import {readFileSync,realpathSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {supportedKeyTemplateIdentity} from '../src/admin/source-key-templates.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
import {KEY_TEMPLATE_FAILURE_SHA256,KEY_TEMPLATE_NATIVE_SHA256,validateKeyTemplateReferences} from './key-template-evidence.ts';
import {replayKeyTemplateImage,replayKeyTemplateNative} from './key-template-replay.ts';
function object(v:unknown):Record<string,any>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid key-template qualification');return v as Record<string,any>;}
export function verifyFreshKeyTemplateFailure(root:string):void {
 const base=realpathSync(root);if(base!==root)throw Error('Invalid key-template source root');
 execFileSync(process.execPath,['test','test/key-template-storage-failure.test.ts'],{cwd:base,stdio:'ignore',timeout:240_000});
 const fault=JSON.parse(readFileSync(resolve(base,'.agents/state/key-template-failure/observation.json'),'utf8'));
 const retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/key-template-failure-${KEY_TEMPLATE_FAILURE_SHA256}.json`),'utf8'));
 if(canonicalizeJson(fault)!==canonicalizeJson(retained))throw Error('Key-template storage failure evidence changed');
}
export function verifyFreshKeyTemplates(entries:readonly unknown[],root:string):number {
 const rows=entries.map(object).filter(x=>typeof x.operationId==='string'&&supportedKeyTemplateIdentity(x.operationId));if(!rows.length)return 0;
 if(rows.length!==5||new Set(rows.map(x=>x.operationId)).size!==5||rows.some(x=>x.status!=='verified'))throw Error('Incomplete key-template qualification group');
 const base=realpathSync(root);if(base!==root)throw Error('Invalid key-template source root');
 for(const row of rows)validateKeyTemplateReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),row.test.observedOutcome,base);
 verifyFreshKeyTemplateFailure(base);
 const first=rows[0]!,replayed=replayKeyTemplateNative(base,operationEvidenceBinding(first.operationId,first.contract),first.operationId);
 const retained=JSON.parse(readFileSync(resolve(base,`provenance/qualification/key-template-native-${KEY_TEMPLATE_NATIVE_SHA256}.json`),'utf8'));
 if(canonicalizeJson(replayed)!==canonicalizeJson(retained))throw Error('Key-template native evidence changed');
 const image=replayKeyTemplateImage(base),expected=JSON.parse(readFileSync(resolve(base,'provenance/qualification/key-template-image-result-cb379a01d4927b5fca2d973fcca86493e0e0c26ee6c8472f98ba9eb82ac46069.json'),'utf8'));
 if(canonicalizeJson(JSON.parse(image.resultBytes.toString()))!==canonicalizeJson(expected))throw Error('Key-template image evidence changed');return rows.length;
}
