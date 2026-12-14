import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createPoller,progressView,safeVideoUrl,POLL_MS,PROGRESS_TOOL} from "./progress-state.mjs";
import {progressToolMetadata,createMcpBridge} from "./chatgpt-mcp.mjs";
import {Readable} from "node:stream";
const id="11111111-1111-4111-8111-111111111111";
const key="22222222-2222-4222-8222-22222222222233333333-3333-4333-8333-333333333333";
const videoUrl="https://smartjob-sfv5.onrender.com/viral/jobs/"+id+"/video?key="+key;
test("actual progress: active scene is not counted as completed",()=>{
 const p=progressView({state:"working",step:"Escena 10/14: animación vectorial"});
 assert.equal(p.completed,9);assert.equal(p.total,14);assert.equal(p.stage,2);assert.equal(p.terminal,false);
 assert.equal(progressView({state:"working",step:"Montando MP4 vertical y subtítulos"}).completed,null);
 assert.equal(progressView({state:"ready"}).stage,5);assert.equal(progressView({state:"failed"}).terminal,true);
 assert.equal(safeVideoUrl({id,videoUrl}),videoUrl);
 assert.equal(safeVideoUrl({id,videoUrl:videoUrl.replace("https://smartjob-sfv5.onrender.com","https://evil.example")}),null);
});
test("polls immediately and every 3 seconds, stops on ready",async()=>{
 let timer=null,seen=[],calls=0;
 const poll=createPoller({call:async(name,args)=>{assert.equal(name,PROGRESS_TOOL);assert.equal(args.id,id);return {structuredContent:++calls===1?{id,state:"working",step:"Escena 2/14: animación vectorial"}:{id,state:"ready",videoUrl}};},onData:s=>seen.push(s),onError:()=>assert.fail(),schedule:(fn,ms)=>(timer={fn,ms}),cancel:()=>{timer=null;}});
 const tick=async()=>{const x=timer;timer=null;x.fn();await new Promise(r=>setImmediate(r));};
 poll.start(id);assert.equal(timer.ms,0);await tick();assert.equal(timer.ms,POLL_MS);await tick();assert.equal(timer,null);assert.equal(seen.length,2);assert.equal(seen[1].state,"ready");
});
test("pauses in background, retries failures with backoff and stops after three failures",async()=>{
 let timer=null,visible=false,errors=[];
 const poll=createPoller({call:async()=>{throw Error("unavailable");},onData:()=>assert.fail(),onError:n=>errors.push(n),schedule:(fn,ms)=>(timer={fn,ms}),cancel:()=>{timer=null;},isVisible:()=>visible});
 poll.start(id);assert.equal(timer,null);visible=true;poll.visibility();assert.equal(timer.ms,0);
 for(const delay of [6000,12000,null]){const x=timer;timer=null;x.fn();await new Promise(r=>setImmediate(r));assert.equal(timer?.ms??null,delay);}
 assert.deepEqual(errors,[1,2,3]);poll.retry();assert.equal(timer.ms,0);poll.stop();assert.equal(timer,null);
});
test("widget bundle and MCP metadata use app-only read-only polling",async()=>{
 const list=progressToolMetadata(),p=list.find(x=>x.name===PROGRESS_TOOL);
 assert.deepEqual(p._meta.ui.visibility,["app"]);assert.equal(p.annotations.readOnlyHint,true);
 assert.equal(p._meta.ui.resourceUri,undefined);assert.deepEqual(p.securitySchemes[0].scopes,["vmv:library","vmv:produce"]);
 for(const t of list.filter(x=>x.name!==PROGRESS_TOOL))assert.equal(t._meta.ui.resourceUri,"ui://vmv/live-progress-v1.html");
 const html=await readFile(new URL("./progress-widget.html",import.meta.url),"utf8");assert.match(html,/Descargar MP4/);assert.match(html,/vmv_poll_video_progress/);assert.ok(html.length>1000);
});
test("MCP progress calls are authorized, ready links only returned by existing job reader",async()=>{
 const old=process.env.VMV_VIRAL_SECRET;process.env.VMV_VIRAL_SECRET="x".repeat(40);
 try{
  const calls=[];
  const ctx={db:async()=>[{payload:{aud:"https://smartjob-sfv5.onrender.com/mcp",scope:"vmv:library"}}],getDirectedVideo:async(...args)=>{calls.push(args);return {id,state:"ready",videoUrl}}};
  const run=async()=>{const req=Readable.from([Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:PROGRESS_TOOL,arguments:{id}}}))]);req.url="/mcp";req.method="POST";req.headers={authorization:"Bearer "+"a".repeat(43)};let output;const res={writeHead(){},end(s){output=JSON.parse(s);}};await createMcpBridge(ctx)(req,res);return output.result;};
  assert.equal((await run()).isError,true);assert.equal(calls.length,0);
  ctx.db=async()=>[{payload:{aud:"https://smartjob-sfv5.onrender.com/mcp",scope:"vmv:library vmv:produce"}}];
  assert.equal((await run()).structuredContent.videoUrl,videoUrl);assert.deepEqual(calls,[[id,true]]);
 }finally{if(old===undefined)delete process.env.VMV_VIRAL_SECRET;else process.env.VMV_VIRAL_SECRET=old;}
});

test("narrative widget uses real count and the final video ID",async()=>{
 const {narrativeStatus}=await import("./narrative-progress.mjs");
 const videoId="44444444-4444-4444-8444-444444444444";
 let row={id:"saliva-final-001",widget_id:id,state:"working",plan:{phase:"render",completed:4,total:28}};
 const ctx={db:async()=>[row],savedJob:async(v)=>{assert.equal(v,videoId);return {state:"ready",downloadKey:key}},root:"https://smartjob-sfv5.onrender.com"};
 const active=await narrativeStatus(ctx,id,true);
 assert.equal(progressView(active).completed,4);assert.equal(progressView(active).total,28);assert.equal(progressView(active).stage,2);assert.equal(active.videoUrl,undefined);
 row={...row,state:"review",video_id:videoId,plan:{duration:60,completed:28,total:28}};
 const ready=await narrativeStatus(ctx,id,true);
 assert.equal(ready.id,id);assert.equal(ready.state,"ready");assert.equal(ready.videoId,videoId);assert.ok(safeVideoUrl(ready));assert.equal(ready.published,false);
 assert.equal(safeVideoUrl({...ready,videoId:id}),null);
});

test("overnight monitor shows real terminal and active jobs, never stops automatic polling",async()=>{
 const {overnightMonitor,OVERNIGHT_MONITOR}=await import("./narrative-progress.mjs");
 const rows=[{id:"c1-25",title:"Biogas",state:"failed",failure:"Control de calidad",progress:{total:1,completed:0},updated_at:"2026-12-14T20:41:02Z"},{id:"c1-24",title:"Water",state:"review",video_id:id,progress:{total:22,completed:22},updated_at:"2026-12-14T20:23:24Z"},{id:"c1-26",title:"New",state:"working",progress:{phase:"render",total:12,completed:5},updated_at:"2026-12-14T20:42:02Z"}];
 const snapshot=await overnightMonitor({db:async()=>rows},OVERNIGHT_MONITOR);
 assert.equal(snapshot.items[0].id,"c1-26");assert.equal(snapshot.completed,5);assert.equal(snapshot.counts.failed,1);assert.equal(snapshot.counts.ready,1);assert.equal(snapshot.items.find(x=>x.id==="c1-25").failure,"Control de calidad");
 let timer=null,seen=0;
 const poll=createPoller({call:async()=>({structuredContent:{...snapshot,state:"failed"}}),onData:()=>seen++,onError:()=>assert.fail(),schedule:(fn,ms)=>(timer={fn,ms}),cancel:()=>{timer=null;}});
 poll.start(OVERNIGHT_MONITOR);timer.fn();await new Promise(r=>setImmediate(r));assert.equal(seen,1);assert.equal(timer.ms,POLL_MS);poll.stop();assert.equal(timer,null);
});
