import {expect,test} from 'bun:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validateGamificationReadFailure,validateGamificationReadNative} from '../scripts/gamification-read-evidence.ts';
const native=process.env.GAMIFICATION_READ_NATIVE_EVIDENCE,failure=process.env.GAMIFICATION_READ_FAILURE_EVIDENCE;
test.skipIf(!native||!failure)('source-bound native and fault evidence reject altered observations and inputs',()=>{
 const first=JSON.parse(readFileSync(native!,'utf8')),second=JSON.parse(readFileSync(failure!,'utf8'));
 expect(()=>validateGamificationReadNative(first,process.cwd())).not.toThrow();expect(()=>validateGamificationReadFailure(second,process.cwd())).not.toThrow();
 const changed=structuredClone(first);changed.observations[0].cases.badges.changedTables=[];expect(()=>validateGamificationReadNative(changed,process.cwd())).toThrow('case');
 const forged=structuredClone(second);forged.inputSha256['test/fixtures/pinned-ingress/gamification-read-failure.mjs']='0'.repeat(64);expect(()=>validateGamificationReadFailure(forged,process.cwd())).toThrow('input mismatch');
});

test('only the exact retained native receipt receives the reviewed upstream path exception',async()=>{
 const {releaseContentRejected}=await import('../scripts/export-release.ts');
 const path='provenance/qualification/gamification-read-native-9ab8a1f2f36e954ea99a64981e0eec775011de71e067eac6442afd371be2353d.json';
 const bytes=readFileSync(path);expect(releaseContentRejected(path,bytes)).toBe(false);
 expect(releaseContentRejected(path,Buffer.concat([bytes,Buffer.from(' ')]))).toBe(true);
 expect(releaseContentRejected('provenance/qualification/not-reviewed.json',bytes)).toBe(true);
});

test('stock-image receipt binds isolation and five source/native route observations',async()=>{
 const {validateGamificationReadHttp}=await import('../scripts/gamification-read-evidence.ts');
 const controller=JSON.parse(readFileSync('provenance/qualification/gamification-read-controller-463748cc80d3df96ad981bd68c387a8ae60214844076ce131dc9838c864249bc.json','utf8'));
 const resultBytes=readFileSync('provenance/qualification/gamification-read-http-753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af.json');
 const nativeBytes=readFileSync('provenance/qualification/gamification-read-native-9ab8a1f2f36e954ea99a64981e0eec775011de71e067eac6442afd371be2353d.json');
 const input={controller,resultBytes,nativeBytes,root:process.cwd()};expect(()=>validateGamificationReadHttp(input)).not.toThrow();
 expect(()=>validateGamificationReadHttp({...input,controller:{...controller,network:'host'}})).toThrow('controller isolation');
 const changed=JSON.parse(resultBytes.toString());changed.cases.badges.readUnchanged=false;
 const forged=Buffer.from(JSON.stringify(changed));expect(()=>validateGamificationReadHttp({...input,controller:{...controller,resultSha256:createHash('sha256').update(forged).digest('hex')},resultBytes:forged})).toThrow('image route');
});
