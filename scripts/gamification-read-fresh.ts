/** Re-execute the complete admitted family; a partial group never qualifies. */
import {readFileSync,realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson} from '../src/admin/registry.ts';
import {gamificationReadIdentity} from '../src/admin/source-gamification-reads.ts';
import {GAMIFICATION_FAULT_SHA256,GAMIFICATION_NATIVE_SHA256,validateGamificationReadReferences} from './gamification-read-evidence.ts';
import {replayGamificationRead,replayGamificationReadImage} from './gamification-read-replay.ts';
import {operationEvidenceBinding} from './generate-contracts.ts';
const object=(v:unknown):Record<string,any>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid gamification qualification');return v as Record<string,any>;};
export function verifyFreshGamificationReads(entries:readonly unknown[],root:string):number{
 const selected=entries.map(object).filter(x=>typeof x.operationId==='string'&&gamificationReadIdentity(x.operationId));
 if(!selected.length)return 0;
 if(selected.length!==5||new Set(selected.map(x=>x.operationId)).size!==5||selected.some(x=>x.status!=='verified'))throw Error('Incomplete gamification qualification group');
 const base=realpathSync(root);if(base!==root)throw Error('Invalid gamification source root');
 for(const row of selected)validateGamificationReadReferences(row.effectEvidence,row.ingressEvidence,row.operationId,operationEvidenceBinding(row.operationId,row.contract),row.test.observedOutcome,base);
 const path=`provenance/qualification/gamification-read-native-${GAMIFICATION_NATIVE_SHA256}.json`,retained=JSON.parse(readFileSync(resolve(base,path),'utf8'));
 const fault=JSON.parse(readFileSync(resolve(base,`provenance/qualification/gamification-read-failure-${GAMIFICATION_FAULT_SHA256}.json`),'utf8'));
 const replay=replayGamificationRead(base);
 if(canonicalizeJson(replay.native)!==canonicalizeJson(retained)||canonicalizeJson(replay.failure)!==canonicalizeJson(fault))throw Error('Gamification native evidence changed');
 const image=replayGamificationReadImage(base,path),expected=JSON.parse(readFileSync(resolve(base,'provenance/qualification/gamification-read-http-753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af.json'),'utf8'));
 if(canonicalizeJson(JSON.parse(image.resultBytes.toString()))!==canonicalizeJson(expected))throw Error('Gamification image evidence changed');
 return selected.length;
}
