import { createServer, request as httpRequest } from 'node:http';
import { spawn } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { readFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { resolve, isAbsolute } from 'node:path';

// Run only inside the controller-owned disposable container's network namespace.
const base = 'http://127.0.0.1:20128';
const marker = 'fixture_probe_reply';
const model = 'fixture-model';
const prefix = 'fixtureprobe';
const image='sha256:2be638c210c7a559643e8f68bdcac2167e4eacfef370fdd9eabb825eebe56d32';
const result = { classification:'research-only-not-qualification',image,seedCounts:{synthetic_home:0},cases:{},rowsUnchanged:false,stage: 'preflight', checks: {}, statuses: {} };
let fake,proxy;let stage = 'preflight';const observedPaths=[]; const requestKinds=[];
function requireCheck(ok, code) { if (!ok) throw Error(code); }
function checkpoint(name) { stage = result.stage = name; }
async function request(method, path, body, headers = {}) {
  const response = await fetch(base + path, { method, headers: { ...(body === undefined ? {} : { 'content-type':'application/json' }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000), redirect:'error' });
  const text = await response.text();
  requireCheck(text.length < 2_000_000, 'response_limit');
  let data; try { data = JSON.parse(text); } catch { data = null; }
  return { status: response.status, data, headers: response.headers };
}
async function run(command,args,env) {
  return await new Promise((done,reject) => {
    const p = spawn(command,args,{cwd:env.HOME,env,stdio:['ignore','pipe','pipe']});
    let out='',err='', exceeded=false;
    for (const [stream, which] of [[p.stdout,'out'],[p.stderr,'err']]) stream.on('data', chunk => { if(which==='out') out+=chunk; else err+=chunk; if(out.length+err.length>2_000_000){exceeded=true;p.kill('SIGKILL');} });
    const timer=setTimeout(()=>p.kill('SIGKILL'),45000);
    p.on('error',()=>{ clearTimeout(timer); reject(Error('omp_start')); });
    p.on('close',(code,signal)=>{clearTimeout(timer); if(exceeded||signal) reject(Error('omp_timeout_or_limit')); else done({code,out,err});});
  });
}
try {
  requireCheck(process.env.PROBE_DISPOSABLE === 'yes', 'disposable_confirmation_required');
  requireCheck(isAbsolute(process.env.OMP_PROBE_BINARY || '') && isAbsolute(process.env.OMP_PROBE_HOME || ''), 'absolute_omp_paths_required');
  requireCheck(resolve(process.env.OMP_PROBE_HOME) === resolve('/tmp','omp-probe'), 'private_profile_required');
  await mkdir(process.env.OMP_PROBE_HOME,{recursive:true,mode:0o700});
  const archive = await readFile('/qualification/provider.tgz');
  requireCheck(archive.length > 0 && archive.length < 80_000_000 && /^[a-f0-9]{64}$/.test(process.env.PROBE_ARCHIVE_SHA256 || '') && createHash('sha256').update(archive).digest('hex') === process.env.PROBE_ARCHIVE_SHA256, 'archive_identity');
  const manifest = JSON.parse(execFileSync('tar',['-xOzf','/qualification/provider.tgz','package/package.json'],{timeout:10000,maxBuffer:1000000}).toString());
  requireCheck(manifest.name==='@cruxexperts/cruxomni-omp-client' && /^\d+\.\d+\.\d+$/.test(manifest.version), 'archive_manifest');
  const integrity='sha512-'+createHash('sha512').update(archive).digest('base64');
  const fakeKey = `fixture-${randomBytes(18).toString('hex')}`;
  const counts = { models:0, inference:0, other:0, registryMetadata:0, registryTarball:0, registryCredential:0 };
  fake = createServer(async (req,res) => {
    const url = decodeURIComponent((req.url || '').split('?')[0]);
    if ((req.method==='GET' || req.method==='HEAD') && url===`/${manifest.name}`) { if(req.headers.authorization||req.headers.cookie){counts.registryCredential++; res.writeHead(403).end();return;} if(req.method==='GET') counts.registryMetadata++; const data=JSON.stringify({name:manifest.name,'dist-tags':{latest:manifest.version},versions:{[manifest.version]:{...manifest,dist:{tarball:`http://127.0.0.1:${fake.address().port}/candidate.tgz`,integrity}}}});res.writeHead(200,{'content-type':'application/json'}).end(req.method==='HEAD'?'':data); return; }
    if ((req.method==='GET' || req.method==='HEAD') && url==='/candidate.tgz') { if(req.headers.authorization||req.headers.cookie){counts.registryCredential++; res.writeHead(403).end();return;} if(req.method==='GET') counts.registryTarball++; res.writeHead(200,{'content-type':'application/octet-stream','content-length':archive.length}).end(req.method==='HEAD'?undefined:archive); return; }
    const chunks=[]; let size=0;
    for await (const chunk of req) { size+=chunk.length; if(size>1_000_000){res.writeHead(413).end(); return;} chunks.push(chunk); }
    if(req.method==='GET' && req.url?.split('?')[0]==='/v1/models') {
      counts.models++; res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({object:'list',data:[{id:model,object:'model',owned_by:'fixture'}]})); return;
    }
    if(req.method==='POST' && req.url?.split('?')[0]==='/v1/chat/completions') {
      counts.inference++; let body;try{body=JSON.parse(Buffer.concat(chunks).toString());}catch{};
      const messages=body?.messages; const probe=body?.stream===true && !body?.tools?.length && Array.isArray(messages) && messages.length===1 && messages[0]?.role==='user' && messages[0]?.content==='What is 17 times 23? Answer with only the number.\n'; const user=body?.stream===true && Array.isArray(messages) && messages.some(m=>m?.role==='user' && JSON.stringify(m.content).includes('Reply briefly.')); requestKinds.push(probe?'thinking-probe':user?'user':'unknown');
      if(body?.stream){res.writeHead(200,{'content-type':'text/event-stream'}); for(const chunk of [{id:'fixture',object:'chat.completion.chunk',created:1,model,choices:[{index:0,delta:{role:'assistant',content:marker},finish_reason:null}]},{id:'fixture',object:'chat.completion.chunk',created:1,model,choices:[{index:0,delta:{},finish_reason:'stop'}],usage:{prompt_tokens:3,completion_tokens:5,total_tokens:8}}]) res.write(`data: ${JSON.stringify(chunk)}\n\n`); res.end('data: [DONE]\n\n');}
      else res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({id:'fixture',object:'chat.completion',created:1,model,choices:[{index:0,message:{role:'assistant',content:marker},finish_reason:'stop'}],usage:{prompt_tokens:3,completion_tokens:5,total_tokens:8}})); return;
    }
    counts.other++; res.writeHead(404).end();
  });
  await new Promise((ok,bad)=>{fake.once('error',bad);fake.listen(0,'127.0.0.1',ok);});
  const port=fake.address().port;
  proxy=createServer((req,res)=>{const path=(req.url||'').split('?')[0];if(req.method==='POST')observedPaths.push(path);const upstream=httpRequest({hostname:'127.0.0.1',port:20128,path:req.url,method:req.method,headers:req.headers},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res);});upstream.on('error',()=>res.writeHead(502).end());req.on('aborted',()=>upstream.destroy());req.pipe(upstream);});
  await new Promise((ok,bad)=>{proxy.once('error',bad);proxy.listen(0,'127.0.0.1',ok);});
  const gateway=`http://127.0.0.1:${proxy.address().port}`;
  checkpoint('stock-read');
  const empty=await request('GET','/v1/models'); result.statuses.initialModels=empty.status;
  result.checks.initialModelsJson=Boolean(empty.data && Array.isArray(empty.data.data));
  const templates=await request('GET','/api/key-templates');result.statuses.templates=templates.status;
  const usage=await request('GET','/api/usage/local-summary');result.statuses.usage=usage.status;
  checkpoint('management-auth');
  let cookie={};
  if(process.env.INITIAL_PASSWORD){const login=await request('POST','/api/auth/login',{password:process.env.INITIAL_PASSWORD});result.statuses.login=login.status;requireCheck(login.status===200,'login_rejected');const c=login.headers.getSetCookie?.() || [];cookie={cookie:c.map(x=>x.split(';',1)[0]).join('; ')};requireCheck(cookie.cookie.length>0,'login_cookie_missing');}
  checkpoint('fresh-database');
  for(const [path,field] of [['/api/provider-nodes','nodes'],['/api/providers','connections'],['/api/keys','keys']]) { const check=await request('GET',path,undefined,cookie); requireCheck(check.status===200 && Array.isArray(check.data?.[field]) && check.data[field].length===0,'database_not_fresh'); }
  result.checks.freshDatabase=true;
  checkpoint('node-create');
  let r=await request('POST','/api/provider-nodes',{name:'Fixture Provider',prefix,apiType:'chat',type:'openai-compatible',baseUrl:`http://127.0.0.1:${port}/v1`},cookie);result.statuses.nodeCreate=r.status;requireCheck(r.status===201 && typeof r.data?.node?.id==='string','node_create_rejected');const node=r.data.node.id;
  checkpoint('provider-create');
  r=await request('POST','/api/providers',{provider:node,name:'Fixture Connection',apiKey:fakeKey,providerSpecificData:{autoFetchModels:false}}, {...cookie,'x-skip-model-sync':'true'});result.statuses.providerCreate=r.status;requireCheck(r.status===201 && typeof r.data?.connection?.id==='string','provider_create_rejected');
  checkpoint('model-create');
  r=await request('POST','/api/provider-models',{provider:node,modelId:model,modelName:'Fixture Model',apiFormat:'chat-completions',supportedEndpoints:['chat','embeddings']},cookie);result.statuses.modelCreate=r.status;requireCheck([200,201].includes(r.status),'model_create_rejected');
  r=await request('POST','/api/provider-models',{provider:node,modelId:'fixture-response',modelName:'Fixture Response',apiFormat:'responses',supportedEndpoints:['responses']},cookie);requireCheck([200,201].includes(r.status),'response_model_create_rejected');
  checkpoint('key-create');
  r=await request('POST','/api/keys',{name:'Fixture runtime',allowUsageCommand:true},cookie);result.statuses.keyCreate=r.status;requireCheck([200,201].includes(r.status) && typeof r.data?.key==='string','key_create_rejected');const key=r.data.key;
  checkpoint('discovery');
  let discovered; for(let attempt=0; attempt<15; attempt++){ r=await request('GET','/v1/models',undefined,{authorization:`Bearer ${key}`}); discovered=Array.isArray(r.data?.data)?r.data.data.find(x=>x?.id===`${prefix}/${model}`):undefined; if(discovered) break; await new Promise(resolve=>setTimeout(resolve,1000)); } result.statuses.runtimeModels=r.status; result.checks.gatewayModelDiscovered=!!discovered; requireCheck(r.status===200 && discovered,'gateway_model_missing');
  checkpoint('omp-install');
  const env={PATH:process.env.PATH||'/usr/bin:/bin',HOME:process.env.OMP_PROBE_HOME,OMP_PROFILE:'fixture-probe',OMP_OMNIROUTE_BASE_URL:gateway,OMP_OMNIROUTE_API_KEY:key,NO_COLOR:'1',LANG:'C.UTF-8'};
  let child=await run(process.env.OMP_PROBE_BINARY,['--profile=fixture-probe','install',`${manifest.name}@${manifest.version}`,'--json'],{...env,npm_config_registry:`http://127.0.0.1:${port}`,BUN_CONFIG_REGISTRY:`http://127.0.0.1:${port}`,BUN_INSTALL_CACHE_DIR:resolve(env.HOME,'cache')});result.checks.ompInstallExit=child.code===0;result.checks.localArchiveFetched=counts.registryMetadata>0 && counts.registryTarball===1 && counts.registryCredential===0;requireCheck(result.checks.ompInstallExit && result.checks.localArchiveFetched,'omp_install_failed');
  checkpoint('omp-discovery');
  child=await run(process.env.OMP_PROBE_BINARY,['--profile=fixture-probe','models','refresh','--json'],env);result.checks.ompDiscoveryExit=child.code===0;let entries;try{entries=JSON.parse(child.out);}catch{};result.checks.ompModelPresent=JSON.stringify(entries||null).includes(`${prefix}/${model}`);requireCheck(result.checks.ompDiscoveryExit&&result.checks.ompModelPresent,'omp_discovery_failed');
  checkpoint('omp-inference');
  const cases=[['normal_chat','normal-chat','chat/completions',model],['normal_alias','normal-v1-chat','v1/chat/completions',model],['normal_responses','normal-responses','responses','fixture-response'],['raw_chat','raw-chat','chat/completions',model],['raw_alias','raw-v1-chat','v1/chat/completions',model],['raw_responses','raw-responses','responses','fixture-response'],['canonical_chat','canonical','chat/completions',model],['canonical_responses','canonical','responses','fixture-response']];
  for(const [name,choice,suffix,selectedModel] of cases){
    child=await run(process.env.OMP_PROBE_BINARY,['--profile=fixture-probe','plugin','config','set',manifest.name,'vscodeInferenceAlias',choice],env);
    const configured=child.code===0;
    const before=observedPaths.length,previous=counts.inference,kindBefore=requestKinds.length;
    child=await run(process.env.OMP_PROBE_BINARY,['--profile=fixture-probe','--no-session','--print','--mode=json','--model',`omniroute/${prefix}/${selectedModel}`,'Reply briefly.'],env);
    const expected=choice==='canonical'?`/v1/${suffix}`:`/api/v1/vscode/${choice.startsWith('raw-')?'raw/':''}fixed-placeholder/${suffix}`;
    const paths=observedPaths.slice(before),kinds=requestKinds.slice(kindBefore),total=counts.inference-previous;
    const events=child.out.split('\n').flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
    const reply=events.some(e=>e?.type==='message_end' && e.message?.role==='assistant' && e.message?.stopReason==='stop' && Array.isArray(e.message.content) && e.message.content.length===1 && e.message.content[0]?.type==='text' && e.message.content[0]?.text===marker);
    const thinkingProbes=kinds.filter(kind=>kind==='thinking-probe').length;
    result.cases[name]={configured,exitOk:child.code===0,reply,exactPath:paths.length===total && paths.every(path=>path===expected),requestCount:kinds.filter(kind=>kind==='user').length,providerRequests:kinds.filter(kind=>kind==='user').length,thinkingProbes,keyInOutput:child.out.includes(key)||child.err.includes(key)};
    const item=result.cases[name];requireCheck(item.configured&&item.exitOk&&item.reply&&item.exactPath&&item.requestCount===1&&item.providerRequests===1&&thinkingProbes<=40&&kinds.length===total&&total===thinkingProbes+1&&!item.keyInOutput,'inference_case_failed');
  }
  result.checks.complete=true; checkpoint('complete');
} catch(e) { result.error = typeof e?.message==='string' && /^[a-z_]+$/.test(e.message) ? e.message : 'operation_failed'; result.stage=stage; }
finally { for(const name of ['normal_chat','normal_alias','normal_responses','raw_chat','raw_alias','raw_responses','canonical_chat','canonical_responses'])result.cases[name]??={notRun:true};if(proxy){proxy.closeIdleConnections();await new Promise(resolve=>proxy.close(resolve));}if(fake){fake.closeIdleConnections();await new Promise(resolve=>fake.close(resolve));}console.log(JSON.stringify(result)); }
