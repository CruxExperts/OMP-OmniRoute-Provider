export const MANAGEMENT_PROXY_IDENTITIES:Readonly<Record<string,readonly [string,string]>>={
  "GET /api/v1/management/proxies": [
    "c4a2cb3f49cc1536c85025a9da223b3cb1b8706e392d4a99f2b87b8ccb6640f1",
    "172d792ecc3abb26c7443be7d9a8b4bcfdc93ec0"
  ],
  "GET /api/v1/management/proxies/assignments": [
    "5e7c2a63454f4b4d4950389d2082aa137bb744f539ac16508b0c4a6dded152dc",
    "4f2bc29173c686da1ee52bd6d23eb4f4bd26cff3"
  ],
  "GET /api/v1/management/proxies/health": [
    "4fe74364915954c1c917da2ec351b5298ad7d07afc9df69046ae0f7b31af4597",
    "861b5e5ecdd2c556309e44cda115937bc7d52a1f"
  ],
  "GET /api/v1/management/proxy-subscriptions": [
    "d5aa109e27c053f719778bb7dec67ebf9adb3b8b91ceda52c84828ed59bacd8c",
    "0c77bfe169b3f409f51c7edfb2e16ef962491529"
  ],
  "GET /api/v1/management/proxy-subscriptions/{id}": [
    "125615c1833319c23833319843bac453fbc1c92a3781b8d3c21d80da054ba61b",
    "33c0a754c2a529792f7ba1a283604153819246d3"
  ],
  "GET /api/v1/management/proxy-subscriptions/{id}/nodes": [
    "2c8a52e2129c7a0267ed835f46ebfb1e1da99b0ae06ae568c9af676d7ef3eb56",
    "d6c1322a188cdf0ab9c62d544deb398ee738ade1"
  ]
};
export function projectManagementProxy(id:string,value:unknown):Record<string,number|boolean|null>{
 if(!Object.hasOwn(MANAGEMENT_PROXY_IDENTITIES,id)||!value||typeof value!=='object'||Array.isArray(value))throw Error('invalid proxy view');const v=value as Record<string,unknown>,count=(a:unknown)=>{if(!Array.isArray(a)||a.length>10000)throw Error('invalid collection');return a.length},int=(x:unknown)=>{if(typeof x!=='number'||!Number.isSafeInteger(x)||x<0||x>1000000)throw Error('invalid count');return x};
 if(id.endsWith('/proxies')&&Object.hasOwn(v,'assignmentCount')){const assignmentCount=int(v.assignmentCount),accountReferenceCount=int(v.accountReferenceCount),total=int(v.count);if(count(v.assignments)!==assignmentCount||count(v.accountReferences)>accountReferenceCount||total!==assignmentCount+accountReferenceCount)throw Error('invalid usage summary');return {count:total,assignmentCount,accountReferenceCount};}
 if(id.endsWith('/proxies')&&Object.hasOwn(v,'id')){if(typeof v.id!=='string'||!v.id)throw Error('invalid proxy');return {found:true};}
 if(id.endsWith('/assignments')&&Object.hasOwn(v,'proxy')){if(v.proxy!==null&&typeof v.proxy!=='object'&&typeof v.proxy!=='string')throw Error('invalid resolution');if(typeof v.level!=='string'||!v.level)throw Error('invalid resolution');return {resolved:v.proxy!==null};}
 if(id.endsWith('/proxies')||id.endsWith('/assignments')){const p=v.page;if(!p||typeof p!=='object'||Array.isArray(p))throw Error('invalid page');const r=p as Record<string,unknown>,n=count(v.items),total=int(r.total),limit=int(r.limit),offset=int(r.offset);if(n>limit||n>total||limit<1||limit>200)throw Error('invalid pagination');return {count:n,total,limit,offset};}
 if(id.endsWith('/health')){const n=count(v.items),total=int(v.total);if(n!==total)throw Error('invalid total');const windowHours=v.windowHours;if(windowHours!==null&&(typeof windowHours!=='number'||!Number.isFinite(windowHours)))throw Error('invalid health window');return {count:n,windowHours};}
 if(id.endsWith('/proxy-subscriptions'))return {count:count(v.items)};
 if(id.endsWith('/nodes'))return {nodeCount:count(v.nodes)};
 return {found:typeof v.id==='string'&&v.id.length>0};
}
