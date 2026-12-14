import {startStudioBatch,updateStudio,studioLine,studioSnapshot} from "./studio-progress.mjs";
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
 const request="approved-comedy-v4-20261213";
 if(process.env.VMV_LIPSYNC_COUPLE_PILOT!==request)return;
 const list=[["La multa - Cinema 4.0","multa"],["Modo avión - Cinema 4.0","avion"],["Mi vida 2 - Cinema 4.0","mivida"],["Adivina el día - Cinema 4.0","adivina"],["El cake de las 2 a. m. - Cinema 4.0","cake"],["Los audífonos - Cinema 4.0","audifonos"],["La otra en el celular - Cinema 4.0","chatgpt"],["El favor chiquitico - Cinema 4.0","favor"],["Tenemos que ahorrar - Cinema 4.0","ahorrar"],["La sinceridad - Cinema 4.0","sinceridad"]];
 const {spawn}=await import("node:child_process");const {fileURLToPath}=await import("node:url");
 const script=fileURLToPath(new URL("./vmv-approved-render.mjs",import.meta.url));
 console.log("studio_queue_active",JSON.stringify(list.map(([title,source],index)=>({title,source,position:index+1,state:"queued"}))));
 startStudioBatch(request,list);
 const outcomes=[];
 for(const [index,[title,source]] of list.entries()){
  const id=request+":"+index;
  const until=Date.now()+180000;
  while(!stopping&&!tryCommercialSlot()){if(Date.now()>until){console.error("studio_queue_slot_unavailable",title);updateStudio(id,"failed","No se pudo reservar el motor");return;}await delay(2000);}
  if(stopping)return;
  try{
   console.log("studio_queue_processing",title);updateStudio(id,"processing","Iniciando motor");
   await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[script,"--source="+source],{stdio:["ignore","pipe","inherit"]});
    let voiceBlocked=false,remainder="";child.stdout.setEncoding("utf8");child.stdout.on("data",chunk=>{process.stdout.write(chunk);remainder+=chunk;const lines=remainder.split("\n");remainder=lines.pop().slice(-8192);for(const line of lines){if(line.startsWith("VOZ BLOQUEADA:"))voiceBlocked=true;studioLine(id,line);}});
    const timer=setTimeout(()=>child.kill("SIGTERM"),720000);
    child.once("error",e=>{clearTimeout(timer);reject(e)});
    child.once("close",(code,signal)=>{clearTimeout(timer);if(remainder)studioLine(id,remainder);if(code===0)resolve();else reject(Error(voiceBlocked?"voice_blocked":"studio_exit_"+(code??signal)));});
   });
   const item=studioSnapshot().find(x=>x.id===id);if(!item?.videoId)throw Error("missing_saved_video_id");updateStudio(id,"ready","Video guardado",item.videoId);outcomes.push({title,state:"ready"});console.log("studio_queue_ready",title);
  }catch(e){updateStudio(id,"failed","La producción no terminó correctamente");outcomes.push({title,state:"failed"});console.error("studio_queue_failed",title,String(e?.message||e).slice(0,200));if(e?.message==="voice_blocked"){for(let n=index+1;n<list.length;n++)updateStudio(request+":"+n,"failed","En pausa: verificar ElevenLabs v4");return;}}
  finally{releaseCommercialSlot();}
 }
 console.log("studio_queue_finished",JSON.stringify(outcomes));
}
if(process.env.VMV_INFLUENCER_PILOT==="incentives-pair-001"){
 const {runInfluencerPilot}=await import("./vmv-influencer-pilot.mjs");
 void runInfluencerPilot({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("influencer_pilot_unavailable"));
}else if(process.env.VMV_LIPSYNC_COUPLE_PILOT==="approved-comedy-v4-20261213")void runStudioBatch();
if(process.env.VMV_ENGINE_LAB==="motion-lab-001"){
 const {runEngineLab}=await import("./vmv-engine-lab-runner.mjs");
 void runEngineLab({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("engine_lab_unavailable"));
}
if(process.env.VMV_MESH_LAB==="mesh-lab-002"){
 const {runMeshLab}=await import("./vmv-engine-mesh-runner.mjs");
 void runMeshLab({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("mesh_lab_unavailable"));
}
if(process.env.VMV_HEART_CINEMA_V2==="heart-world-cinema-002"){
 const {runHeartCinemaV2}=await import("./vmv-heart-cinema-v2-final.mjs");
 void runHeartCinemaV2({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("heart_cinema_v2_unavailable"));
}
if(process.env.VMV_HEART_CINEMA==="heart-world-cinema-001"){
 const {runHeartCinema}=await import("./vmv-heart-cinema-final.mjs");
 void runHeartCinema({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("heart_cinema_unavailable"));
}
if(process.env.VMV_BLOOD_CINEMA==="blood-world-cinema-001"){
 const {runBloodCinema}=await import("./vmv-blood-cinema-final.mjs");
 void runBloodCinema({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("blood_cinema_unavailable"));
}
if(process.env.VMV_HAIR_WORLD_V2==="hair-world-cinema-002"){
 const {runHairWorldV2}=await import("./vmv-hair-world-v2-final.mjs");
 void runHairWorldV2({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("hair_world_v2_unavailable"));
}
if(process.env.VMV_HAIR_WORLD_CINEMA==="hair-world-cinema-001"){
 const {runHairWorldCinema}=await import("./vmv-hair-world-cinema-final.mjs");
 void runHairWorldCinema({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("hair_world_cinema_unavailable"));
}
if(process.env.VMV_SALIVA_CINEMA==="saliva-cinema-002"){
 const {runSalivaCinema}=await import("./vmv-saliva-cinema-final.mjs");
 void runSalivaCinema({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("saliva_cinema_unavailable"));
}
if(process.env.VMV_SALIVA_FINAL==="saliva-final-001"){
 const {runSalivaDocumentary}=await import("./vmv-saliva-final.mjs");
 void runSalivaDocumentary({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("saliva_final_unavailable"));
}
if(process.env.VMV_NAILS_FINAL==="unas-final-001"){
 const {runNailsDocumentary}=await import("./vmv-nails-final.mjs");
 void runNailsDocumentary({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("nails_final_unavailable"));
}
if(process.env.VMV_DOCUMENTARY_FINAL==="cabello-final-001"){
 const {runFinalDocumentary}=await import("./vmv-documentary-final.mjs");
 void runFinalDocumentary({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("documentary_final_unavailable"));
}
if(process.env.VMV_DOCUMENTARY_VOICE_REVISION==="cabello-oceanos-neural-001"){
 const {runDocumentaryVoiceRevision}=await import("./vmv-documentary-voice-revision.mjs");
 void runDocumentaryVoiceRevision({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("documentary_voice_unavailable"));
}
if(["hair-journey-001","hair-journey-002"].includes(process.env.VMV_NARRATIVE_PILOT)){
 const {runNarrativePilot}=await import("./vmv-narrative-runner.mjs");
 void runNarrativePilot({tryCommercialSlot,releaseCommercialSlot}).catch(()=>console.error("narrative_pilot_unavailable"));
}
if(process.env.VMV_OVERNIGHT_QUEUE==="collection-20261214"){
 const {runOvernightQueue}=await import("./vmv-overnight-runner.mjs");
 void runOvernightQueue({tryCommercialSlot,releaseCommercialSlot,shouldStop:()=>stopping}).catch(e=>console.error("overnight_queue_unavailable",String(e.message).slice(0,160)));
}
const {runCreativeRoom}=await import("./creative-room-worker.mjs");
void runCreativeRoom({tryCommercialSlot,releaseCommercialSlot,shouldStop:()=>stopping}).catch(e=>console.error("creative_room_unavailable",String(e.message).slice(0,150)));
if(enabled)void loop();
for(const sig of ["SIGTERM","SIGINT"])process.on(sig,()=>{stopping=true;server.close();});
console.log("viral_dedicated_started",{business:false,polling:enabled});
