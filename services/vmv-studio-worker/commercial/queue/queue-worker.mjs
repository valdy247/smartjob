import {mkdtemp,writeFile,readFile,rm,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {spawn} from "node:child_process";
import {setTimeout as delay} from "node:timers/promises";
import {validateBetaDraft} from "./beta-core.mjs";
import {createBroker,processOne} from "./queue-core.mjs";
import {cinemaRuntimeEnabled,executeCinema} from "./cinema/cinema-runtime.mjs";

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
async function renderCinema(claim,broker){
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-commercial-cinema-"));
 try{
  const result=await executeCinema({claim,dir,broker});
  const file=path.join(dir,"directed.mp4");
  const s=await stat(file);
  if(result.video!==file||!s.isFile()||s.size!==result.bytes)throw Error("cinema_invalid_file");
  return {file,bytes:s.size,duration:result.duration,review:result.review,cleanup:()=>rm(dir,{recursive:true,force:true})};
 }catch(e){await rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
}
export function queueTick(){
 const broker=createBroker({secret:process.env.VMV_WORKER_TOKEN,bypass:process.env.VMV_WORKER_VERCEL_BYPASS});
 return processOne({broker,validate:validateBetaDraft,render,upload,cinemaEnabled:cinemaRuntimeEnabled(),renderCinema:claim=>renderCinema(claim,broker)});
}
