import {mkdtemp,writeFile,readFile,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
import {validateBetaDraft} from "./beta-core.mjs";
import {createBroker,processOne} from "./queue-core.mjs";
const broker=createBroker({secret:process.env.VMV_WORKER_TOKEN,bypass:process.env.VMV_WORKER_VERCEL_BYPASS});
let stopping=false;process.on("SIGTERM",()=>{stopping=true;});process.on("SIGINT",()=>{stopping=true;});
async function render(draft){
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-commercial-"));
 try{
  const input=path.join(dir,"draft.json");await writeFile(input,JSON.stringify(draft),{mode:0o600});
  const data=await new Promise((resolve,reject)=>{
   const p=spawn(process.execPath,["/app/queue-render.mjs",input,dir],{detached:true,env:{PATH:process.env.PATH||"/usr/bin:/bin",HOME:dir,TMPDIR:dir,LANG:"C.UTF-8"},stdio:["ignore","pipe","ignore"]});let out="",timedOut=false;
   const kill=()=>{try{process.kill(-p.pid,"SIGKILL");}catch{}};
   const timer=setTimeout(()=>{timedOut=true;kill();},10*60*1000);
   p.stdout.on("data",c=>{out+=c.toString();if(out.length>2048){timedOut=true;kill();}});
   p.once("error",e=>{clearTimeout(timer);reject(e);});p.once("close",code=>{clearTimeout(timer);if(timedOut||code!==0)return reject(Error("render failed"));try{resolve(JSON.parse(out));}catch{reject(Error("invalid render result"));}});
  });
  const file=path.join(dir,"directed.mp4"),s=await stat(file);if(s.size!==data.bytes)throw Error("invalid size");
  return {file,bytes:s.size,duration:data.duration,cleanup:()=>rm(dir,{recursive:true,force:true})};
 }catch(e){await rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
}
async function upload(url,artifact){
 const data=await readFile(artifact.file);if(data.length!==artifact.bytes||data.length>50*1024*1024)throw Error("invalid file");
 const res=await fetch(url,{method:"PUT",headers:{"Content-Type":"video/mp4","x-upsert":"false"},body:data,redirect:"error",signal:AbortSignal.timeout(120000)});
 if(!res.ok)throw Error("upload failed");
}
while(!stopping){try{const result=await processOne({broker,validate:validateBetaDraft,render,upload});console.log("queue_tick",result);await delay(result==="idle"?5000:1000);}catch{console.error("queue_tick unavailable");await delay(10000);}}
