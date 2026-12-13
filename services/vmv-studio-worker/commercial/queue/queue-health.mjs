import http from "node:http";
import {spawn} from "node:child_process";
const enabled=process.env.VMV_QUEUE_POLL_ENABLED==="true";
const port=Number(process.env.PORT||10000);
let child=null,stopping=false;
if(enabled){
 child=spawn(process.execPath,["/app/queue-worker.mjs"],{stdio:"inherit"});
 child.once("exit",code=>{if(!stopping){console.error("worker exited",code);process.exit(1);}});
 child.once("error",()=>process.exit(1));
}
const server=http.createServer((req,res)=>{
 const ok=req.method==="GET"&&req.url==="/healthz";
 res.writeHead(ok?200:404,{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
 res.end(JSON.stringify(ok?{ok:true,mode:"commercial-queue",polling:enabled}:{error:"not_found"}));
});
server.listen(port,"0.0.0.0");
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{if(stopping)return;stopping=true;if(child)child.kill("SIGTERM");server.close();if(!child)process.exit(0);else child.once("exit",()=>process.exit(0));});
