// Research-only stock observation. All provider traffic remains inside this network namespace.
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { readdir } from 'node:fs/promises';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const base='http://127.0.0.1:20128',dataDir='/qualification/usage-data';
const result={classification:'research-only-not-qualification',stage:'complete',image,seedCounts:{synthetic_home:0},cases:{},rowsUnchanged:false};
const names=['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'];
let server,db,calls=0;const closedCalls=new Set();
try {
 if(process.env.PROBE_DISPOSABLE!=='yes'||process.env.DATA_DIR!==dataDir||process.getuid()!==1000||JSON.stringify((await readdir('/sys/class/net')).sort())!=='["lo"]')throw Error('isolation');
 server=createServer((req,res)=>{const callId=++calls;let text='';req.on('data',chunk=>{text+=chunk;if(text.length>1000000)req.destroy();});req.on('end',()=>{let body;try{body=JSON.parse(text)}catch{res.writeHead(400).end();return}const c=(delta,finish=null)=>`data: ${JSON.stringify({id:'chatcmpl-fixture',object:'chat.completion.chunk',created:1,model:'live',choices:[{index:0,delta,finish_reason:finish}]})}\n\n`;res.writeHead(200,{'content-type':'text/event-stream'});if(text.includes('fixture-slow')){res.write(c({content:'fixture-partial'}));res.on('close',()=>{closedCalls.add(callId);});setTimeout(()=>res.end(c({},'stop')+'data: [DONE]\n\n'),2000).unref();return;}res.end(c({tool_calls:[{index:0,id:'call-fixture',type:'function',function:{name:'fixture',arguments:'{}'}}]})+c({},'tool_calls')+'data: [DONE]\n\n');});});
 await new Promise((resolve,reject)=>server.listen(20129,'127.0.0.1',resolve).once('error',reject));
 const call=async(path,init={})=>{const response=await fetch(base+path,{...init,redirect:'error',signal:AbortSignal.timeout(20000)});const text=await response.text();if(text.length>2000000)throw Error('body_limit');return {response,text};};
 const login=await call('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password:process.env.INITIAL_PASSWORD})});if(login.response.status!==200)throw Error('login');
 const cookie=(login.response.headers.getSetCookie?.()||[]).map(v=>v.split(';',1)[0]).join('; ');if(!cookie)throw Error('cookie');
 const keyResponse=await call('/api/keys',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({name:'fixture-only'})});const key=JSON.parse(keyResponse.text).key;if(typeof key!=='string')throw Error('key');
 db=new DatabaseSync(dataDir+'/storage.sqlite');db.exec('PRAGMA busy_timeout=5000');const now=new Date().toISOString(),id='openai-compatible-chat-fixture';
 db.prepare('INSERT INTO provider_nodes (id,type,name,prefix,api_type,base_url,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id,'openai-compatible','Fixture','fixture','chat','http://127.0.0.1:20129/v1',now,now);
 db.prepare('INSERT INTO provider_connections (id,provider,auth_type,name,is_active,api_key,provider_specific_data,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run('fixture-connection',id,'apikey','Fixture',1,'synthetic-provider-key',JSON.stringify({baseUrl:'http://127.0.0.1:20129/v1'}),now,now);
 for(const [i,name] of names.entries()){
  const raw=i>=3&&i<6,sub=i===6?'chat/completions':i===7?'responses':i%3===0?'chat/completions':i%3===1?'v1/chat/completions':'responses',url=i>=6?`/v1/${sub}`:`/api/v1/vscode/${raw?'raw/':''}fixed-placeholder/${sub}`;
  const body={model:'fixture/live',stream:true,...(sub==='responses'?{input:'hello'}:{messages:[{role:'user',content:'hello'}]}),tools:[{type:'function',function:{name:'fixture',parameters:{type:'object'}}}]};
  const before=calls;try{const output=await call(url,{method:'POST',headers:{authorization:`Bearer ${key}`,'x-api-key':key,'content-type':'application/json'},body:JSON.stringify(body)});result.cases[name]={status:output.response.status,media:output.response.headers.get('content-type')?.split(';')[0]||null,providerDispatched:calls>before,toolMarker:output.text.includes('call-fixture'),credentialLeak:output.text.includes(key)||output.text.includes('synthetic-provider-key')};}catch{result.cases[name]={status:null,providerDispatched:calls>before,error:true};}
 }
 result.auth={};result.abort={};
 for(const [i,name] of names.entries()){
  const raw=i>=3&&i<6,sub=i===6?'chat/completions':i===7?'responses':i%3===0?'chat/completions':i%3===1?'v1/chat/completions':'responses',url=i>=6?`/v1/${sub}`:`/api/v1/vscode/${raw?'raw/':''}fixed-placeholder/${sub}`;
  const requestBody={model:'fixture/live',stream:true,...(sub==='responses'?{input:'fixture-slow'}:{messages:[{role:'user',content:'fixture-slow'}]})};
  result.auth[name]={};
  for(const [mode,headers] of [['anonymous',{}],['invalid',{authorization:'Bearer fixture-invalid','x-api-key':'fixture-invalid'}]]){
   const before=calls;const reply=await call(url,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(requestBody)});result.auth[name][mode]={status:reply.response.status,providerDispatched:calls>before,credentialLeak:reply.text.includes(key)};
  }
  const controller=new AbortController(),before=calls;const response=await fetch(base+url,{method:'POST',headers:{authorization:`Bearer ${key}`,'x-api-key':key,'content-type':'application/json'},body:JSON.stringify(requestBody),signal:controller.signal,redirect:'error'});const reader=response.body.getReader();await reader.read();controller.abort();await new Promise(resolve=>setTimeout(resolve,800));result.abort[name]={status:response.status,providerDispatched:calls===before+1,providerClosed:closedCalls.has(before+1)};
 }

}catch(error){result.failure=['isolation','login','cookie','key','body_limit'].includes(error?.message)?error.message:'setup_failed';}
finally{for(const name of names)result.cases[name]??={status:null,providerDispatched:false,notRun:true};try{db?.close()}catch{}if(server)await new Promise(resolve=>server.close(resolve));console.log(JSON.stringify(result));}
