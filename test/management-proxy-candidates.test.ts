import {expect,test} from 'bun:test';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {canonicalizeJson,getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate,operationEvidenceBinding,outcomeArtifactPath,testCaseSourceHash,testOutcomeHash,validateHealthIngressEvidence} from '../scripts/generate-contracts.ts';
import {managementProxyContract} from '../src/admin/source-management-proxy-contracts.ts';
import {MANAGEMENT_PROXY_CASES,MANAGEMENT_PROXY_NATIVE,MANAGEMENT_PROXY_INGRESS,validateManagementProxyReferences} from '../scripts/management-proxy-evidence.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
const native=JSON.parse(readFileSync(`provenance/qualification/management-proxy-native-${MANAGEMENT_PROXY_NATIVE}.json`,'utf8'));
for(const [name,spec] of Object.entries(MANAGEMENT_PROXY_CASES))test(`${spec.id} binds the native and stock projection`,()=>{
 const id=spec.id,base=getOperation(id)!,contract=managementProxyContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),binding=operationEvidenceBinding(id,contract),descriptor={...base,...contract,mediaType:{...base.mediaType,response:'application/json'},coverage:{status:'invokable' as const,adapterId:'typed.fixture.management-proxy',reason:null}},item=native.observations[0].cases[name];expect(item.status).toBe(200);
 const sensitive={name:'fixture-private-name',url:'fixture-private-url',password:'fixture-private-password'};const data=name==='proxies'||name==='assignments'?{items:Array.from({length:name==='proxies'?2:5},()=>sensitive),page:{limit:name==='proxies'?50:100,offset:0,total:name==='proxies'?2:5}}:name==='health'?{items:[sensitive,sensitive],total:2,windowHours:24}:name==='subscriptions'?{items:[sensitive,sensitive]}:name==='nodes'?{nodes:[sensitive]}:{...sensitive,id:'fixture-private-id'};
 expect(projectResponse(descriptor,data)).toEqual(spec.projection);expect(JSON.stringify(projectResponse(descriptor,data))).not.toContain('fixture-private');
 const testId='test/management-proxy-candidates.test.ts',caseSha256=testCaseSourceHash(testId),path=outcomeArtifactPath(id),observation={before:{rowsUnchanged:true},after:{rowsUnchanged:true},result:{status:200,body:spec.projection}};mkdirSync(resolve(path,'..'),{recursive:true,mode:0o700});writeFileSync(resolve(path),canonicalizeJson({operationId:id,testId,caseSha256,binding,observation})+'\n',{mode:0o600});testOutcomeHash(id,testId,caseSha256,binding,contract,path);
 const effect={artifact:`provenance/qualification/management-proxy-native-${MANAGEMENT_PROXY_NATIVE}.json`,sha256:MANAGEMENT_PROXY_NATIVE},ingress={artifact:`provenance/qualification/ingress-${MANAGEMENT_PROXY_INGRESS}.json`,sha256:MANAGEMENT_PROXY_INGRESS};validateManagementProxyReferences(effect,ingress,id,binding,path,process.cwd());validateHealthIngressEvidence(ingress,binding,id,[],{contract,directOutcomePath:path,nativeReference:effect});expect(()=>validateManagementProxyReferences(effect,{...ingress,sha256:'0'.repeat(64)},id,binding,path,process.cwd())).toThrow();
});
