// Fresh network-isolated stock image with API key enforcement disabled.
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {lstat,readFile,readdir,realpath} from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32',dataDir='/qualification/usage-data',base='http://127.0.0.1:20128';
const result={classification:'research-only-not-qualification',stage:'preflight',image,seedCounts:{synthetic_home:0},cases:{},limitations:['Fresh synthetic image with REQUIRE_API_KEY disabled and no initial password; other authentication configurations are not inferred.','Only key_value and proxy_payload_traffic table contents are observed; asynchronous work may overlap.']};
let db;const check=(v,c)=>{if(!v)throw Error(c)};
async function request(method,url,headers){const response=await fetch(base+url,{method,headers,...(method==='POST'?{body:JSON.stringify({kind:'embedding',limit:2})}:{}),redirect:'error',signal:AbortSignal.timeout(30000)}),raw=await response.text();check(raw.length<=2000000,'body_limit');let body;try{body=JSON.parse(raw)}catch{throw Error('invalid_json')}return {status:response.status,projection:body.object==='list'&&Array.isArray(body.data)?{modelCount:body.data.length}:body.object==='model'?{found:true}:{}};}

try{
 check(process.env.PROBE_DISPOSABLE==='yes'&&process.env.DATA_DIR===dataDir&&process.env.PROBE_IMAGE_DIGEST===image&&process.env.REQUIRE_API_KEY==='false'&&!process.env.INITIAL_PASSWORD,'boundary');check(process.getuid()===1000&&JSON.stringify((await readdir('/sys/class/net')).sort())==='["lo"]','isolation');
 const native=JSON.parse(await readFile('/qualification/usage/native.json','utf8'));check(native.status==='research-observed'&&native.qualification===false&&native.observations?.length===2,'native_input');
 const file=dataDir+'/storage.sqlite',info=await lstat(file);check(info.isFile()&&!info.isSymbolicLink()&&await realpath(file)===file,'database_path');db=new DatabaseSync(file);db.exec('PRAGMA busy_timeout=5000');
 const tables=['key_value','proxy_payload_traffic'],state=()=>Object.fromEntries(tables.map(t=>[t,createHash('sha256').update(JSON.stringify(db.prepare(`SELECT * FROM "${t}"`).all().map(r=>JSON.stringify(r)).sort())).digest('hex')]));
 result.stage='requests';for(const [name,method,url] of [['models_get','GET','/api/v1/models'],['query_get','GET','/api/v1/models/query'],['query_post','POST','/api/v1/models/query'],['model_get','GET','/api/v1/models/fixture-missing']]){const before=state(),anonymous=await request(method,url,{}),middle=state(),invalid=await request(method,url,{authorization:'Bearer fixture-invalid'}),after=state();result.cases[name]={anonymous,invalid,anonymousChangedTables:tables.filter(t=>before[t]!==middle[t]),invalidChangedTables:tables.filter(t=>middle[t]!==after[t])};}
 result.rowsUnchanged=Object.values(result.cases).every(row=>row.anonymousChangedTables.length===0&&row.invalidChangedTables.length===0);result.stage='complete';
}catch(error){result.error=typeof error?.message==='string'&&/^[a-z_]+$/.test(error.message)?error.message:'operation_failed';process.exitCode=1}finally{if(db)db.close();console.log(JSON.stringify(result))}
