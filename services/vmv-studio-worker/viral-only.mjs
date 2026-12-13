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
// Fixed owner-only one-shot pilot; no public route and no arbitrary command input.
async function runCouplePilot(){
 const request="couple-lottery-layered-v4-01";
 if(process.env.VMV_LIPSYNC_COUPLE_PILOT!==request)return;
 const until=Date.now()+120000;
 while(!stopping&&!tryCommercialSlot()){if(Date.now()>until){console.log("couple_pilot_slot_unavailable");return;}await delay(2000);}
 if(stopping)return;
 try{
  const {spawn}=await import("node:child_process");
  const {fileURLToPath}=await import("node:url");
  const script=fileURLToPath(new URL("./vmv-lipsync-layered.mjs",import.meta.url));
  console.log("couple_pilot_started",request);
  await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,[script,"--source=dbdef4e3-095a-456d-af59-efc5da34df81"],{stdio:["ignore","inherit","inherit"]});
   const timer=setTimeout(()=>{child.kill("SIGTERM");},360000);
   child.once("error",e=>{clearTimeout(timer);reject(e)});
   child.once("close",(code,signal)=>{clearTimeout(timer);if(code===0)resolve();else reject(Error("pilot_exit_"+(code??signal)));});
  });
  console.log("couple_pilot_finished",request);
 }catch(e){console.error("couple_pilot_failed",String(e?.message||e).slice(0,200));}
 finally{releaseCommercialSlot();}
}
if(process.env.VMV_LIPSYNC_COUPLE_PILOT==="couple-lottery-layered-v4-01")void runCouplePilot();
if(enabled)void loop();
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{stopping=true;server.close();});
console.log("viral_dedicated_started",{business:false,polling:enabled});
