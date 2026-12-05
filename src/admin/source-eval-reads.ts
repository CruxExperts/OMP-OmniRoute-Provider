/** Bounded views of the pinned evaluation inventory and suite handlers. */
export const EVAL_READ_IDENTITIES:Readonly<Record<string,readonly [string,string]>>={
 'GET /api/evals':['135bd227b763ad263484889c22ac9122c9e5dd5624472d7118a66af5b9d62d4a','3415c71fcd0e447aaaeb5ce348e0e3e11da1c8ba'],
 'GET /api/evals/{suiteId}':['675eacee187658a10856490a9f97cddbe0f56748fd149f226fb0cbd903a475e9','1f69e6ebe5038bbb98f8293126568816982fd8a6'],
 'GET /api/evals/suites/{suiteId}':['2ac21f23f4dde13dbd0f1ca8ab6f1b964610366f08ce28df87947a9678164d53','b5b29573341b8913bb43e38119e0e35e58636657'],
};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('invalid evaluation object');return v as Record<string,unknown>};
const list=(v:unknown):unknown[]=>{if(!Array.isArray(v))throw Error('invalid evaluation list');return v};
export function projectEvalRead(identity:{operationId:string;sha256:string;gitBlobSha:string},value:unknown):Record<string,number>{
 const known=EVAL_READ_IDENTITIES[identity.operationId];if(!known||known[0]!==identity.sha256||known[1]!==identity.gitBlobSha)throw Error('unreviewed evaluation handler');const body=object(value);
 if(identity.operationId==='GET /api/evals'){const suites=list(body.suites),sources=suites.map(x=>object(x).source);if(sources.some(x=>x!=='built-in'&&x!=='custom'))throw Error('unknown suite source');return {suiteCount:suites.length,builtInCount:sources.filter(x=>x==='built-in').length,customCount:sources.filter(x=>x==='custom').length,runCount:list(body.recentRuns).length,targetCount:list(body.targets).length,keyCount:list(body.apiKeys).length};}
 const suite=identity.operationId==='GET /api/evals/suites/{suiteId}'?object(body.suite):body;return {caseCount:list(suite.cases).length};
}
