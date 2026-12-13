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
if(enabled)void loop();
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{stopping=true;server.close();});
console.log("viral_dedicated_started",{business:false,polling:enabled});
