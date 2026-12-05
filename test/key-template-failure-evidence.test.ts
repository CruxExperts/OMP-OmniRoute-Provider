import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {KEY_TEMPLATE_FAILURE_SHA256} from '../scripts/key-template-evidence.ts';
import {validateKeyTemplateFailureEvidence} from '../scripts/key-template-failure-evidence.ts';
const path=`provenance/qualification/key-template-failure-${KEY_TEMPLATE_FAILURE_SHA256}.json`,bytes=readFileSync(path),record=JSON.parse(bytes.toString());
test('retained failure evidence binds both mutations and every declared input',()=>{
 expect(createHash('sha256').update(bytes).digest('hex')).toBe(KEY_TEMPLATE_FAILURE_SHA256);
 expect(()=>validateKeyTemplateFailureEvidence(record,process.cwd())).not.toThrow();
 const altered=structuredClone(record);altered.observations['PATCH /api/key-templates/{id}'].committedStateUnchanged=false;
 expect(()=>validateKeyTemplateFailureEvidence(altered,process.cwd())).toThrow();
 const fake=structuredClone(record);fake.inputSha256['src/admin/executor.ts']='0'.repeat(64);expect(()=>validateKeyTemplateFailureEvidence(fake,process.cwd())).toThrow();
 const partial=structuredClone(record);delete partial.observations['POST /api/key-templates'];expect(()=>validateKeyTemplateFailureEvidence(partial,process.cwd())).toThrow();
});
