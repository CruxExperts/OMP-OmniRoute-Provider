/** Candidate bounded projections for the pinned v1 catalog family; none are eligible by this mapping. */
const models=['11e62a01a72590e18354e8629024961e707a9ec2a83ea096804f7b0a74b5bf30','babb86da5a8150bc52623021cfc9d574866eaddb'] as const;
const query=['d0801096e8529715341d5c497f7338e8fe153bcacbdcfa6763479d824c37d82b','e7c4ed486a12f3312039c7bb95c9c7c0f274f03e'] as const;
const model=['de9bcb8b9e7677c73d303d4ae8e5a490aeea1f746455088367827b2b52bb7f03','a24816a4e0c36c185d65cad94e38708724d5ec22'] as const;
export const V1_CATALOG_IDENTITIES:Readonly<Record<string,readonly [string,string]>>={
 'GET /api/v1/models':models,'HEAD /api/v1/models':models,
 'GET /api/v1/models/query':query,'HEAD /api/v1/models/query':query,'POST /api/v1/models/query':query,
 'GET /api/v1/models/{model}':model,'HEAD /api/v1/models/{model}':model,
 'GET /api/v1/embeddings':['fd0e96f32eeceaa71194a0a26bf7ba2a05827f31ba73102a51b9975ce3d85d56','d631c863ec448df6a1bf5a91d2b34bc7aade67c1'],
 'GET /api/v1/multimodal-embeddings':['e6ab50b68bc8efb5997b9fc7538158bf6592890c59fc5c3b0ef60afc6693bad3','2182c9cb6a1659f28d68327f8479b84b25576b47'],
 'GET /api/v1/images/generations':['ecb22271d53ed19fd8c415a31ec327a9c268b4959473793c63a2bfea9e760f9f','d2ce0ea88220d0fe47d3f72e72d31a710529b20f'],
 'GET /api/v1/music/generations':['a15eb9c4cde25d02c612bbbedab32499734807030ff3ae67eea62676d1d615de','2555a437684e5621528428fd0d95395783461e4a'],
 'GET /api/v1/videos/generations':['156e32da90424fa6c200025bc3aa686b998e42ed4260ed002482fac02872c7ae','40f2d212156ca57b1da26ec737d9781e430ef46a'],
};
/** Only a bounded count or presence flag crosses the client boundary. */
export function projectV1Catalog(identity:{operationId:string;sha256:string;gitBlobSha:string},body:unknown):{modelCount:number}|{found:true}|undefined {
 const expected=Object.hasOwn(V1_CATALOG_IDENTITIES,identity.operationId)?V1_CATALOG_IDENTITIES[identity.operationId]:undefined;
 if(!expected||identity.sha256!==expected[0]||identity.gitBlobSha!==expected[1])throw Error('unreviewed v1 catalog source');
 if(identity.operationId.startsWith('HEAD ')){if(body!==undefined)throw Error('unexpected HEAD body');return undefined;}
 if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid catalog response');
 const row=body as Record<string,unknown>;
 if(identity.operationId==='GET /api/v1/models/{model}'||identity.operationId==='GET /api/v1/models/query'){
  if(row.object!=='model'||typeof row.id!=='string'||!row.id||row.id.length>1024)throw Error('invalid model response');return {found:true};
 }
 if(row.object!=='list'||!Array.isArray(row.data)||row.data.length>10000)throw Error('invalid catalog response');
 return {modelCount:row.data.length};
}
