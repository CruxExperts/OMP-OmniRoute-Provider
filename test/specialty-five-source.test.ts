import {expect,test} from 'bun:test';
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve} from 'node:path';
import ts from 'typescript';
import {catalogFixtureSourceRoot} from './fixtures/v1-catalog/route-harness.ts';
const sourceRoot = catalogFixtureSourceRoot();
const sourceHashes:Record<string,string>={
 '_shared/specialtyCatalog.ts':'01e4705433d03062e66d5e936a544ad6701fd74bcaf7319685308310f65e4f34',
 'embeddings/route.ts':'fd0e96f32eeceaa71194a0a26bf7ba2a05827f31ba73102a51b9975ce3d85d56',
 'multimodal-embeddings/route.ts':'e6ab50b68bc8efb5997b9fc7538158bf6592890c59fc5c3b0ef60afc6693bad3',
 'images/generations/route.ts':'ecb22271d53ed19fd8c415a31ec327a9c268b4959473793c63a2bfea9e760f9f',
 'music/generations/route.ts':'a15eb9c4cde25d02c612bbbedab32499734807030ff3ae67eea62676d1d615de',
 'videos/generations/route.ts':'156e32da90424fa6c200025bc3aa686b998e42ed4260ed002482fac02872c7ae',
};
function harness(root:string){
 if(!isAbsolute(root)||realpathSync(root)!==root)throw Error('invalid fixture source root');const base=resolve(root,'src/app/api/v1'),cache=new Map<string,Record<string,any>>();let failing=false,calls=0;
 const catalog={getUnifiedModelsResponse:async()=>{calls++;return failing?Response.json({error:{message:'fixture-private-upstream-marker'}},{status:503}):Response.json({object:'list',data:[{id:'fixture-embedding',type:'embedding'},{id:'fixture-image',type:'image'},{id:'fixture-music',type:'music'},{id:'fixture-video',type:'video'}]});}};
 const load=(name:string):Record<string,any>=>{if(cache.has(name))return cache.get(name)!;const f=resolve(base,name),rel=relative(base,f);if(!rel||rel.startsWith('..')||isAbsolute(rel)||realpathSync(f)!==f||!Object.hasOwn(sourceHashes,name))throw Error('invalid source');const bytes=readFileSync(f);if(createHash('sha256').update(bytes).digest('hex')!==sourceHashes[name])throw Error('source drift');const module={exports:{} as Record<string,any>};cache.set(name,module.exports);const code=ts.transpileModule(bytes.toString(),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const dep=(id:string):unknown=>{if(id==='@/app/api/v1/models/catalog')return catalog;if(id==='@/app/api/v1/_shared/specialtyCatalog')return load('_shared/specialtyCatalog.ts');if(id==='../embeddings/route')return load('embeddings/route.ts');if(id==='@/middleware/promptInjectionGuard')return {withInjectionGuard:(fn:unknown)=>fn};return new Proxy({},{get:()=>()=>{throw Error('unused dependency');}});};new Function('require','module','exports',code)(dep,module,module.exports);return module.exports;};return {load,setFailure:(v:boolean)=>{failing=v;},calls:()=>calls};
}
for(const [name,kind] of [['embeddings','embedding'],['multimodal-embeddings','embedding'],['images/generations','image'],['music/generations','music'],['videos/generations','video']] as const)test.skipIf(!sourceRoot)(`${name} pinned GET propagates catalog failure and recovers`,async()=>{
 const f=harness(sourceRoot!),route=f.load(name+'/route.ts'),request=new Request('http://fixture.invalid/api/v1/'+name);f.setFailure(true);const failure=await route.GET(request);expect(failure.status).toBe(503);expect(f.calls()).toBe(1);f.setFailure(false);const recovery=await route.GET(request);expect(recovery.status).toBe(200);expect((await recovery.json()).data.map((v:{type:string})=>v.type)).toEqual([kind]);expect(f.calls()).toBe(2);
});
