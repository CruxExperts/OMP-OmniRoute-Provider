import {expect,test} from 'bun:test';
import {loadExtractedPinnedDeclarations} from './fixtures/pinned-handler.fixture.ts';

test('pinned subscription scheduler starts once and refreshes only due synthetic entries',async()=>{
 const requests:string[]=[];const server=Bun.serve({hostname:'127.0.0.1',port:0,fetch(request){requests.push(new URL(request.url).pathname);return Response.json({ok:true});}});
 const oldNodeEnv=process.env.NODE_ENV,oldInterval=globalThis.setInterval,oldClear=globalThis.clearInterval;let tick:(()=>Promise<void>)|undefined,period=0,cleared=false;
 const due=[{id:'due',url:server.url.origin+'/due',enabled:true,lastFetchedAt:null,updateIntervalMinutes:60},{id:'disabled',url:server.url.origin+'/disabled',enabled:false,lastFetchedAt:null,updateIntervalMinutes:60},{id:'feedless',url:'',enabled:true,lastFetchedAt:null,updateIntervalMinutes:60},{id:'fresh',url:server.url.origin+'/fresh',enabled:true,lastFetchedAt:new Date().toISOString(),updateIntervalMinutes:60}];
 const boundary={listSubscriptions:async()=>due,syncSubscription:async(id:string)=>{const row=due.find(x=>x.id===id);if(!row||!row.url.startsWith(server.url.origin+'/'))throw Error('unapproved scheduler target');await fetch(row.url,{redirect:'error'});}};
 try{
  globalThis.setInterval=((fn:()=>Promise<void>,ms:number)=>{tick=fn;period=ms;return {unref(){}} as unknown as ReturnType<typeof setInterval>}) as typeof setInterval;globalThis.clearInterval=(()=>{cleared=true}) as typeof clearInterval;
  const source=loadExtractedPinnedDeclarations(['src/lib/proxySubscription/due.ts','src/lib/proxySubscription/subscriptionService.ts'],['isFeedlessSubscription','isSubscriptionDue','startSubscriptionScheduler','stopSubscriptionScheduler'],specifier=>{if(specifier==='fixture-boundary')return boundary;throw Error('unexpected scheduler import');},'import {listSubscriptions,syncSubscription} from "fixture-boundary"; let schedulerStarted=false; let schedulerTimer=null;');
  const start=source.startSubscriptionScheduler as ()=>void,stop=source.stopSubscriptionScheduler as ()=>void;process.env.NODE_ENV='test';start();expect(tick).toBeUndefined();process.env.NODE_ENV='production';start();expect(period).toBe(60000);const first=tick;start();expect(tick).toBe(first);expect(first).toBeDefined();await first!();expect(requests).toEqual(['/due']);stop();expect(cleared).toBe(true);
 }finally{if(oldNodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldNodeEnv;globalThis.setInterval=oldInterval;globalThis.clearInterval=oldClear;server.stop(true);}
},30000);
