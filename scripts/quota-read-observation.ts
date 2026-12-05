/**
 * Research evidence only: none of the ten quota GETs is qualified here.
 * Client projection and error sanitization, full supported input variants,
 * auth-disabled behavior, fresh qualification replay, and a held candidate are
 * still unproved. Row-count stability is not a byte-for-byte no-write proof.
 * The schedules and models helpers return empty arrays for certain DB failures;
 * preview enforcement can fail open. Do not infer healthy absence from these.
 */
type Case = {status:number; projection:Record<string,unknown>|null; leaked:boolean};
type Observation = {phase:string; driver:string; countsUnchanged:boolean; cases:Record<string,Case|number>};
const routes=['groups','models','plans','plan','pools','pool','log','schedules','usage','preview'] as const;
function need(value:unknown): asserts value {if(!value)throw new Error('quota read observation mismatch');}
export function validateQuotaReadObservation(value:unknown):void {
 const o=value as Observation;need(o&&['cold','warm'].includes(o.phase)&&o.driver==='node:sqlite'&&o.countsUnchanged===true&&o.cases);
 const cases=o.cases;const check=(key:string,status:number,projection?:Record<string,unknown>,leaked=false)=>{const c=cases[key] as Case;need(c&&typeof c==='object'&&c.status===status&&c.leaked===leaked);if(projection)need(JSON.stringify(c.projection)===JSON.stringify(projection));};
 for(const name of routes){check(name,200);need(cases[`denied_${name}`]===401);}
 check('groups',200,{count:2});check('models',200,{count:1});check('plan',200,{source:'manual',dimensions:1});check('pools',200,{count:2,total:2});check('pool',200,{allocations:1,connections:1});check('log',200,{count:1});check('schedules',200,{count:1});check('usage',200,{dimensions:1,limit:100});check('preview',200,{decision:'allow'});
 check('poolsPage',200,{count:1,total:2});for(const key of ['poolsZero','poolsBad'])check(key,200,{count:2,total:2});for(const key of ['logZero','logBad','logPrefix'])check(key,200,{count:1});
 for(const key of ['poolMissing','schedulesMissing','usageMissing','modelsMissing','previewMissing'])check(key,404);check('previewInvalid',400);check('planMissing',200,{source:'manual',dimensions:0});
 for(const [table,names] of [['quota_pools',['pools','pool','schedules','usage','preview']],['quota_groups',['groups']],['provider_plans',['plans','plan']],['quota_consumption',['log']]] as const)for(const name of names){check(`fault_${table}_${name}`,500,undefined,true);check(`recovery_${table}_${name}`,200);}
 for(const [table,name] of [['quota_schedules','schedules'],['combos','models']] as const){check(`fault_${table}_${name}`,200,{count:0});check(`recovery_${table}_${name}`,200,{count:1});}
}

/** Verify matching observations, not client safety or qualification. */
export function validateQuotaReadStock(native:unknown,stock:unknown,controller:unknown):void{
 const n=native as {status:string;qualification:boolean;observations:Observation[]},s=stock as {classification:string;stage:string;rowsUnchanged:boolean;cases:Record<string,Case&{nativeMatched:boolean}>;auth:Record<string,{anonymous:number;invalid:number}>},c=controller as {completed:boolean;removed:boolean;network:string;readonlyRoot:boolean;manifest:string;group:string};
 need(n?.status==='research-observed'&&n.qualification===false&&Array.isArray(n.observations)&&n.observations.length===2);for(const o of n.observations)validateQuotaReadObservation(o);need(n.observations[0]?.phase==='cold'&&n.observations[1]?.phase==='warm'&&JSON.stringify(n.observations[0].cases)===JSON.stringify(n.observations[1].cases));
 need(s?.classification==='research-only-not-qualification'&&s.stage==='complete'&&s.rowsUnchanged===true&&c?.completed===true&&c.removed===true&&c.network==='none'&&c.readonlyRoot===true&&c.group==='quota-read'&&c.manifest==='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32');
 const expected=Object.entries(n.observations[0].cases).filter(([key])=>!key.startsWith('denied_'));need(Object.keys(s.cases).length===expected.length&&Object.keys(s.auth).length===routes.length);
 for(const [key,value] of expected){const got=s.cases[key];need(got&&got.nativeMatched===true);const {nativeMatched,...actual}=got;need(JSON.stringify(actual)===JSON.stringify(value));}
 for(const name of routes)need(s.auth[name]?.anonymous===401&&s.auth[name]?.invalid===403);
}
