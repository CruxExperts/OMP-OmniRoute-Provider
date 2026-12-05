import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { validateSettingsClusterResearch, SETTINGS_CLUSTER_HTTP, SETTINGS_CLUSTER_CONTROLLER, settingsClusterDriver } from '../scripts/settings-cluster-evidence.ts';
import { validateFreshSettingsCluster, verifyFreshSettingsCluster } from '../scripts/settings-cluster-fresh.ts';
const read=(prefix:string,digest:string)=>readFileSync(`provenance/qualification/settings-cluster-${prefix}-${digest}.json`),bytes=read('result',SETTINGS_CLUSTER_HTTP),result=JSON.parse(bytes.toString()),controller=JSON.parse(read('controller',SETTINGS_CLUSTER_CONTROLLER).toString()),sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex'),driverSha=sha(settingsClusterDriver(process.cwd(),'http'));
test('native and stock receipts bind all thirteen operations and failures',()=>{expect(()=>validateSettingsClusterResearch(process.cwd())).not.toThrow();expect(()=>validateFreshSettingsCluster(controller,bytes,result,driverSha)).not.toThrow();
 for(const changed of [{...controller,network:'host'},{...controller,removed:false},{...controller,driverSha256:'0'.repeat(64)}])expect(()=>validateFreshSettingsCluster(changed,bytes,result,driverSha)).toThrow();
 for(const mutate of [(v:any)=>{delete v.cases[Object.keys(v.cases)[0]!];},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].successStatus=201;},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].faultStatus=200;},(v:any)=>{v.cases[Object.keys(v.cases)[0]!].projection.enabled=false;},(v:any)=>{v.cases.put_payload_rules.replacementSeeded=false;},(v:any)=>{v.cases.put_system_prompt.replacementApplied=false;}]){const altered=structuredClone(result);mutate(altered);const data=Buffer.from(JSON.stringify(altered));expect(()=>validateFreshSettingsCluster({...controller,resultSha256:sha(data)},data,result,driverSha)).toThrow();}
});
test('fresh replay rejects partial or nonverified selection',()=>{expect(verifyFreshSettingsCluster([],process.cwd())).toBe(0);expect(()=>verifyFreshSettingsCluster([{operationId:'GET /api/settings/model-aliases',status:'verified'}],process.cwd())).toThrow();});
