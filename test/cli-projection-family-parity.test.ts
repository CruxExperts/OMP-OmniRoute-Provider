import {expect,test} from 'bun:test';
import {getOperation,projectResponse} from '../src/admin/registry.ts';
import {operationContractTemplate} from '../scripts/generate-contracts.ts';
import {cliSettingsContract} from '../src/admin/source-cli-settings-contracts.ts';
import {CLI_SEVEN_IDS} from '../src/admin/source-cli-seven.ts';
import {CLI_MASKED_IDS} from '../src/admin/source-cli-masked.ts';
import {CLI_SETTINGS_IDENTITIES,projectCliSettings} from '../src/admin/source-cli-settings-reads.ts';
import type {OperationSourceContract} from '../src/admin/eligibility.ts';
for(const id of [...CLI_SEVEN_IDS,...CLI_MASKED_IDS])test(`${id} family and actual registry projections agree and fail closed`,()=>{
 const original=getOperation(id);if(!original)throw Error('missing source');const [sha256,gitBlobSha]=CLI_SETTINGS_IDENTITIES[id]!,identity={operationId:id,sha256,gitBlobSha},contract=cliSettingsContract(id,operationContractTemplate(id) as unknown as OperationSourceContract),descriptor={...original,...contract};
 const successful=[{installed:false,runnable:false},{installed:true,runnable:false},{installed:true,runnable:true,hasOmniRoute:false},{installed:true,runnable:true,hasOmniRoute:true,config:{apiKey:'fixture-private-token'},commandPath:'/fixture/private'}];
 for(const input of successful){const family=projectCliSettings(identity,input),registry=projectResponse(descriptor,input);expect(registry).toEqual(family);expect(JSON.stringify(family)).not.toContain('fixture-private');expect(Object.keys(family).sort()).toEqual(['configured','installed','runnable']);}
 for(const input of [null,[],{}, {installed:'yes',runnable:true},{installed:true,runnable:null},{installed:true,runnable:true},{installed:true,runnable:true,hasOmniRoute:'yes'}]){expect(()=>projectCliSettings(identity,input)).toThrow();expect(()=>projectResponse(descriptor,input)).toThrow();}
 expect(()=>projectCliSettings({...identity,sha256:'0'.repeat(64)},successful[0])).toThrow();expect(()=>projectResponse({...descriptor,source:{...descriptor.source,sha256:'0'.repeat(64)}},successful[0])).toThrow();
});
