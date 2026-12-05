import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { validateKeyTemplateImageResearch, validateKeyTemplatePortableController } from '../scripts/key-template-evidence.ts';
import { operationContractTemplate, operationEvidenceBinding } from '../scripts/generate-contracts.ts';
import { keyTemplateReadContract, keyTemplateWriteContract } from '../src/admin/source-key-templates.ts';

// Private research is supplied explicitly; this is not an eligibility receipt.
const research = process.env.KEY_TEMPLATE_IMAGE_RESEARCH_ROOT;
test.skipIf(!research)('six source-bound operations share native and stock-image lifecycle observations', () => {
 const get = (path: string) => readFileSync(resolve(research!, path));
 const input = {
  resultBytes: get('podman/templates-first/result.json'), controllerBytes: get('podman/templates-first/controller.json'),
  nativeBytes: get('template-profile/native.json'), driver: get('template-profile/probe.mjs'),
  observer: get('podman/observe-template.py'), launcher: get('podman/run-template-witness'), root: process.cwd(),
 };
 for (const operationId of ['GET /api/key-templates', 'GET /api/key-templates/{id}', 'GET /api/keys/{id}/template-policy', 'POST /api/key-templates', 'PATCH /api/key-templates/{id}', 'DELETE /api/key-templates/{id}']) {
  const base = operationContractTemplate(operationId) as never;
  const contract = operationId.startsWith('GET ') ? keyTemplateReadContract(operationId, base) : keyTemplateWriteContract(operationId, base);
  const args = {...input, operationId, binding: operationEvidenceBinding(operationId, contract)};
  expect(validateKeyTemplateImageResearch(args)).toEqual({classification:'research-only', authentication:operationId==='GET /api/key-templates'?'list-tested':'session-only', backupCompletion:'unknown', controllerAuthenticated:false});
  expect(() => validateKeyTemplateImageResearch({...args, resultBytes: Buffer.from('{}')})).toThrow();
 }
});

test.skipIf(!research)('portable controller binds isolation, producer, and evidence bytes', () => {
 const get=(name:string)=>readFileSync(resolve(research!,name));
 const driver=get('template-profile/probe.mjs'),nativeBytes=get('template-profile/native.json'),resultBytes=get('podman/templates-first/result.json'),producer=readFileSync(resolve('scripts/official-image-ingress.py'));
 const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
 const controller={schemaVersion:1,backend:'rootless-podman',manifest:'sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',config:'sha256:cf67388f4ca15d982600551f0ebbbe748719097f416588db1ead81720d304680',platform:'linux/amd64',profile:'key-templates',readonlyBind:true,readonlyRoot:true,uid:1000,network:'none',memoryBytes:4294967296,cpuQuota:200000,producerSha256:hash(producer),driverSha256:hash(driver),nativeCapsuleSha256:hash(nativeBytes),isolatedNamespaceChecksPassed:true,resultSha256:hash(resultBytes),removed:true,freshData:true,completed:true};
 const input={controller,driver,producer,nativeBytes,resultBytes};
 expect(()=>validateKeyTemplatePortableController(input)).not.toThrow();
 expect(()=>validateKeyTemplatePortableController({...input,controller:{...controller,network:'host'}})).toThrow('isolation');
 expect(()=>validateKeyTemplatePortableController({...input,producer:Buffer.from('changed')})).toThrow('input binding');
});
