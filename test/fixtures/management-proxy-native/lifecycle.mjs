// Pinned management handlers, synthetic disabled subscriptions and disposable SQLite.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
import path from 'node:path';
const phase=process.argv[2];assert.ok(['cold','warm'].includes(phase));assert.equal(process.cwd(),'/work/app');assert.equal(process.env.INGRESS_APPROVED_SANDBOX,'1');assert.equal(process.env.DATA_DIR,'/work/sqlite-read-native');process.env.NODE_ENV='test';
const beforeImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite'));assert.equal(beforeImport,phase==='warm');
const {projectManagementProxy,MANAGEMENT_PROXY_IDENTITIES}=await import('/work/fixture/sqlite-read-projection.ts');
const specs=[['proxies','/api/v1/management/proxies','proxies/route.ts'],['assignments','/api/v1/management/proxies/assignments','proxies/assignments/route.ts'],['health','/api/v1/management/proxies/health','proxies/health/route.ts'],['subscriptions','/api/v1/management/proxy-subscriptions','proxy-subscriptions/route.ts'],['subscription','/api/v1/management/proxy-subscriptions/{id}','proxy-subscriptions/[id]/route.ts'],['nodes','/api/v1/management/proxy-subscriptions/{id}/nodes','proxy-subscriptions/[id]/nodes/route.ts']];
const routes={};for(const [name,url,rel] of specs){const file=path.resolve('/work/app/src/app/api/v1/management',rel);assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),MANAGEMENT_PROXY_IDENTITIES['GET '+url][0]);routes[name]=await import(file);}
const afterImport=existsSync(path.join(process.env.DATA_DIR,'storage.sqlite')),core=await import('./core.ts');await core.ensureDbInitialized();const db=core.getDbInstance();assert.equal(db.driver,'node:sqlite');const headers={'x-omniroute-auth-kind':'management_key','x-omniroute-auth-label':'local-cli-token'};
const call=async(name,url,id='fixture-sub-a')=>{try{const r=await routes[name].GET(new Request('http://fixture.invalid'+url,{headers}),{params:Promise.resolve({id})});return {status:r.status,body:await r.json(),threw:false};}catch{return {status:null,body:null,threw:true}}};
const snap=()=>createHash('sha256').update(JSON.stringify(['proxy_registry','proxy_assignments','proxy_subscriptions'].map(t=>db.prepare(`SELECT * FROM ${t} ORDER BY rowid`).all()))).digest('hex');
try{
 if(phase==='cold'){
  for(const id of ['a','b'])db.prepare('INSERT INTO proxy_registry (id,name,type,host,port,username,password,status) VALUES (?,?,?,?,?,?,?,?)').run('fixture-proxy-'+id,'fixture-private-name','http','fixture.invalid',1,'fixture-private-user','fixture-private-pass','active');
  for(const [id,proxy] of [['fixture-scope-a','fixture-proxy-a'],['fixture-scope-b','fixture-proxy-b']])db.prepare('INSERT INTO proxy_assignments (proxy_id,scope,scope_id,position) VALUES (?,?,?,?)').run(proxy,'provider',id,0);
  for(const [scope,id] of [['account','fixture-connection-a'],['global','__global__'],['combo','fixture-combo']])db.prepare('INSERT INTO proxy_assignments (proxy_id,scope,scope_id,position) VALUES (?,?,?,?)').run('fixture-proxy-a',scope,id,0);
  db.prepare('INSERT INTO provider_connections (id,provider,provider_specific_data,created_at,updated_at) VALUES (?,?,?,?,?)').run('fixture-connection-a','fixture-provider',JSON.stringify({accountProxies:[{proxyId:'fixture-proxy-a'}]}),'2025-01-01T00:00:00.000Z','2025-01-01T00:00:00.000Z');
  for(const id of ['a','b'])db.prepare('INSERT INTO proxy_subscriptions (id,name,url,enabled,mode,status,error,last_nodes) VALUES (?,?,?,?,?,?,?,?)').run('fixture-sub-'+id,'fixture-private-name','http://fixture.invalid/fixture-private-token',0,'global','ok','fixture-private-error',JSON.stringify([{name:'fixture-private-node',server:'fixture.invalid',password:'fixture-private-password'}]));
 }
 const before=snap(),cases={};for(const [name,url] of specs){const target=url.replace('{id}','fixture-sub-a'),got=await call(name,target),id='GET '+url;assert.equal(got.status,200);const projection=projectManagementProxy(id,got.body);let missingStatus=null,invalidStatus=null,pageCount=null,filteredCount=null;
  if(name==='subscription'||name==='nodes'){missingStatus=(await call(name,url.replace('{id}','fixture-missing'),'fixture-missing')).status;assert.equal(missingStatus,404);}
  if(name==='proxies'||name==='assignments'){invalidStatus=(await call(name,url+'?limit=invalid')).status;assert.equal(invalidStatus,400);const paged=await call(name,url+'?limit=1&offset=1');pageCount=projectManagementProxy(id,paged.body).count;assert.equal(pageCount,1);}
  if(name==='assignments'){const filtered=await call(name,url+'?scope=provider&scope_id=fixture-scope-a');filteredCount=projectManagementProxy(id,filtered.body).count;assert.equal(filteredCount,1);}
  let modes=null;
  if(name==='proxies'){
   const one=await call(name,url+'?id=fixture-proxy-a'),none=await call(name,url+'?id=fixture-missing'),used=await call(name,url+'?id=fixture-proxy-a&where_used=1'),unused=await call(name,url+'?id=fixture-missing&where_used=1'),list=await call(name,url+'?where_used=1'),ordinary=await call(name,url+'?id=fixture-proxy-a&where_used=0'),empty=await call(name,url+'?id='),idBeforePage=await call(name,url+'?id=fixture-proxy-a&limit=invalid');
   modes={oneStatus:one.status,one:projectManagementProxy(id,one.body),missingStatus:none.status,usedStatus:used.status,used:projectManagementProxy(id,used.body),unusedStatus:unused.status,unused:projectManagementProxy(id,unused.body),whereWithoutId:projectManagementProxy(id,list.body),ordinary:projectManagementProxy(id,ordinary.body),emptyId:projectManagementProxy(id,empty.body),idBeforePageStatus:idBeforePage.status};
  }
  if(name==='assignments'){
   const number=async q=>projectManagementProxy(id,(await call(name,url+q)).body).count;
   const account=await call(name,url+'?resolve_connection_id=fixture-connection-a'),global=await call(name,url+'?resolve_connection_id=fixture-missing'),precedence=await call(name,url+'?resolve_connection_id=fixture-connection-a&limit=invalid'),emptyResolve=await call(name,url+'?resolve_connection_id=');
   db.prepare("INSERT OR REPLACE INTO key_value (namespace,key,value) VALUES ('settings','proxyEnabled','false')").run();const direct=await call(name,url+'?resolve_connection_id=fixture-direct');db.prepare("DELETE FROM key_value WHERE namespace='settings' AND key='proxyEnabled'").run();
   modes={proxy:await number('?proxy_id=fixture-proxy-a'),proxyMissing:await number('?proxy_id=fixture-missing'),provider:await number('?scope=provider'),account:await number('?scope=account'),global:await number('?scope=global'),combo:await number('?scope=combo'),keyAlias:await number('?scope=key'),unknownScope:await number('?scope=unrecognized'),scopeMatch:await number('?scope=account&scope_id=fixture-connection-a'),scopeMissing:await number('?scope=account&scope_id=fixture-missing'),accountResolution:projectManagementProxy(id,account.body),globalResolution:projectManagementProxy(id,global.body),directResolution:projectManagementProxy(id,direct.body),resolutionStatuses:[account.status,global.status,direct.status],resolveBeforePageStatus:precedence.status,emptyResolution:projectManagementProxy(id,emptyResolve.body)};
  }
  if(name==='health'){const hours=async q=>{const r=await call(name,url+'?hours='+q);return {status:r.status,...(r.status===200?{projection:projectManagementProxy(id,r.body)}:{})}};modes={fraction:await hours('3.5'),zero:await hours('0'),negative:await hours('-1'),infinity:await hours('Infinity'),empty:await hours(''),invalid:await hours('invalid')};}
  cases[name]={status:got.status,projection,missingStatus,invalidStatus,pageCount,filteredCount,modes};
 }
 assert.equal(snap(),before);assert.ok(!JSON.stringify(cases).includes('fixture-private'));await writeFile(`/work/sqlite-read-native-${phase}.json`,JSON.stringify({phase,beforeImport,afterImport,driver:db.driver,cases,countsUnchanged:true})+'\n',{mode:0o600,flag:'wx'});
}finally{await core.closeDbInstance();}
