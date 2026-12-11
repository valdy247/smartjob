// Paid animation pilot: one short clip per story beat, no silent still-image fallback.
// Every request uses the existing VMV budget reservation before contacting Seedance.
import {experimental_startVideo as startVideo} from "ai";
import {waitMotionClip} from "./motion-engine.mjs";
import {writeFile} from "node:fs/promises";
export const SEEDANCE_MODEL="bytedance/seedance-v1.0-pro-fast";
export const SEEDANCE_RESERVE_PER_SECOND=.03;
export function seedancePlan(segments,total){
 if(!Array.isArray(segments)||segments.length<6||segments.length>8||!Number.isFinite(total)||total<24||total>45)throw Error("La historia Seedance debe durar entre 24 y 45 segundos.");
 const plan=segments.map(seg=>{
  const frames=Math.round(seg.end*24)-Math.round(seg.start*24);
  if(!Number.isInteger(frames)||frames<36||frames>192)throw Error("Cada escena Seedance debe durar de 1.5 a 8 segundos.");
  return {frames,seconds:Math.max(2,Math.ceil(frames/24))};
 });
 if(plan.reduce((s,x)=>s+x.seconds,0)>53)throw Error("La historia excede el límite de generación Seedance.");
 return plan;
}
export function seedancePrompt(bible,scene){
 return ["Vertical 9:16 cinematic animated short. Preserve this exact recurring art direction and character design: "+bible,
 "Show ONLY this specific action, with expressive physical acting, deliberate cinematic composition, purposeful camera motion and a clear visual payoff: "+scene.imagePrompt,
 "Keep wardrobe, colors, scale and character anatomy stable. No captions, lettering, logos, speech or watermarks. Do not repeat other story beats."].join(" ");
}
export function trustedClipUrl(raw){
 try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&(u.hostname==="volces.com"||u.hostname.endsWith(".volces.com"))&&/\.mp4$/i.test(u.pathname);}catch{return false;}
}
export async function downloadSeedanceClip(url,file,fetcher=fetch){
 if(!trustedClipUrl(url))throw Error("Seedance devolvió un origen de video no admitido.");
 const r=await fetcher(url,{redirect:"error",signal:AbortSignal.timeout(60000)});
 const max=26_000_000;
 if(!r.ok||!r.body||!/^video\/mp4|^application\/octet-stream/i.test(r.headers.get("content-type")||"")||Number(r.headers.get("content-length")||0)>max){await r.body?.cancel().catch(()=>{});throw Error("No se pudo descargar el clip Seedance.");}
 const chunks=[];let bytes=0;const reader=r.body.getReader();
 try{while(true){const x=await reader.read();if(x.done)break;bytes+=x.value.length;if(bytes>max)throw Error("Clip Seedance demasiado grande.");chunks.push(Buffer.from(x.value));}}finally{await reader.cancel().catch(()=>{});}
 if(bytes<1000)throw Error("Clip Seedance incompleto.");
 await writeFile(file,Buffer.concat(chunks,bytes),{mode:0o600});
}
export async function animateSeedance({scene,bible,seconds,file,reserveCall,start=startVideo,wait=waitMotionClip,download=downloadSeedanceClip}){
 if(!Number.isInteger(seconds)||seconds<2||seconds>8||typeof reserveCall!=="function")throw Error("Duración Seedance inválida.");
 // Reserve once before any paid generation. No paid retries or provider fallback.
 await reserveCall("AI Gateway",Number((seconds*SEEDANCE_RESERVE_PER_SECOND).toFixed(3)),{model:SEEDANCE_MODEL,seconds,basis:"conservative reservation"});
 const started=await start({model:SEEDANCE_MODEL,prompt:seedancePrompt(bible,scene),duration:seconds,aspectRatio:"9:16",resolution:"1280x720",maxRetries:0});
 if(!started?.operation)throw Error("Seedance no devolvió una operación.");
 const url=await wait(started.operation,"turbo");
 await download(url,file);
}
export function seedanceClipFilter(frames,actual){
 if(!Number.isInteger(frames)||frames<36||frames>192||!Number.isFinite(actual)||actual<1||actual>12.5)throw Error("Clip Seedance inválido.");
 const target=frames/24;if(actual<target*.8)throw Error("Clip Seedance demasiado corto.");
 return "scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,tpad=stop_mode=clone:stop_duration=0.3,trim=duration="+target.toFixed(6)+",setpts=PTS-STARTPTS,format=yuv420p";
}
