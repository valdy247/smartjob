import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import sharp from "sharp";
import {render3dSvg,validate3d} from "./vmv-engine-mesh-lab.mjs";
const ID="mesh-lab-002";
async function render(m,file){
 sharp.concurrency(1);sharp.cache(false);
 const proc=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s","720x1280","-r","24","-i","pipe:0","-f","lavfi","-i","anullsrc=r=24000:cl=mono","-t","4","-c:v","libx264","-preset","veryfast","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-movflags","+faststart",file],{stdio:["pipe","ignore","pipe"]});
 let err="";proc.stderr.on("data",b=>{err=(err+b).slice(-500)});proc.stdin.on("error",()=>{});const done=once(proc,"close"),timer=setTimeout(()=>proc.kill("SIGKILL"),240000);
 try{for(let i=0;i<96;i++){if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder unavailable");const raw=await sharp(Buffer.from(render3dSvg(m,i/95))).removeAlpha().raw().toBuffer();if(!proc.stdin.write(raw))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped")})]);}proc.stdin.end();if((await done)[0]!==0)throw Error(err);}finally{clearTimeout(timer);if(proc.exitCode===null)proc.kill();}
}

export async function runMeshLab({tryCommercialSlot,releaseCommercialSlot}){
 if(process.env.VMV_MESH_LAB!==ID)return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");if(!pair)throw Error("Lab storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}}),table=()=>sb.from("influencer_mesh_lab_v1");
 const previous=await sb.from("influencer_engine_lab_v1").select("winner").eq("id","motion-lab-001").eq("state","review").single();if(previous.error||!previous.data?.winner?.metrics?.pass)throw Error("Verified previous motion unavailable");
 const m=previous.data.winner.motion;validate3d(m);
 const claim=await table().update({state:"working"}).eq("id",ID).eq("state","queued").select("id");if(claim.error)throw Error("Claim failed");if(claim.data?.length!==1)return;
 let locked=false,dir;
 async function save(x){const r=await table().update({...x,updated_at:new Date().toISOString()}).eq("id",ID).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("State write failed");}
 try{
  const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000));}
  dir=await mkdtemp(path.join(tmpdir(),"vmv-mesh-lab-"));const file=path.join(dir,"mesh.mp4");await render(m,file);
  const bytes=await readFile(file);if(bytes.length<10000||bytes.length>10000000)throw Error("Invalid output size");
  const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex"),media=sb.storage.from("vmv-viral-media");const up=await media.upload(id+".mp4",bytes,{contentType:"video/mp4",upsert:false});if(up.error)throw Error("Private upload failed");
  const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"VMV Engine Lab 002 — Personaje 3D",p_caption:"Prototipo de mallas articuladas con iluminación y cámara orbital, reutilizando el salto anterior. Exclusivo para revisión privada.",p_metadata:{category:"VMV Engine Lab",duration:4,width:720,height:1280,provider:"local-cpu",preview:true,requiresHumanReview:true,gptPlanDraft:{excluded:true},motionLabId:ID,sourceMotion:"motion-lab-001",features:["3d-mesh","surface-lighting","orbit-camera"],additionalApiCostMicros:0},p_download_key:randomUUID()+randomUUID()});
  if(reg.error)throw Error("Registration failed");if(reg.data.duplicate)await media.remove([id+".mp4"]);await save({state:"review",video_id:reg.data.id});
 }catch(e){try{await save({state:"failed",failure:String(e.message).slice(0,180)});}catch{}console.error("mesh_lab_failed");}finally{if(locked)releaseCommercialSlot();if(dir)await rm(dir,{recursive:true,force:true});}
}
