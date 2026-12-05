/** Minimal projections for pinned discovery and credential inventory reads. */
export const DB_INVENTORY_IDENTITIES: Readonly<Record<string,readonly [string,string]>> = {
 'GET /api/discovery/results':['e3f657ca4ae8db14052b318675d48e8fba11b5bad695f1736f884c366daaea5d','c7d91f882da585ed628843d3387fda2826f2b8c5'],
 'GET /api/discovery/results/{id}':['dc53c5493e593af1c2b38b491f1620f67119d30c184f150d224976f067c48dab','4a7a23ab38d2e320d5896e3683aa39b6a9b54a0f'],
 'GET /api/v1/registered-keys':['b685fc70391d902c1d67db81cd3eea4eb75300c7b3ce24922e09d771435aacb1','3e657cb4d6b4ccd949160066a62e26f264029dcb'],
 'GET /api/v1/registered-keys/{id}':['157ecdf33d29428f0c17598b6dce0e3cbb48ab219cbeb56f47eef0381bebad4e','2b7225d1ec9b69bcc50fcdac4903a414a3378452'],
 'GET /api/relay/tokens':['f0651b646a9c1158cbfc6db786dc24d4abd462bd633302e420fc93db3a61a226','9193a1c87f8387ff85e7153929a07a15aabde426'],
 'GET /api/relay/tokens/{id}':['c924366c4e68f4c6697b2d0467525e5b8094ab340b7e95fdf22b8f14627973de','fe8765073659563f2bd17f93a8ade39cfacf0054'],
};
const record=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid inventory object');return v as Record<string,unknown>};
const count=(v:unknown)=>{if(!Array.isArray(v))throw Error('invalid inventory list');return v.length};
const quantity=(v:unknown)=>{if(!Number.isSafeInteger(v)||Number(v)<0)throw Error('invalid inventory count');return Number(v)};
export function projectDbInventory(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):Record<string,number>{
 const known=DB_INVENTORY_IDENTITIES[identity.operationId];if(!known||known[0]!==identity.sha256||known[1]!==identity.gitBlobSha)throw Error('unreviewed inventory handler');
 switch(identity.operationId){
  case 'GET /api/discovery/results':return {resultCount:count(record(value).results)};
  case 'GET /api/discovery/results/{id}':{const result=record(record(value).result);return {modelCount:result.models===undefined?0:count(result.models)};}
  case 'GET /api/v1/registered-keys':{const body=record(value),keyCount=count(body.keys);if(quantity(body.total)!==keyCount)throw Error('inconsistent key count');return {keyCount};}
  case 'GET /api/v1/registered-keys/{id}':record(record(value).key);return {keyCount:1};
  case 'GET /api/relay/tokens':return {tokenCount:count(value)};
  case 'GET /api/relay/tokens/{id}':{const body=record(value),usage=record(body.usage);return {logCount:count(body.logs),hourRequests:quantity(record(usage.lastHour).requestCount),dayRequests:quantity(record(usage.lastDay).requestCount)};}
  default:throw Error('unreviewed inventory handler');
 }
}
