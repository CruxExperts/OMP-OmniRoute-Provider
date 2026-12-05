import {expect,test} from 'bun:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {relative,resolve} from 'node:path';
import {operationContractTemplate,operationEvidenceBinding,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {gamificationReadContract} from '../src/admin/source-gamification-contracts.ts';
import {GAMIFICATION_INGRESS_SHA256,GAMIFICATION_NATIVE_SHA256,validateGamificationReadReferences} from '../scripts/gamification-read-evidence.ts';
import {verifyFreshGamificationReads} from '../scripts/gamification-read-fresh.ts';

test('gamification witnesses bind the route and reject altered direct observations and references',()=>{
 const root=process.cwd(),id='GET /api/gamification/badges',contract=gamificationReadContract(id,operationContractTemplate(id) as never),binding=operationEvidenceBinding(id,contract);
 const effect={artifact:`provenance/qualification/gamification-read-native-${GAMIFICATION_NATIVE_SHA256}.json`,sha256:GAMIFICATION_NATIVE_SHA256},ingress={artifact:`provenance/qualification/ingress-${GAMIFICATION_INGRESS_SHA256}.json`,sha256:GAMIFICATION_INGRESS_SHA256};
 const result=JSON.parse(readFileSync('provenance/qualification/gamification-read-http-753d6304e396b644f9cc93bc869e582281178ee32d6f0acd3377659c85b983af.json','utf8'));
 const stateDirectory = resolve(root, '.agents/state');
 mkdirSync(stateDirectory, {recursive: true, mode: 0o700});
 const dir = mkdtempSync(resolve(stateDirectory, 'qualification-check-'));
 const path = resolve(dir, 'outcome.json');
 const relativePath = relative(root, path);
 try{
  writeFileSync(path,JSON.stringify({operationId:id,observation:{result:{status:200,body:result.cases.badges.projection}}}));
  expect(()=>validateGamificationReadReferences(effect,ingress,id,binding,relativePath,root)).not.toThrow();
  expect(()=>validateHealthIngressEvidence(ingress,binding,id,[],{contract,directOutcomePath:relativePath,nativeReference:effect})).not.toThrow();
  expect(()=>validateGamificationReadReferences({...effect,sha256:'0'.repeat(64)},ingress,id,binding,relativePath,root)).toThrow('reference identity');
  expect(()=>validateGamificationReadReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,relativePath,root)).toThrow('reference identity');
  writeFileSync(path,JSON.stringify({operationId:id,observation:{result:{status:200,body:{count:22}}}}));
  expect(()=>validateGamificationReadReferences(effect,ingress,id,binding,relativePath,root)).toThrow('direct and image projection mismatch');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('fresh gamification replay rejects incomplete groups before dispatch',()=>{
 expect(verifyFreshGamificationReads([],process.cwd())).toBe(0);
 expect(()=>verifyFreshGamificationReads([{operationId:'GET /api/gamification/badges',status:'verified'}],process.cwd())).toThrow('Incomplete gamification qualification group');
});
