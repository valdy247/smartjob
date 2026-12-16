// Autonomous Cartoon Lab night shift. No GPT, no ElevenLabs, no publishing.
// All generation checkpoints precede external calls. Unknown submissions are never replayed.
import {randomUUID,createHash} from "node:crypto";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,rm,readFile,writeFile,stat,mkdir,access} from "node:fs/promises";
import {createWriteStream} from "node:fs";
import {Readable,Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import path from "node:path";
import {tmpdir} from "node:os";
import {MODEL,VOICE_MODEL,CLIP_BUCKET,admission,canSubmit,providerDisposition,generationPayload,retrySeconds,nextSceneState,readyAt,isShortBatch,assertPortrait,assertShortSource,shortTiming,validBatchLayout} from "./cartoon-night-policy.mjs";
const exec=promisify(execFile), TOKEN=randomUUID(), MAX=50*1024*1024, CLIP_MAX=8*1024*1024, FINAL_MAX=15*1024*1024, STORAGE_LIMIT=900000000;
const FFMPEG=["-nostdin","-hide_banner","-loglevel","error","-y","-threads","1","-filter_threads","1"];
const iso=(ms=Date.now())=>new Date(ms).toISOString();
const hash=b=>createHash("sha256").update(b).digest("hex");
const fail=(e)=>{if(e)throw Error("cartoon_database_operation_failed");};
async function rows(query){const r=await query;fail(r.error);return r.data||[];}
async function patchBatch(sb,b,p){const a=await rows(sb.from("cartoon_night_batches").update({...p,updated_at:iso()}).eq("id",b.id).eq("lease_token",TOKEN).select("*"));if(a.length!==1)throw Error("cartoon_lease_lost");Object.assign(b,a[0]);}
async function patchScene(sb,s,p,expect=s.state){const a=await rows(sb.from("cartoon_night_scenes").update(p).eq("batch_id",s.batch_id).eq("job_id",s.job_id).eq("idx",s.idx).eq("state",expect).select("*"));if(a.length!==1)throw Error("cartoon_scene_conflict");Object.assign(s,a[0]);}
async function patchJob(sb,j,p){const a=await rows(sb.from("cartoon_night_jobs").update(p).eq("batch_id",j.batch_id).eq("job_id",j.job_id).select("*"));if(a.length!==1)throw Error("cartoon_job_conflict");Object.assign(j,a[0]);}
async function renew(sb,b){const r=await sb.rpc("claim_cartoon_night",{p_batch:b.id,p_token:TOKEN});fail(r.error);return r.data===true;}
async function hold(sb,b,reason){await patchBatch(sb,b,{state:"paused",pause_reason:reason});}
function isProviderUrl(raw){try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&["pub-3626123a908346a7a8be8d9295f44e26.r2.dev","cdn2.sdapi.co"].includes(u.hostname)&&u.pathname.startsWith("/generations/")&&u.pathname.endsWith(".mp4");}catch{return false;}}
function resultUrl(j){return (Array.isArray(j.output)?j.output:[j.output]).find(x=>typeof x==="string"&&isProviderUrl(x));}
function payment(j){return [j.wallet_charge,j.wallet_debit,j.meta?.wallet_charge,j.meta?.wallet_debit].some(x=>Number(x)>0);}
async function provider(endpoint,payload){
 const key=process.env.MODELSLAB_API_KEY;
 if(!key)throw Error("modelslab_key_missing");
 const response=await fetch("https://modelslab.com/api/v7/video-fusion/"+endpoint,{method:"POST",headers:{"Content-Type":"application/json",key},body:JSON.stringify({key,...payload}),redirect:"error",signal:AbortSignal.timeout(45000)});
 let j={};try{j=await response.json();}catch{}
 return {http:response.status,j,retry:retrySeconds(response.headers,j),remaining:response.headers.get("ratelimit-remaining")??response.headers.get("x-ratelimit-remaining")};
}
async function receipt(sb,id,disposition,provider_id=null){
 const r=await sb.from("cartoon_night_requests").update({disposition,provider_id}).eq("id",id).select("id");
 fail(r.error);if(r.data?.length!==1)throw Error("cartoon_request_receipt_lost");
}
async function cooldown(sb,b,r){if(r.remaining!==null&&Number(r.remaining)===0||providerDisposition(r.http,r.j)==="rate")await patchBatch(sb,b,{next_submit_at:iso(Math.max(Date.parse(b.next_submit_at)||0,Date.now()+r.retry*1000))});}
async function requeue(sb,s,reason){await patchScene(sb,s,{...nextSceneState(s,Date.now(),reason),source_url:null,next_poll_at:null});}
async function submit(sb,b,s){
 if(!process.env.MODELSLAB_API_KEY){await hold(sb,b,"modelslab_key_missing");return;}
 const reserved=await sb.rpc("reserve_cartoon_night_request",{p_batch:b.id,p_job:s.job_id,p_idx:s.idx,p_token:TOKEN});
 fail(reserved.error);if(!reserved.data)return false;const requestId=reserved.data;
 const fresh=(await rows(sb.from("cartoon_night_scenes").select("*").eq("batch_id",s.batch_id).eq("job_id",s.job_id).eq("idx",s.idx).limit(1)))[0];
 if(!fresh||fresh.state!=="submitting")throw Error("cartoon_reservation_lost");Object.assign(s,fresh);
 let r;
 try{r=await provider("text-to-video",generationPayload({prompt:s.prompt,seconds:isShortBatch(b.id)?6:10,model:MODEL}));}
 catch{await receipt(sb,requestId,"uncertain");await patchScene(sb,s,{state:"uncertain",error:"submission_result_unknown",retry_at:iso(Date.now()+20*60000)});return true;}
 const {http,j}=r,id=/^\d+$/.test(String(j.id))?String(j.id):null,d=providerDisposition(http,j),url=resultUrl(j);
 await receipt(sb,requestId,payment(j)?"billing":d,id);
 if(payment(j)||d==="billing"){await patchScene(sb,s,{state:id?"processing":"failed",provider_id:id,error:"billing_or_entitlement",next_poll_at:iso(Date.now()+60000)});await hold(sb,b,"billing_or_entitlement");return true;}
 await cooldown(sb,b,r);
 if(d==="rate"&&!id){await patchScene(sb,s,{state:"queued",submission_count:Math.max(0,s.submission_count-1),retry_at:iso(Date.now()+r.retry*1000),error:"rate_limited"});return true;}
 if(d==="complete"&&url){await patchScene(sb,s,{state:"download",provider_id:id,source_url:url,retry_at:null});return true;}
 if(id&&d!=="failed"){await patchScene(sb,s,{state:"processing",provider_id:id,next_poll_at:iso(Date.now()+30000)});return true;}
 if(d==="failed"){await patchScene(sb,s,{provider_id:id,...nextSceneState(s,Date.now(),"provider_rejected")});return true;}
 await patchScene(sb,s,{state:"uncertain",provider_id:id,error:"submission_result_unknown",retry_at:iso(Date.now()+20*60000)});return true;
}
async function poll(sb,b,s){
 if(!/^\d+$/.test(s.provider_id||"")){await patchScene(sb,s,{state:"uncertain",error:"missing_provider_id",retry_at:iso(Date.now()+20*60000)});return;}
 let r;try{r=await provider("fetch/"+s.provider_id,{});}catch{if(Date.now()-Date.parse(s.submitted_at)>45*60000)await requeue(sb,s,"provider_unreachable_timeout");else await patchScene(sb,s,{next_poll_at:iso(Date.now()+60000)});return;}
 const {http,j}=r,d=providerDisposition(http,j),url=resultUrl(j);
 if(payment(j)||d==="billing"){await hold(sb,b,"billing_or_entitlement");return;}
 if(d==="complete"&&url){await patchScene(sb,s,{state:"download",source_url:url,next_poll_at:null,retry_at:null});return;}
 if(d==="failed"){await requeue(sb,s,"provider_failed");return;}
 if(d==="rate")await cooldown(sb,b,r);
 if(Date.now()-Date.parse(s.submitted_at)>45*60000){await requeue(sb,s,"provider_generation_timeout");return;}
 await patchScene(sb,s,{next_poll_at:iso(Date.now()+(d==="rate"?r.retry:45)*1000)});
}
async function fetchFile(url,file,valid){
 if(!valid(url))throw Error("unapproved_media_host");
 const r=await fetch(url,{redirect:"error",signal:AbortSignal.timeout(120000)});
 if(!r.ok||!r.body||Number(r.headers.get("content-length")||0)>MAX)throw Error("media_download_failed");
 let n=0;await pipeline(Readable.fromWeb(r.body),new Transform({transform(b,e,cb){n+=b.length;cb(n>MAX?Error("media_size_limit"):null,b);}}),createWriteStream(file,{flags:"wx",mode:0o600}));
 if(n<1024)throw Error("media_incomplete");
}
async function probe(file){const r=await exec("ffprobe",["-v","error","-show_entries","format=format_name,duration:stream=codec_type,codec_name,width,height,sample_aspect_ratio:stream_tags=rotate:stream_side_data=rotation","-of","json",file],{timeout:20000,maxBuffer:128*1024});return JSON.parse(r.stdout);}
function videoInfo(p){const v=p.streams?.find(s=>s.codec_type==="video"),d=Number(p.format?.duration);if(!v||!Number.isFinite(d)||d<1||d>180||!String(p.format?.format_name).split(",").includes("mp4"))throw Error("invalid_mp4");return {v,d};}
function sourceInfo(p,id){const info=videoInfo(p);assertPortrait(info.v);if(isShortBatch(id))assertShortSource(info.d);return info;}
async function storageFile(sb,bucket,obj,file){
 const r=await sb.storage.from(bucket).createSignedUrl(obj,300);if(r.error||!r.data?.signedUrl)throw Error("storage_read_failed");
 const root=new URL(process.env.VMV_SUPABASE_URL||process.env.SUPABASE_URL);
 await fetchFile(r.data.signedUrl,file,u=>{try{const x=new URL(u);return x.origin===root.origin&&x.pathname.startsWith("/storage/v1/object/sign/");}catch{return false;}});
}
async function storageUsed(sb){const r=await sb.rpc("cartoon_night_storage_bytes");fail(r.error);const n=Number(r.data);if(!Number.isSafeInteger(n)||n<0)throw Error("storage_usage_unconfirmed");return n;}
async function uploadVerified(sb,bucket,obj,file,sha){
 const bytes=await readFile(file);if(bytes.length>MAX||hash(bytes)!==sha)throw Error("upload_manifest_mismatch");
 if(await storageUsed(sb)+bytes.length>STORAGE_LIMIT)throw Error("storage_headroom_exhausted");
 const r=await sb.storage.from(bucket).upload(obj,bytes,{contentType:"video/mp4",upsert:false});
 if(!r.error)return;
 const dir=await mkdtemp(path.join(tmpdir(),"cartoon-check-"));try{const check=path.join(dir,"check.mp4");await storageFile(sb,bucket,obj,check);if(hash(await readFile(check))!==sha)throw Error("storage_existing_mismatch");}finally{await rm(dir,{recursive:true,force:true});}
}
async function storeClip(sb,s){
 const dir=await mkdtemp(path.join(tmpdir(),"cartoon-clip-"));
 try{
  const object=s.artifact_path||s.batch_id+"/"+s.job_id+"/"+s.idx+"-"+s.submission_count+".mp4",f=path.join(dir,"clip.mp4");
  // Recover an already-uploaded clip first, without regenerating or requiring a live provider link.
  if(s.artifact_sha){try{await storageFile(sb,CLIP_BUCKET,object,f);if(hash(await readFile(f))!==s.artifact_sha)throw Error("clip_hash_mismatch");sourceInfo(await probe(f),s.batch_id);await patchScene(sb,s,{state:"stored",source_url:null});return;}catch{await rm(f,{force:true});}}
  await fetchFile(s.source_url,f,isProviderUrl);sourceInfo(await probe(f),s.batch_id);
  let source=f;
  if((await stat(f)).size>CLIP_MAX){source=path.join(dir,"compact.mp4");await ff(["-i",f,"-an","-vf","scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=24","-c:v","libx264","-threads","1","-preset","ultrafast","-crf","25","-maxrate","1600k","-bufsize","3200k","-pix_fmt","yuv420p","-movflags","+faststart",source]);sourceInfo(await probe(source),s.batch_id);}
  const bytes=await readFile(source),sha=hash(bytes);if(bytes.length>CLIP_MAX)throw Error("compact_clip_too_large");
  if(s.artifact_sha&&s.artifact_sha!==sha)throw Error("clip_changed");
  await patchScene(sb,s,{artifact_path:object,artifact_sha:sha,artifact_bytes:bytes.length});
  await uploadVerified(sb,CLIP_BUCKET,object,source,sha);
  await patchScene(sb,s,{state:"stored",source_url:null,error:null});
 }finally{await rm(dir,{recursive:true,force:true});}
}
const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview"),model=path.join(modelDir,VOICE_MODEL+".onnx");
let voiceReady=false;
async function ensureVoice(sb){
 if(voiceReady)return;
 await access(python);await mkdir(modelDir,{recursive:true});
 try{await access(model);await access(model+".json");}catch{await exec(python,["-m","piper_tts.download_voices","--data-dir",modelDir,VOICE_MODEL],{timeout:150000,maxBuffer:128*1024});}
 await access(model);await access(model+".json");await exec("ffmpeg",["-version"],{timeout:15000});await exec("ffprobe",["-version"],{timeout:15000});
 const testDir=await mkdtemp(path.join(tmpdir(),"cartoon-preflight-"));
 try{const wav=path.join(testDir,"voice.wav"),mp4=path.join(testDir,"test.mp4");await exec(python,["-m","piper_tts","-m",model,"-f",wav,"--speaker","0","--","Prueba de voz local para el turno nocturno."],{timeout:60000,maxBuffer:128*1024});await audioDuration(wav);await ff(["-f","lavfi","-i","color=c=black:s=720x1280:r=24:d=2","-i",wav,"-t","2","-c:v","libx264","-threads","1","-preset","ultrafast","-pix_fmt","yuv420p","-c:a","aac",mp4]);const p=await probe(mp4);if(!p.streams.some(x=>x.codec_type==="audio")||videoInfo(p).v.width!==720)throw Error("local_preflight_failed");
  if(sb){const object="preflight/"+randomUUID()+".mp4",sha=hash(await readFile(mp4)),verify=path.join(testDir,"readback.mp4");try{await uploadVerified(sb,CLIP_BUCKET,object,mp4,sha);await storageFile(sb,CLIP_BUCKET,object,verify);if(hash(await readFile(verify))!==sha)throw Error("preflight_storage_hash_mismatch");}finally{const removed=await sb.storage.from(CLIP_BUCKET).remove([object]);fail(removed.error);}}}finally{await rm(testDir,{recursive:true,force:true});}
 voiceReady=true;
}
async function ff(args){await exec("ffmpeg",[...FFMPEG,...args],{timeout:180000,maxBuffer:256*1024});}
async function audioDuration(file){const r=await exec("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",file],{timeout:15000});const d=Number(r.stdout.trim());if(!Number.isFinite(d)||d<1||d>25)throw Error("narration_duration");return d;}
async function existingVideo(sb,j){if(!j.video_id)return null;const r=await rows(sb.from("videos").select("id,status,media_path,metadata").eq("id",j.video_id).limit(1));return r[0]?.status==="ready"&&r[0]?.metadata?.sha256===j.final_sha?r[0]:null;}
async function register(sb,j,meta){
 const r=await sb.rpc("register_chat_video",{p_id:j.video_id,p_sha:j.final_sha,p_topic:j.title,p_caption:"Cartoon Lab nocturno. Guion aprobado íntegro, voz Piper local y animación ModelsLab Fast. Pendiente de revisión humana.",p_metadata:{category:"VMV Cartoon Lab",provider:"modelslab",model:MODEL,voiceProvider:"piper-local",duration:Number(j.duration),width:720,height:1280,bytes:j.final_bytes,workflow:"cartoon-night-v1",batchId:j.batch_id,jobId:j.job_id,...meta},p_download_key:randomUUID()+randomUUID()});
 fail(r.error);if(!r.data?.id)throw Error("registration_not_confirmed");
 // Never create a second library row after an ambiguous response.
 if(r.data.id!==j.video_id){const v=await rows(sb.from("videos").select("id,status,metadata").eq("id",r.data.id).limit(1));if(v[0]?.status!=="ready"||v[0]?.metadata?.sha256!==j.final_sha)throw Error("duplicate_registration_unconfirmed");}
 await patchJob(sb,j,{state:"ready",video_id:r.data.id,error:null});
}
// Only the owner-requested three-video maternity finish; other batches unchanged.
const maternityFinish=id=>id==="cartoon-night-20261215-c3-first3-short-v2";
function maternityTiming(d){
 if(!Number.isFinite(d)||d<=0)throw Error("narration_duration");
 const seconds=Math.min(5,Math.max(3,Math.ceil((d+0.12)*24)/24));
 const tempo=Math.max(1,d/(seconds-0.12));
 if(tempo>1.25)throw Error("maternity_narration_exceeds_5s");
 return {seconds,tempo};
}
async function checkMaternityClip(file,expectedSeconds){
 const {v,d}=videoInfo(await probe(file));assertPortrait(v);
 if(d>5.001||Math.abs(d-expectedSeconds)>0.09)throw Error("maternity_scene_duration_invalid");
 const a=await exec("ffmpeg",["-nostdin","-hide_banner","-v","info","-xerror","-threads","1","-i",file,"-an","-vf","blackdetect=d=0.5:pix_th=0.03:pic_th=0.98","-f","null","-"],{timeout:30000,maxBuffer:128*1024});
 const black=[...String(a.stderr).matchAll(/black_duration:([0-9.]+)/g)].reduce((n,m)=>n+Number(m[1]),0);
 if(black>d*0.8)throw Error("maternity_scene_mostly_black");
}
async function renderJob(sb,b,j,scenes){
 if(await existingVideo(sb,j)){await patchJob(sb,j,{state:"ready",error:null});return;}
 await ensureVoice(sb);
 const dir=await mkdtemp(path.join(tmpdir(),"cartoon-render-"));
 try{
  // If upload was interrupted, recover the exact final artifact and never overwrite it.
  if(j.video_id&&j.final_sha){
   const old=path.join(dir,"saved.mp4");let found=false;
   try{await storageFile(sb,"vmv-viral-media",j.video_id+".mp4",old);found=true;}catch{}
   if(found){if(hash(await readFile(old))!==j.final_sha)throw Error("final_hash_conflict");const p=await probe(old);videoInfo(p);if(!p.streams.some(x=>x.codec_type==="audio"))throw Error("final_audio_missing");await register(sb,j,{});return;}
   // Cannot distinguish missing object from an unavailable storage service. Block, do not re-upload a different MP4.
   const lookup=await sb.storage.from("vmv-viral-media").list("",{search:j.video_id+".mp4",limit:10});
   if(lookup.error||lookup.data?.some(x=>x.name===j.video_id+".mp4"))throw Error("reconcile_reserved_final");
   if(!Array.isArray(lookup.data))throw Error("storage_lookup_unconfirmed");
   await patchJob(sb,j,{video_id:null,final_sha:null,final_bytes:null,duration:null});
  }
  await patchJob(sb,j,{state:"rendering"});
  const ordered=[...scenes].sort((a,c)=>a.idx-c.idx);if((isShortBatch(b.id)?ordered.length<8||ordered.length>18:ordered.length!==6)||ordered.map(s=>s.narration).join(" ")!==j.script)throw Error("narration_manifest_changed");
  let duration=0;
  for(const s of ordered){
   if(!await renew(sb,b))throw Error("cartoon_lease_lost");
   const raw=path.join(dir,"raw"+s.idx+".mp4"),wav=path.join(dir,"voice"+s.idx+".wav"),a=path.join(dir,"a"+s.idx+".wav"),v=path.join(dir,"v"+s.idx+".mp4");
   await storageFile(sb,CLIP_BUCKET,s.artifact_path,raw);
   if(hash(await readFile(raw))!==s.artifact_sha)throw Error("clip_hash_mismatch");
   const src=sourceInfo(await probe(raw),b.id);
   await exec(python,["-m","piper_tts","-m",model,"-f",wav,"--speaker","0","--",s.narration],{timeout:60000,maxBuffer:128*1024});
   const voiceSeconds=await audioDuration(wav),timing=maternityFinish(b.id)?maternityTiming(voiceSeconds):isShortBatch(b.id)?shortTiming(voiceSeconds):{seconds:Math.ceil((voiceSeconds+0.12)*24)/24,tempo:1};
   const {seconds,tempo}=timing;duration+=seconds;
   await ff(["-i",wav,"-af","atempo="+tempo+",apad","-t",String(seconds),"-ar","24000","-ac","1","-c:a","pcm_s16le",a]);
   await ff(["-i",raw,"-an","-vf","setpts="+(seconds/src.d)+"*PTS,scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,setsar=1,fps=24,tpad=stop_mode=clone:stop_duration=0.15","-t",String(seconds),"-c:v","libx264","-threads","1","-preset","ultrafast","-crf","26","-maxrate","1150k","-bufsize","2300k","-pix_fmt","yuv420p",v]);
   if(maternityFinish(b.id))await checkMaternityClip(v,seconds);
   await rm(raw,{force:true});await rm(wav,{force:true});
  }
  await writeFile(path.join(dir,"video.txt"),ordered.map(s=>"file 'v"+s.idx+".mp4'").join("\n"));
  await writeFile(path.join(dir,"audio.txt"),ordered.map(s=>"file 'a"+s.idx+".wav'").join("\n"));
  const audio=path.join(dir,"all.wav"),final=path.join(dir,"final.mp4");
  await ff(["-f","concat","-safe","0","-i",path.join(dir,"audio.txt"),"-c","copy",audio]);
  await ff(["-f","concat","-safe","0","-i",path.join(dir,"video.txt"),"-i",audio,"-map","0:v:0","-map","1:a:0","-c:v","copy","-c:a","aac","-b:a","96k","-ar","48000","-t",String(duration),"-movflags","+faststart",final]);
  const p=await probe(final),{v,d}=videoInfo(p),n=(await stat(final)).size;
  if(v.width!==720||v.height!==1280||!p.streams.some(s=>s.codec_type==="audio")||Math.abs(d-duration)>0.3||n<1024||n>FINAL_MAX)throw Error("final_validation_failed");
  const sha=hash(await readFile(final));await patchJob(sb,j,{video_id:randomUUID(),final_sha:sha,final_bytes:n,duration:d});
  await uploadVerified(sb,"vmv-viral-media",j.video_id+".mp4",final,sha);
  const verify=path.join(dir,"final-readback.mp4");await storageFile(sb,"vmv-viral-media",j.video_id+".mp4",verify);if(hash(await readFile(verify))!==sha)throw Error("final_storage_verification_failed");await register(sb,j,{sceneCount:ordered.length,...(maternityFinish(b.id)?{maxSceneSeconds:5,technicalFrameCheck:true,humanVisualReview:"pending"}:{})});
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function cleanupReady(sb,j,scenes){
 const clips=scenes.filter(s=>s.artifact_path&&!s.artifact_deleted_at&&s.state==="stored");
 if(!clips.length||j.state!=="ready"||!j.final_sha||!j.video_id)return;
 const expected=j.batch_id+"/"+j.job_id+"/";
 if(clips.some(s=>!s.artifact_path.startsWith(expected)))throw Error("cleanup_path_invalid");
 const v=await existingVideo(sb,j);if(!v)throw Error("cleanup_final_not_registered");
 const dir=await mkdtemp(path.join(tmpdir(),"cartoon-cleanup-"));
 try{const file=path.join(dir,"verified.mp4");await storageFile(sb,"vmv-viral-media",j.video_id+".mp4",file);if(hash(await readFile(file))!==j.final_sha||!((await probe(file)).streams.some(x=>x.codec_type==="audio")))throw Error("cleanup_final_unverified");
  const removed=await sb.storage.from(CLIP_BUCKET).remove(clips.map(s=>s.artifact_path));fail(removed.error);
  for(const s of clips)await patchScene(sb,s,{artifact_deleted_at:iso()});
 }finally{await rm(dir,{recursive:true,force:true});}
}
async function batchTick(sb,b,options){
 if(!await renew(sb,b))return false;
 // The common local slot protects CPU and all existing commercial engines.
 if(!options.tryCommercialSlot())return false;
 try{
  const fresh=(await rows(sb.from("cartoon_night_batches").select("*").eq("id",b.id).limit(1)))[0];if(!fresh||fresh.lease_token!==TOKEN)return false;Object.assign(b,fresh);
  const jobs=await rows(sb.from("cartoon_night_jobs").select("*").eq("batch_id",b.id).order("position"));
  const scenes=await rows(sb.from("cartoon_night_scenes").select("*").eq("batch_id",b.id).order("idx"));
  if(!validBatchLayout(b.id,jobs,scenes)){await hold(sb,b,"invalid_manifest");return false;}
  for(const s of scenes.filter(s=>s.state==="submitting")){
   const recent=(await rows(sb.from("cartoon_night_requests").select("*").eq("batch_id",s.batch_id).eq("job_id",s.job_id).eq("idx",s.idx).order("created_at",{ascending:false}).limit(1)))[0];
   if(recent?.disposition==="billing"){await hold(sb,b,"billing_or_entitlement");return false;}
   if(recent?.disposition==="rate"&&!recent.provider_id){await patchScene(sb,s,{state:"queued",submission_count:Math.max(0,s.submission_count-1),retry_at:iso(Date.now()+30*60000),error:"interrupted_rate_refusal"});}
   else if(recent?.provider_id&&recent.disposition!=="failed"){await patchScene(sb,s,{state:"processing",provider_id:recent.provider_id,next_poll_at:iso()});}
   else if(recent?.disposition==="failed"){await requeue(sb,s,"interrupted_provider_failure");}
   else await patchScene(sb,s,{state:"uncertain",error:"interrupted_submission",retry_at:iso(Date.now()+20*60000)});
  }
  for(const s of scenes.filter(s=>s.state==="uncertain"&&readyAt(s))){if(s.provider_id)await patchScene(sb,s,{state:"processing",next_poll_at:iso(),retry_at:null});else await requeue(sb,s,"unknown_submission_retry_after_grace");}
  const state=admission(b);if(state!=="night")return false;
  if(b.state==="armed"){try{if(!b.preflight_at||b.preflight_error)throw Error("preflight_required");await ensureVoice(sb);if(await storageUsed(sb)>STORAGE_LIMIT-60*1024*1024)throw Error("insufficient_storage_headroom");}catch(e){await hold(sb,b,String(e.message||"local_preflight_failed").slice(0,150));return false;}await patchBatch(sb,b,{state:"running"});}
  const cleanup=jobs.find(j=>j.state==="ready"&&(!j.cleanup_retry_at||Date.parse(j.cleanup_retry_at)<=Date.now())&&Number(j.cleanup_attempts||0)<5&&scenes.some(s=>s.job_id===j.job_id&&s.artifact_path&&!s.artifact_deleted_at));
  if(cleanup){try{await cleanupReady(sb,cleanup,scenes.filter(s=>s.job_id===cleanup.job_id));}catch{await patchJob(sb,cleanup,{cleanup_attempts:Number(cleanup.cleanup_attempts||0)+1,cleanup_retry_at:iso(Date.now()+300000)});}return true;}
  for(const j of jobs){if(j.state==="queued"&&scenes.some(s=>s.job_id===j.job_id&&s.state==="failed"))await patchJob(sb,j,{state:"blocked",error:"scene_failed"});}
  if(b.pilot_only&&["ready","blocked"].includes(jobs[0].state)){await hold(sb,b,jobs[0].state==="ready"?"pilot_ready_review_billing":"pilot_failed");return true;}
  const eligible=new Set(jobs.filter(j=>!["ready","blocked"].includes(j.state)&&(!b.pilot_only||j.position===1)).map(j=>j.job_id));
  const downloading=scenes.find(s=>s.state==="download"&&readyAt(s));
  if(downloading){try{await storeClip(sb,downloading);}catch{const n=Number(downloading.download_attempts||0)+1;const delay=iso(Date.now()+Math.min(600000,60000*n));if(n>=4){await requeue(sb,downloading,"clip_download_or_storage_failed");}else if(downloading.provider_id){await patchScene(sb,downloading,{state:"processing",download_attempts:n,next_poll_at:delay,error:"refresh_provider_url"});}else{await patchScene(sb,downloading,{download_attempts:n,retry_at:delay,error:"clip_download_retry"});}}return true;}
  const due=scenes.find(s=>s.state==="processing"&&(!s.next_poll_at||Date.parse(s.next_poll_at)<=Date.now()));
  if(due){await poll(sb,b,due);return true;}
  const allStored=j=>{const a=scenes.filter(s=>s.job_id===j.job_id);return a.length>0&&a.every(s=>s.state==="stored");};
  const pending=jobs.find(j=>eligible.has(j.job_id)&&readyAt(j)&&allStored(j));
  if(pending){try{await patchJob(sb,pending,{render_attempts:Number(pending.render_attempts||0)+1});await renderJob(sb,b,pending,scenes.filter(s=>s.job_id===pending.job_id));}catch(e){const n=Number(pending.render_attempts||0);await patchJob(sb,pending,{state:n>=3?"blocked":"queued",retry_at:n>=3?null:iso(Date.now()+120000*n),error:String(e.message||"render_or_registration_needs_review").slice(0,200)});}return true;}
  if(jobs.every(j=>["ready","blocked"].includes(j.state))&&!scenes.some(s=>["processing","download","uncertain","submitting"].includes(s.state))){await patchBatch(sb,b,{state:"finished",pause_reason:null});return true;}
  const count=await sb.from("cartoon_night_requests").select("id",{count:"exact",head:true}).eq("batch_id",b.id);fail(count.error);
  if(count.count>=b.max_submissions&&!scenes.some(s=>["processing","download","uncertain","submitting"].includes(s.state))&&!jobs.some(j=>eligible.has(j.job_id)&&allStored(j))){await patchBatch(sb,b,{state:"finished",pause_reason:"submission_limit_reached"});return true;}
  if(canSubmit(b,scenes)){if(await storageUsed(sb)>STORAGE_LIMIT-60*1024*1024){await hold(sb,b,"storage_headroom_exhausted");return false;}const first=jobs.find(j=>eligible.has(j.job_id)&&scenes.some(s=>s.job_id===j.job_id&&s.state==="queued"&&readyAt(s)));const next=first&&scenes.find(s=>s.job_id===first.job_id&&s.state==="queued"&&readyAt(s));if(next)return !!await submit(sb,b,next);}
  return false;
 }finally{options.releaseCommercialSlot();}
}
async function runDraftPreflight(sb,options){
 const now=iso(),drafts=await rows(sb.from("cartoon_night_batches").select("*").eq("state","draft").gt("ends_at",now).order("starts_at").limit(1));const b=drafts[0];if(!b||b.preflight_at&&(!b.preflight_error||Date.now()-Date.parse(b.preflight_at)<300000))return false;
 if(!options.tryCommercialSlot())return false;
 try{if(!await renew(sb,b))return false;
  try{if(!process.env.MODELSLAB_API_KEY)throw Error("modelslab_key_missing");const bytes=await storageUsed(sb);if(bytes>STORAGE_LIMIT-60*1024*1024)throw Error("insufficient_storage_headroom");await ensureVoice(sb);
   // Status lookup of an already generated clip; it never starts GPU generation.
   const p=await provider("fetch/197211782",{}),d=providerDisposition(p.http,p.j);if(d!=="complete"||String(p.j.id)!=="197211782")throw Error("modelslab_readonly_probe_failed");
   await patchBatch(sb,b,{preflight_at:iso(),preflight_error:null,preflight_receipt:{piper:true,ffmpeg:true,storage_roundtrip:true,storage_bytes:bytes,provider_status:d,provider_existing_id:"197211782",provider_remaining:p.remaining,account_billing_verified:false},lease_token:null,lease_until:null});
  }catch(e){await patchBatch(sb,b,{preflight_at:iso(),preflight_error:String(e.message||"preflight_failed").slice(0,180),lease_token:null,lease_until:null});}
  return true;
 }finally{options.releaseCommercialSlot();}
}
// Called from the SAME existing A/B/C dispatcher, at a job boundary. No extra daemon.
export async function runCartoonNightTick(sb,options){
 if(process.env.VMV_CARTOON_NIGHT_ENABLED!=="true")return {exclusive:false,didWork:false};
 if(options.shouldStop?.())return {exclusive:false,didWork:false};
 await runDraftPreflight(sb,options).catch(()=>console.error("cartoon_draft_preflight_failed"));
 const now=iso();
 // Expired windows never start new requests. Close them durably and report partial results.
 const expired=await rows(sb.from("cartoon_night_batches").select("*").lte("ends_at",now).in("state",["armed","running","paused"]).order("ends_at").limit(5));
 for(const old of expired){if(await renew(sb,old))await patchBatch(sb,old,{state:"finished",pause_reason:old.pause_reason||"window_closed"});}
 const matches=await rows(sb.from("cartoon_night_batches").select("*").lte("starts_at",now).gt("ends_at",now).in("state",["armed","running","paused"]).order("starts_at").limit(2));
 if(matches.length===0){const finished=await rows(sb.from("cartoon_night_batches").select("id").lte("starts_at",now).gt("ends_at",now).eq("state","finished").limit(1));if(finished.length)return {exclusive:true,didWork:false};}
 if(matches.length===0)return {exclusive:false,didWork:false};
 if(matches.length!==1){console.error("cartoon_overlapping_batches");return {exclusive:true,didWork:false};}
 const b=matches[0];if(admission(b)!=="night")return {exclusive:true,didWork:false};
 try{return {exclusive:true,didWork:await batchTick(sb,b,options)};}catch{console.error("cartoon_night_tick_failed");return {exclusive:true,didWork:false};}
}
