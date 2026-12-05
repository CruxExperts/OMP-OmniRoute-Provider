import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {keyTemplateFailureReference} from '../scripts/key-template-evidence.ts';
import {validateKeyTemplateFailureEvidence} from '../scripts/key-template-failure-evidence.ts';
const reference=keyTemplateFailureReference(process.cwd()),bytes=readFileSync(reference.artifact),record=JSON.parse(bytes.toString());
test('retained failure evidence binds both mutations and every declared input',()=>{
 expect(createHash('sha256').update(bytes).digest('hex')).toBe(reference.sha256);
 expect(()=>validateKeyTemplateFailureEvidence(record,process.cwd())).not.toThrow();
 const altered=structuredClone(record);altered.observations['PATCH /api/key-templates/{id}'].committedStateUnchanged=false;
 expect(()=>validateKeyTemplateFailureEvidence(altered,process.cwd())).toThrow();
 const fake=structuredClone(record);fake.inputSha256['src/admin/executor.ts']='0'.repeat(64);expect(()=>validateKeyTemplateFailureEvidence(fake,process.cwd())).toThrow();
 const partial=structuredClone(record);delete partial.observations['POST /api/key-templates'];expect(()=>validateKeyTemplateFailureEvidence(partial,process.cwd())).toThrow();
});

test('rollback pointer rejects path and receipt tampering',()=>{
 const root=mkdtempSync(join(tmpdir(),'key-template-pointer-'));
 const directory=join(root,'provenance/qualification');
 mkdirSync(directory,{recursive:true});
 const pointer=join(directory,'key-template-failure-current.json');
 try {
  writeFileSync(pointer,JSON.stringify({...reference,artifact:'../other.json'}));
  expect(()=>keyTemplateFailureReference(root)).toThrow();
  writeFileSync(pointer,JSON.stringify(reference));
  writeFileSync(join(root,reference.artifact),'{}');
  expect(()=>keyTemplateFailureReference(root)).toThrow();
  writeFileSync(join(root,reference.artifact),bytes);
  expect(keyTemplateFailureReference(root)).toEqual(reference);
 } finally {rmSync(root,{recursive:true,force:true});}
});
