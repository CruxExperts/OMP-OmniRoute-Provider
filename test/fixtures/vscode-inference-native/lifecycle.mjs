// Pinned direct handlers and disposable native SQLite. The only outbound transport is synthetic.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {existsSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
let calls=0;const chunk=(delta,finish=null)=>`data: ${JSON.stringify({id:'chatcmpl-fixture',object:'chat.completion.chunk',created:1,model:'live',choices:[{index:0,delta,finish_reason:finish}]})}\n\n`;
const server=createServer((req,res)=>{calls++;let text='';req.on('data',part=>{text+=part;if(text.length>1000000)req.destroy();});req.on('end',()=>{res.writeHead(200,{'content-type':'text/event-stream'});res.end(chunk({tool_calls:[{index:0,id:'call-fixture',type:'function',function:{name:'fixture',arguments:'{}'}}]})+chunk({},'tool_calls')+'data: [DONE]\n\n');});});
await new Promise((resolve,reject)=>server.listen(20129,'127.0.0.1',resolve).once('error',reject));
const routes={};for(const [label,base] of [['normal','../../app/api/v1/vscode/[token]'],['raw','../../app/api/v1/vscode/raw/[token]']])for(const [name,suffix] of [['chat','chat/completions'],['alias','v1/chat/completions'],['responses','responses']])routes[label+'_'+name]=await import(base+'/'+suffix+'/route.ts');
routes.canonical_chat=await import('../../app/api/v1/chat/completions/route.ts');routes.canonical_responses=await import('../../app/api/v1/responses/route.ts');
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));const core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');
try{
 const settings=await import('./settings.ts');await settings.updateSettings({requireLogin:true,setupComplete:true,requireAuthForModels:true,hideAutoCombos:true});const keys=await import('./apiKeys.ts'),key=await keys.createApiKey('fixture-only','fixture-machine');
 const now=new Date().toISOString(),id='openai-compatible-chat-fixture';if(phase==='cold'){
 db.prepare('INSERT INTO provider_nodes (id,type,name,prefix,api_type,base_url,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(id,'openai-compatible','Fixture','fixture','chat','http://127.0.0.1:20129/v1',now,now);
 db.prepare('INSERT INTO provider_connections (id,provider,auth_type,name,is_active,api_key,provider_specific_data,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)').run('fixture-connection',id,'apikey','Fixture',1,'synthetic-provider-key',JSON.stringify({baseUrl:'http://127.0.0.1:20129/v1'}),now,now);
 }
 const cases={};for(const [name,route] of Object.entries(routes)){const [label,kind]=name.split('_'),raw=label==='raw',sub=kind==='chat'?'chat/completions':kind==='alias'?'v1/chat/completions':'responses';const body={model:'fixture/live',stream:true,...(kind==='responses'?{input:'hello'}:{messages:[{role:'user',content:'hello'}]}),tools:[{type:'function',function:{name:'fixture',parameters:{type:'object'}}}]};const before=calls;const path=label==='canonical'?`/api/v1/${sub}`:`/api/v1/vscode/${raw?'raw/':''}fixed-placeholder/${sub}`;try{const response=await route.POST(new Request(`http://fixture.invalid${path}`,{method:'POST',headers:{authorization:`Bearer ${key.key}`,'x-api-key':key.key,'content-type':'application/json'},body:JSON.stringify(body)}));const text=await response.text();cases[name]={status:response.status,media:response.headers.get('content-type')?.split(';')[0]||null,providerDispatched:calls>before,toolMarker:text.includes('call-fixture'),credentialLeak:text.includes(key.key)||text.includes('synthetic-provider-key')};}catch{cases[name]={status:null,providerDispatched:calls>before,error:true};}}
 await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:false})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();await new Promise(resolve=>server.close(resolve));}
process.exit(0);
