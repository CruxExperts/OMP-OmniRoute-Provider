import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {validateQuotaReadObservation,validateQuotaReadStock} from '../scripts/quota-read-observation';
const dir='provenance/qualification/';
const names={native:'quota-read-native-60d8d43f43f70cce4c68e8f2c6e9e045e0ac6e5331803c94ebe8e3fe546c0f8a.json',stock:'quota-read-http-b4a63acd240bb1ab2965f18b3b7fcdc40ed34027324a7516a28520298eb68f11.json',controller:'quota-read-controller-4017f391c697c1f91a359237cd0aa26e04d91dd83c6c10b5bd47cd989a43ecb9.json'};
const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
const read=(name:string)=>{const bytes=readFileSync(dir+name);expect(hash(bytes)).toBe(name.slice(-69,-5));return JSON.parse(bytes.toString());};
test('quota observations preserve seeded reads, storage faults and recovery',()=>{
 const native=read(names.native),o=native.observations[0];expect(()=>validateQuotaReadObservation(o)).not.toThrow();
 for(const mutate of [(v:any)=>v.cases.models.projection.count=0,(v:any)=>v.cases.fault_quota_schedules_schedules.status=500,(v:any)=>v.cases.denied_preview=200,(v:any)=>v.countsUnchanged=false,(v:any)=>v.cases.recovery_quota_pools_pools.status=500]){const bad=structuredClone(o);mutate(bad);expect(()=>validateQuotaReadObservation(bad)).toThrow();}
 expect(native.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']).toBe(hash(readFileSync('test/fixtures/quota-read/native.mjs')));
});
test('stock cases match pinned native results and reject tampering',()=>{
 const native=read(names.native),stock=read(names.stock),controller=read(names.controller);expect(()=>validateQuotaReadStock(native,stock,controller)).not.toThrow();
 expect(controller.nativeCapsuleSha256).toBe(hash(readFileSync(dir+names.native)));expect(controller.resultSha256).toBe(hash(readFileSync(dir+names.stock)));expect(controller.driverSha256).toBe(hash(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-quota-read/http-driver.mjs')));
 for(const mutate of [(s:any)=>s.auth.preview.invalid=200,(s:any)=>s.cases.models.projection.count=0,(s:any)=>delete s.cases.fault_combos_models,(s:any)=>s.rowsUnchanged=false]){const bad=structuredClone(stock);mutate(bad);expect(()=>validateQuotaReadStock(native,bad,controller)).toThrow();}
});
