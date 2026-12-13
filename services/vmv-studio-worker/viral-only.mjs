// Dedicated paid VMV Viral service. The Business worker is deliberately not imported.
import http from "node:http";
import {setTimeout as delay} from "node:timers/promises";
delete process.env.VMV_VIRAL_SMOKE_TEST;
const {handleViralRequest,tryCommercialSlot,releaseCommercialSlot}=await import("./viral.mjs");
const {queueTick}=await import("./queue-worker.mjs");
const enabled=process.env.VMV_QUEUE_POLL_ENABLED==="true"&&/^[A-Za-z0-9_-]{43,128}$/.test(process.env.VMV_WORKER_TOKEN||"")&&Boolean(process.env.VMV_WORKER_VERCEL_BYPASS);
let stopping=false;
const server=http.createServer(async(req,res)=>{
 try{
  if(req.method==="GET"&&req.url==="/healthz"){res.writeHead(200,{"Content-Type":"text/plain","Cache-Control":"no-store"});return res.end("ok");}
  if(req.method==="GET"&&req.url==="/commercial-healthz"){res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});return res.end(JSON.stringify({ok:true,mode:"viral-dedicated",business:false,polling:enabled}));}
  if(await handleViralRequest(req,res))return;
  res.writeHead(404,{"Content-Type":"text/plain","Cache-Control":"no-store"});res.end("not found");
 }catch{if(!res.headersSent)res.writeHead(500,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end('{"error":"request_failed"}');}
});
server.listen(Number(process.env.PORT||10000),"0.0.0.0");
async function loop(){while(!stopping){if(!tryCommercialSlot()){await delay(5000);continue;}let result="unavailable";try{result=await queueTick();}catch{}finally{releaseCommercialSlot();}console.log("queue_tick",result);if(!stopping)await delay(result==="idle"?5000:result==="unavailable"?10000:1000);}}
// Fixed private production batch: original audio only, sequential CPU slot, idempotent per story. No public route.
async function runStudioBatch(){
 const request="couple-studio-v6-batch-01";
 if(process.env.VMV_LIPSYNC_COUPLE_PILOT!==request)return;
 const list=[["El exnovio","8f20b782-e90c-400e-abbf-9d195f03cdd7"],["La mejor amiga","e34cc7d9-26c3-4aa0-8566-82c564ec25c4"],["El vecino","7f3bd6cf-0203-4737-9634-e2fd65de5f59"]];
 const {spawn}=await import("node:child_process");const {fileURLToPath}=await import("node:url");
 const script=fileURLToPath(new URL("./vmv-animation-v6.mjs",import.meta.url));
 console.log("studio_queue_active",JSON.stringify(list.map(([title,source],index)=>({title,source,position:index+1,state:"queued"}))));
 const outcomes=[];
 for(const [title,source] of list){
  const until=Date.now()+180000;
  while(!stopping&&!tryCommercialSlot()){if(Date.now()>until){console.error("studio_queue_slot_unavailable",title);return;}await delay(2000);}
  if(stopping)return;
  try{
   console.log("studio_queue_processing",title);
   await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[script,"--source="+source],{stdio:["ignore","inherit","inherit"]});
    const timer=setTimeout(()=>child.kill("SIGTERM"),360000);
    child.once("error",e=>{clearTimeout(timer);reject(e)});
    child.once("close",(code,signal)=>{clearTimeout(timer);if(code===0)resolve();else reject(Error("studio_exit_"+(code??signal)));});
   });
   outcomes.push({title,state:"ready"});console.log("studio_queue_ready",title);
  }catch(e){outcomes.push({title,state:"failed"});console.error("studio_queue_failed",title,String(e?.message||e).slice(0,200));}
  finally{releaseCommercialSlot();}
 }
 console.log("studio_queue_finished",JSON.stringify(outcomes));
}
if(process.env.VMV_LIPSYNC_COUPLE_PILOT==="couple-studio-v6-batch-01")void runStudioBatch();
if(enabled)void loop();
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{stopping=true;server.close();});
console.log("viral_dedicated_started",{business:false,polling:enabled});
