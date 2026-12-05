/** Original pinned handlers and helpers with an explicitly synthetic catalog/auth backend. */
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve} from 'node:path';
import ts from 'typescript';
import * as zod from 'zod';
import {resolveQualificationSource} from '../../../scripts/route-source-store.ts';

export function catalogFixtureSourceRoot(): string | undefined {
  const override = process.env.V1_CATALOG_SOURCE_ROOT;
  if (override !== undefined) return override;
  const prepared = resolveQualificationSource(process.cwd()).root;
  return existsSync(prepared) ? prepared : undefined;
}

const sources:Record<string,string>={
 'models/route.ts':'11e62a01a72590e18354e8629024961e707a9ec2a83ea096804f7b0a74b5bf30',
 'models/query/route.ts':'d0801096e8529715341d5c497f7338e8fe153bcacbdcfa6763479d824c37d82b',
 'models/[...model]/route.ts':'de9bcb8b9e7677c73d303d4ae8e5a490aeea1f746455088367827b2b52bb7f03',
 'embeddings/route.ts':'fd0e96f32eeceaa71194a0a26bf7ba2a05827f31ba73102a51b9975ce3d85d56',
 'multimodal-embeddings/route.ts':'e6ab50b68bc8efb5997b9fc7538158bf6592890c59fc5c3b0ef60afc6693bad3',
 'images/generations/route.ts':'ecb22271d53ed19fd8c415a31ec327a9c268b4959473793c63a2bfea9e760f9f',
 'music/generations/route.ts':'a15eb9c4cde25d02c612bbbedab32499734807030ff3ae67eea62676d1d615de',
 'videos/generations/route.ts':'156e32da90424fa6c200025bc3aa686b998e42ed4260ed002482fac02872c7ae',
 'models/catalogFilters.ts':'545c63811518720e02e0df4b24d5586e45837a91a60ac7696ab2e4464aa94bbb',
 'models/catalogDiscovery.ts':'09cfa5d9eef2692524da7d7347636b1aa319317e69e9ba7bbc0973926fc1acc6',
 'models/catalogPagination.ts':'112ad9a5e617cc2cb8cd1caa578e7a44599def7be03f9286bb5ecb5dd77ddba9',
 'models/modelById.ts':'9f991895b631577b2f9c4f160e71886315ac3fdffa33d21cd160c740ccc8f31e',
 '_shared/specialtyCatalog.ts':'01e4705433d03062e66d5e936a544ad6701fd74bcaf7319685308310f65e4f34',
};
const reject=():never=>{throw Error('unapproved fixture dependency');};
export function catalogHarness(root:string){
 if(!isAbsolute(root)||realpathSync(root)!==root)throw Error('invalid source root');
 const base=resolve(root,'src/app/api/v1'),cache=new Map<string,Record<string,any>>();
 const rows=[{id:'fixture/chat',object:'model',owned_by:'fixture',context_length:16000,capabilities:{vision:true}},{id:'fixture/embed',object:'model',owned_by:'fixture',type:'embedding'},{id:'fixture/image',object:'model',owned_by:'fixture',type:'image'},{id:'fixture/music',object:'model',owned_by:'fixture',type:'music'},{id:'fixture/video',object:'model',owned_by:'fixture',type:'video'}];
 let calls=0;const catalog=async(request:Request)=>{calls++;if(request.headers.get('authorization')!=='Bearer fixture-key')return Response.json({error:'denied'},{status:401});return Response.json({object:'list',data:rows});};
 const load=(name:string):Record<string,any>=>{
  const cached=cache.get(name);if(cached)return cached;
  if(!Object.hasOwn(sources,name))return reject();const file=resolve(base,name),rel=relative(base,file);
  if(!rel||rel.startsWith('..')||isAbsolute(rel)||realpathSync(file)!==file)throw Error('invalid fixture source');
  const bytes=readFileSync(file);if(createHash('sha256').update(bytes).digest('hex')!==sources[name])throw Error('source mismatch');
  const code=ts.transpileModule(bytes.toString(),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  const module={exports:{} as Record<string,any>};cache.set(name,module.exports);
  const requireModule=(id:string):unknown=>{
   if(id==='zod')return zod;
   if(id==='next/server')return {after:()=>{}};
   if(id==='@/app/api/v1/models/catalog'||id==='./catalog'||id==='../catalog')return {getUnifiedModelsResponse:catalog};
   if(id==='@/app/api/v1/_shared/specialtyCatalog')return load('_shared/specialtyCatalog.ts');
   if(id==='@/shared/utils/cors')return {CORS_HEADERS:{}};
   if(id==='@omniroute/open-sse/utils/error')return {buildErrorBody:(_code:number,message:string)=>({error:{message}})};
   if(id==='@/middleware/promptInjectionGuard')return {withInjectionGuard:(f:unknown)=>f};
   if(id.startsWith('.')){const target=resolve(base,name,'..',id);const local=relative(base,target);return load(local.endsWith('.ts')?local:local+'.ts');}
   return new Proxy({}, {get:()=>reject});
  };
  new Function('require','module','exports',code)(requireModule,module,module.exports);return module.exports;
 };
 return {load,calls:()=>calls,addQueryModel:()=>rows.push({id:'query',object:'model',owned_by:'fixture',context_length:16000,capabilities:{vision:true}})};
}
