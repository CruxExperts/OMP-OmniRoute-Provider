import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const nativeSha='c05007a10f4e8d904f4d55b6e9f4f2efde229b2eab663e0e1ca9b7b8e5c6582d',httpSha='fea86d978777dba6cf3192bba9d57cfa7f254c59ee80a91b54e04562e034dc65',controllerSha='ba5a89c9df64df1e723cf23ce24cdf03f01b389c92e13c678d685f8e1955940f';
const hash=(data:Uint8Array)=>createHash('sha256').update(data).digest('hex');
const load=(lane:string,digest:string)=>{const bytes=readFileSync(`provenance/qualification/usage-analytics-variants-${lane}-${digest}.json`);expect(hash(bytes)).toBe(digest);return JSON.parse(bytes.toString());};
const native=load('native',nativeSha),http=load('http',httpSha),controller=load('controller',controllerSha);
function verify(n:any,h:any,c:any){
 expect(n.status).toBe('research-observed');expect(n.qualification).toBe(false);expect(n.sourceIdentity.sourceArchiveSha256).toBe('263fc515823b2e99e7694e4ae5294ce4c284da774ce8471061744cff7fffbca0');expect(n.sourceIdentity.sourceFilesSha256['src/app/api/usage/analytics/route.ts']).toBe('981991b2828382d4eb2849b3587ceacd3023facb0e94dacabef0e464e888326b');
 expect(n.inputSha256['test/fixtures/pinned-ingress/sqlite-read-native-lifecycle.mjs']).toBe(hash(readFileSync('test/fixtures/usage-analytics-variants/native.mjs')));expect(n.inputSha256['scripts/pinned-ingress.py']).toBe('ff1e37a3adb8943cf3c94419620f903e080aaf4d1be31e9c1373a06107f68b2c');expect(n.observations).toHaveLength(2);
 for(const [i,row] of n.observations.entries()){
  expect(row.phase).toBe(i?'warm':'cold');expect(row.beforeImport).toBe(Boolean(i));expect(row.afterImport).toBe(true);expect(row.driver).toBe('node:sqlite');expect(row.countsUnchanged).toBe(true);
  const cases=row.cases;for(const [name,total] of [['day',1],['week',2],['month',3],['all',3],['unknown',3],['keys',2],['missing',0],['keyInjection',0],['malformedDate',0],['dates',0]] as const){expect(cases[name].status).toBe(200);expect(cases[name].projection.totalRequests).toBe(total);}
  expect(cases.empty.projection.range).toBe('30d');expect(cases.unknown.projection.range).toBe('invalid');expect(cases.presets.projection.presetKeys).toEqual(['1d','30d','7d']);expect(cases.flat.projection).toMatchObject({flat:true,totalCost:2});expect(cases.flatFalse.projection).toMatchObject({flat:false,totalCost:0});expect(cases.view.projection).toEqual({kind:'keys',count:2,totalRequests:3});expect(cases.unknownView.projection.kind).toBe('summary');expect(cases.fault).toEqual({status:500,projection:null,leaked:true});expect(cases.recovered.status).toBe(200);
 }
 expect(c).toMatchObject({backend:'rootless-podman',profile:'sqlite-read',group:'usage-analytics-variants',network:'none',readonlyBind:true,readonlyRoot:true,uid:1000,isolatedNamespaceChecksPassed:true,freshData:true,removed:true,completed:true,nativeCapsuleSha256:nativeSha,resultSha256:httpSha,groupSha256:'60f6008fdccac497101cc87fbafbe07eaf25a8b7bb5fba5316f09d64f663a347',producerSha256:'40cabd94b1bbd749b6973951b2fe3d498bef0bb6de8136cc24322dfb9a81512f'});expect(c.driverSha256).toBe(hash(readFileSync('test/fixtures/ingress-cohorts/sqlite-read-usage-analytics-variants/http-driver.mjs')));
 expect(h).toMatchObject({classification:'research-only-not-qualification',stage:'complete',seedCounts:{synthetic_usage:3,synthetic_keys:2},rowsUnchanged:true,auth:{anonymousStatus:401,invalidStatus:403},fault:{status:500,projection:null,leaked:true},recovered:{status:200}});
 expect(Object.keys(h.cases).sort()).toEqual(Object.keys(n.observations[0].cases).filter(k=>!['fault','recovered'].includes(k)).sort());for(const [name,item] of Object.entries(h.cases) as [string,any][]){const {nativeMatched,...actual}=item;expect(nativeMatched).toBe(true);expect(actual).toEqual(n.observations[0].cases[name]);}
}
test('retained native and isolated-stock analytics evidence agrees',()=>verify(native,http,controller));
test('changed query and stock isolation evidence is rejected',()=>{const changed=structuredClone(native);changed.observations[0].cases.keys.projection.totalRequests=3;expect(()=>verify(changed,http,controller)).toThrow();expect(()=>verify(native,http,{...controller,network:'host'})).toThrow();});
