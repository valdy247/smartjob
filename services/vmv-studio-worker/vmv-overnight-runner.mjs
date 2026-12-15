import {deliverGallery,deliverySpool,requireDeliveryCapacity,drainGalleryDeliveries} from "./vmv-gallery-delivery.mjs";
import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawn,execFile} from "node:child_process";
import {once} from "node:events";
import {promisify} from "node:util";
import {mkdtemp,readFile,writeFile,mkdir,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import sharp from "sharp";
import {visualAudit} from "./vmv-camera-director-v2.mjs";
import {compileCinema} from "./vmv-cinema-language-v1.mjs";
import {PILOT_IDS} from "./vmv-autonomous-director-v1.mjs";
import {lowMemoryVisualAudit} from "./vmv-autonomous-director-v4.mjs";
import {prepare2D} from "./vmv-2d-director.mjs";
import {runCodePilot} from "./vmv-code-pilot.mjs";
import {runClassB} from "./vmv-class-b.mjs";
import {runClassCSafe} from "./vmv-class-c-safe.mjs";
import {drainProductionEmails} from "./vmv-production-emails.mjs";
import {runCartoonNightTick} from "./cartoon-night-runner.mjs";
import {DYNAMIC_PREFIX,DYNAMIC_REVISION,isDynamicRow,readDirectorConfig} from "./vmv-director-config.mjs";
import {compile2D,REVISION as REVISION_2D} from "./vmv-2d-scene.mjs";
import {BRIAN_C,wordsFromAlignment} from "./directed-render.mjs";
import {speechTimeline} from "./speech-timeline.mjs";
const FPS=30;
const WATER_FINAL="c1-24",WATER_MARK="water-brian-final-authorized-v1",WATER_SOURCE="690ea07d-b549-48cb-b8e0-a2c1d913e2fb";
const normalize=s=>s.trim().replace(/\s+/g," ");
const run=async(cmd,args,timeout=180000)=>(await promisify(execFile)(cmd,args,{timeout,maxBuffer:1024*1024})).stdout;
const dur=async f=>Number((await run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",f])).trim());
function speech(s){return s.replace(/\b\d{1,3}(?:\.\d{3})+\b/g,x=>x.replaceAll(".","")).replace(/\bLED\b/g,"led").replace(/\bNASA\b/g,"Nasa")}
function stamp(t){let n=Math.round(t*100);return Math.floor(n/360000)+":"+String(Math.floor(n/6000)%60).padStart(2,"0")+":"+String(Math.floor(n/100)%60).padStart(2,"0")+"."+String(n%100).padStart(2,"0")}
function groups(s){const w=s.split(/\s+/),n=Math.ceil(w.length/7);return Array.from({length:n},(_,i)=>w.slice(Math.round(i*w.length/n),Math.round((i+1)*w.length/n)).join(" "))}
const assHeader="[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Caption,DejaVu Sans,38,&H00FFFFFF,&H00FFFFFF,&H00473D26,&H00000000,-1,0,0,0,100,100,0,0,1,3,0,2,50,50,125,1\nStyle: Note,DejaVu Sans,23,&H003D4E34,&H00FFFFFF,&H00F3F3E3,&H00000000,-1,0,0,0,100,100,0,0,1,2,0,8,40,40,38,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
function validate(SHOTS,EXACT,frame){if(SHOTS.map(s=>s[1]).join(" ")!==EXACT)throw Error("Exact script mismatch");for(const [key,s]of SHOTS){if(groups(s).join(" ")!==s)throw Error("Subtitle mismatch");for(let j=0;j<=16;j++){const a=frame(key,j/16);if(/NaN|Infinity|undefined|<text\b/.test(a))throw Error("Invalid frame "+key);}}}
// Bounded four-frame raster batches for the spatial chain. Process exit frees
// SVG rasterizer memory; raw frames go to the existing encoder with backpressure.
async function chainRasterBatch(dir,frame,key,offset,count,total){
 if(!Number.isInteger(count)||count<1||count>4)throw Error("Invalid chain raster batch");
 const bytes=720*1280*3;
 for(let j=0;j<count;j++){
  const svg=frame(key,(offset+j)/Math.max(1,total-1));
  if(/<text\b/.test(svg)||svg.length>8*1024*1024)throw Error("Invalid chain frame");
  await writeFile(path.join(dir,"chain-frame-"+j+".svg"),svg);
 }
 const {stdout}=await promisify(execFile)("ffmpeg",["-nostdin","-v","error","-threads","1","-f","image2","-c:v","librsvg","-width","720","-height","1280","-framerate",String(FPS),"-start_number","0","-i",path.join(dir,"chain-frame-%d.svg"),"-frames:v",String(count),"-filter_threads","1","-threads","1","-pix_fmt","rgb24","-f","rawvideo","pipe:1"],{encoding:"buffer",timeout:60000,killSignal:"SIGKILL",maxBuffer:bytes*count+65536});
 if(stdout.length!==bytes*count)throw Error("Chain raster batch size mismatch");
 return stdout;
}
export async function renderJob(sb,row,module,{tryCommercialSlot,releaseCommercialSlot,tableName="overnight_queue_v1"}){
 await requireDeliveryCapacity(await deliverySpool());
 const VERSION=row.id,EXACT=normalize(row.script),frame=module.frame,SHOTS=module.plan(row.script),boundedChain=tableName==="overnight_queue_v1"&&row.id==="c1-14"&&row.autonomous_audit?.spatialRevision==="v5-chain";
 if(!Array.isArray(SHOTS)||!SHOTS.length||SHOTS.some(x=>!Array.isArray(x)||typeof x[0]!=="string"||typeof x[1]!=="string"||!x[1].trim()))throw Error("Invalid director plan");
 const table=()=>sb.from(tableName);
 const finalVoice=tableName==="overnight_queue_v1"&&row.id===WATER_FINAL&&row.state==="failed"&&row.failure===WATER_MARK;
 const waterRecovery=tableName==="overnight_queue_v1"&&row.id==="c1-23"&&row.state==="failed"&&row.failure==="water-drink-camera-v2-ready";
 const claimBase=table().update({state:"working",failure:null,attempts:row.attempts+1,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state",waterRecovery||finalVoice?"failed":"prepared");
 const claim=await (finalVoice?claimBase.eq("failure",WATER_MARK):waterRecovery?claimBase.eq("failure","water-drink-camera-v2-ready"):isDynamicRow(row)?claimBase.eq("source_note",row.source_note).eq("script",row.script):claimBase).select("id");
 if(claim.error)throw Error("Claim failed");if(claim.data?.length!==1)return;
 let dir,locked=false,keepRender=false;
 async function save(fields){const {plan,...rest}=fields;const r=await table().update({...rest,...(plan?{progress:plan}:{}),updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("State write failed")}
 try{
 const lock=async()=>{const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000));}};
 if(boundedChain||row.autonomous_audit?.revision===REVISION_2D)await lock();
 validate(SHOTS,EXACT,frame);const visualReport=boundedChain?await lowMemoryVisualAudit(frame,SHOTS.map(x=>x[0])):await visualAudit(frame,SHOTS.map(x=>x[0]),sharp);await save({plan:{phase:"voice",total:SHOTS.length}});if(!locked)await lock();
 dir=await mkdtemp(path.join(tmpdir(),"vmv-overnight-"));sharp.concurrency(1);sharp.cache(false);
 const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview"),model=path.join(modelDir,"es_ES-sharvard-medium.onnx");if(!finalVoice){await mkdir(modelDir,{recursive:true});try{await stat(model);await stat(model+".json")}catch{await run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000)}}
 const audio=[],plans=[],cues=[];let clock=0;
 const voiceName=finalVoice?"elevenlabs-brian-c":"piper-preview";
 let voiceReceipt=null;
 if(finalVoice){
  const original=await sb.from("videos").select("id,status,metadata").eq("id",WATER_SOURCE).single();
  if(original.error||original.data?.status!=="ready"||original.data.metadata?.exactScript!==EXACT||original.data.metadata?.engineVersion!=="c1-23")throw Error("Approved water source mismatch");
  if(!process.env.ELEVENLABS_API_KEY||EXACT.length>1800)throw Error("Voice prerequisite");
  voiceReceipt={provider:"ElevenLabs",model:"eleven_multilingual_v2",voiceId:BRIAN_C,characters:EXACT.length,state:"reserved",at:new Date().toISOString()};
  await save({autonomous_audit:{voiceReceipt,sourceVideoId:WATER_SOURCE,ownerVisualApproval:true}});
  const response=await fetch("https://api.elevenlabs.io/v1/text-to-speech/"+BRIAN_C+"/with-timestamps?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":process.env.ELEVENLABS_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({text:EXACT,model_id:"eleven_multilingual_v2",language_code:"es"}),signal:AbortSignal.timeout(120000)});
  if(!response.ok)throw Error("ElevenLabs HTTP "+response.status);
  const data=await response.json();if(typeof data.audio_base64!=="string"||data.audio_base64.length>8000000)throw Error("Invalid Brian audio");
  const raw=path.join(dir,"brian.mp3"),wav=path.join(dir,"brian.wav"),bytes=Buffer.from(data.audio_base64,"base64");if(bytes.length<1000)throw Error("Incomplete Brian audio");await writeFile(raw,bytes);
  const d=await dur(raw);if(!Number.isFinite(d)||d<20||d>150)throw Error("Brian duration");
  const words=wordsFromAlignment(data.alignment,EXACT,d),timeline=speechTimeline(SHOTS.map(s=>({speech:s[1]})),d,data.alignment);
  if(words.map(w=>w.word).join(" ")!==EXACT)throw Error("Brian exact alignment");
  clock=Math.ceil(d*FPS)/FPS;let previous=0;
  for(let i=0;i<SHOTS.length;i++){const end=i===SHOTS.length-1?Math.round(clock*FPS):Math.round(timeline.segments[i].end*FPS);if(end<=previous)throw Error("Brian shot duration");plans.push({key:SHOTS[i][0],count:end-previous,duration:(end-previous)/FPS,start:previous/FPS});previous=end;}
  for(let i=0;i<words.length;i+=5){const batch=words.slice(i,i+5);cues.push({start:batch[0].start,end:Math.min(clock,words[i+5]?.start??batch.at(-1).end),text:batch.map(w=>w.word).join(" ")});}
  await run("ffmpeg",["-y","-v","error","-i",raw,"-af","apad","-t",String(clock),"-ar","24000","-ac","1","-c:a","pcm_s16le",wav]);audio.push(wav);
  voiceReceipt={...voiceReceipt,state:"completed",duration:d,at:new Date().toISOString()};await save({autonomous_audit:{voiceReceipt,sourceVideoId:WATER_SOURCE,ownerVisualApproval:true}});
 }else{
 // Each clause is synthesized in full; numeric formatting is expanded only for speech.
 for(let i=0;i<SHOTS.length;i++){const [key,words]=SHOTS[i],raw=path.join(dir,i+"-raw.wav"),wav=path.join(dir,i+".wav");
  await run(python,["-m","piper_tts","-m",model,"-f",raw,"--speaker","0","--",speech(words)],60000);
  const d=await dur(raw);if(!Number.isFinite(d)||d<.25||d>12)throw Error("Invalid speech "+i);const count=Math.ceil((d+.08)*FPS),total=count/FPS;
  await run("ffmpeg",["-y","-v","error","-i",raw,"-af","apad","-t",String(total),"-ar","24000","-ac","1","-c:a","pcm_s16le",wav]);audio.push(wav);
  const gs=groups(words),wordCount=words.split(/\s+/).length;let k=0;for(const g of gs){const next=k+g.split(/\s+/).length;cues.push({start:clock+d*k/wordCount,end:clock+(next===wordCount?total:d*next/wordCount),text:g});k=next}
  plans.push({key,count,duration:total,start:clock});clock+=total;
 }
 }
 if(cues.map(x=>x.text).join(" ")!==EXACT)throw Error("Subtitle integrity");
 await save({plan:{phase:"render",completed:0,total:SHOTS.length,shots:plans.map((x,i)=>({key:x.key,duration:x.duration,text:SHOTS[i][1]})),duration:clock,voice:voiceName}});
 const list=path.join(dir,"audio.txt"),audioFile=path.join(dir,"all.wav"),ass=path.join(dir,"captions.ass"),out=path.join(dir,"final.mp4");
 await writeFile(list,audio.map(f=>"file '"+f+"'").join("\n"));await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",list,"-c","copy",audioFile]);
 await writeFile(ass,assHeader+cues.map(c=>"Dialogue: 0,"+stamp(c.start)+","+stamp(c.end)+",Caption,,0,0,0,,"+c.text).join("\n"));
 const proc=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s","720x1280","-r",String(FPS),"-i","pipe:0","-i",audioFile,"-map","0:v","-map","1:a","-filter_threads",boundedChain?"1":"2","-vf","ass="+ass,"-c:v","libx264","-preset","veryfast","-crf","21","-threads",boundedChain?"1":"2","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-ar","44100","-af","highpass=f=70,alimiter=limit=0.92,apad","-t",String(clock),"-movflags","+faststart",out],{stdio:["pipe","ignore","pipe"]});
 let stderr="";proc.stderr.on("data",b=>{stderr=(stderr+b).slice(-500)});proc.stdin.on("error",()=>{});const done=once(proc,"close"),timer=setTimeout(()=>proc.kill("SIGKILL"),boundedChain?1800000:900000);
 let cutCount=0,maxShot=0;
 // A shot can span multiple narration clauses; its camera and action use one continuous clock.
 const timeline=[];for(let i=0;i<plans.length;i++){const p=plans[i],last=timeline.at(-1);if(last&&last.key===p.key){last.indices.push(i);last.count+=p.count;}else timeline.push({key:p.key,indices:[i],count:p.count});}
 try{
  for(const shot of timeline){cutCount++;maxShot=Math.max(maxShot,shot.count/FPS);let offset=0;
   for(const i of shot.indices){const p=plans[i];
    if(boundedChain){
     const bytes=720*1280*3;
     for(let j=0;j<p.count;){
      if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped "+stderr);
      const n=Math.min(4,p.count-j),batch=await chainRasterBatch(dir,frame,shot.key,offset+j,n,shot.count);
      for(let k=0;k<n;k++){
       if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped "+stderr);
       const buf=batch.subarray(k*bytes,(k+1)*bytes);
       if(!proc.stdin.write(buf))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped "+stderr)})]);
      }
      j+=n;
     }
    }else for(let j=0;j<p.count;j++){if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped "+stderr);const t=(offset+j)/Math.max(1,shot.count-1),svg=frame(shot.key,t);if(/<text\b/.test(svg))throw Error("Unexpected in-scene text");const buf=await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();if(buf.length!==720*1280*3)throw Error("Frame size");if(!proc.stdin.write(buf))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped "+stderr)})]);}
    offset+=p.count;await save({plan:{phase:"render",completed:i+1,total:plans.length,duration:clock}});console.log("overnight_shot_ready",i+1,plans.length,p.duration.toFixed(2));}
  }
  proc.stdin.end();await save({plan:{phase:"montage",completed:plans.length,total:plans.length,duration:clock}});if((await done)[0]!==0)throw Error("Encoding failed "+stderr);
 }finally{clearTimeout(timer);if(proc.exitCode===null)proc.kill();}
 await save({plan:{phase:"verify",completed:plans.length,total:plans.length,duration:clock}});const d=await dur(out),streams=JSON.parse(await run("ffprobe",["-v","error","-show_streams","-of","json",out])).streams,v=streams.find(x=>x.codec_type==="video"),a=streams.find(x=>x.codec_type==="audio");if(!v||!a||v.width!==720||v.height!==1280||Math.abs(d-clock)>.15||Math.abs(Number(v.duration)-Number(a.duration))>.2)throw Error("Final audiovisual validation");
 const bytes=await readFile(out);if(bytes.length<10000||bytes.length>50000000)throw Error("File size");
 const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex");
 const delivered=await deliverGallery(sb,bytes,{p_id:id,p_sha:sha,p_topic:row.title+(tableName==="creative_room_jobs"?" — Sala creativa":row.autonomous_audit?.revision===REVISION_2D?" — Documental 2D":row.autonomous_audit?.version===4?" — Director V4":row.autonomous_plan?" — Director V3":""),p_caption:"Guion íntegro; animación procedural propia; revisión privada, cifras del guion sin nueva verificación.",p_metadata:{category:tableName==="creative_room_jobs"?"VMV Creative Room":"VMV Narrative Lab",...(tableName==="creative_room_jobs"?{creativeRoomIdeaId:row.id}:{}),duration:d,width:720,height:1280,voiceProvider:finalVoice?"elevenlabs":"piper-preview",voiceModel:finalVoice?"eleven_multilingual_v2":"es_ES-sharvard-medium",...(finalVoice?{voiceId:BRIAN_C,sourceVideoId:WATER_SOURCE,readyForMuse:true,tags:["Ready for Muse"],ownerVisualApproval:true,voiceReceipt}:{}),exactScript:EXACT,shotCount:cutCount,maxShotDuration:maxShot,directorMode:row.autonomous_audit?.revision===REVISION_2D?REVISION_2D:row.autonomous_audit?.version===4?"autonomous-scene-v4":row.autonomous_plan?"autonomous-pilot-v1":"overnight-supervised",...(row.autonomous_plan?{aiVisualReview:row.autonomous_audit,...(row.autonomous_audit?.revision===REVISION_2D?{}:{aiCostReserveMaxMicros:row.autonomous_audit?.version===4?1440000:1000000})}:{}),cameraEngine:row.autonomous_audit?.revision===REVISION_2D?"keyframed-layer-follow-2d":"multidirectional-route-v2",visualReport,fps:FPS,captionTiming:finalVoice?"elevenlabs-word-alignment":"phrase-duration-weighted",engineVersion:VERSION,requiresHumanReview:true,gptPlanDraft:{excluded:true},...(row.autonomous_plan||finalVoice?{}:{costEstimateMicros:0})},p_download_key:randomUUID()+randomUUID()},{table:tableName,jobId:row.id,attempt:row.attempts+1,ready:{state:"review",failure:null,progress:{phase:"ready",completed:plans.length,total:plans.length,duration:d,shotCount:cutCount,maxShotDuration:maxShot,voice:voiceName,narrationIntegrity:true}}});
 console.log("overnight_ready",delivered,d.toFixed(2),cutCount);
 }catch(e){keepRender=Boolean(e.retainRender);console.error("overnight_failed",String(e.message).slice(0,220));try{await save({state:"failed",failure:String(e.message).slice(0,200)})}catch{}}finally{if(locked)releaseCommercialSlot();if(dir&&!keepRender)await rm(dir,{recursive:true,force:true});}
}

export async function runOvernightQueue({tryCommercialSlot,releaseCommercialSlot,shouldStop=()=>false}){
 if(process.env.VMV_OVERNIGHT_QUEUE!=="collection-20261214")return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
 if(!pair)throw Error("Private storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}});
 const pause=ms=>new Promise(r=>setTimeout(r,ms));
 while(!shouldStop()){
  try{
   await drainProductionEmails(sb).catch(e=>console.error("vmv_production_email_error",String(e.message).slice(0,120)));
   const deliveryRoot=await deliverySpool();
   if(tryCommercialSlot()){try{await drainGalleryDeliveries(sb,deliveryRoot);}finally{releaseCommercialSlot();}}
   await requireDeliveryCapacity(deliveryRoot);

   // Existing daytime production is never interrupted: this check runs between jobs.
   if(process.env.VMV_CARTOON_NIGHT_ENABLED==="true"){
    const night=await runCartoonNightTick(sb,{tryCommercialSlot,releaseCommercialSlot,shouldStop});
    if(night.exclusive){await pause(night.didWork?1000:15000);continue;}
   }
   const final=await sb.from("overnight_queue_v1").select("id,title,script,format,state,attempts,failure,autonomous_plan,autonomous_audit").eq("id",WATER_FINAL).eq("state","failed").eq("failure",WATER_MARK).limit(1);
   if(final.error)throw Error("Final voice queue read failed");
   if(final.data?.length){const mod=await import("./vmv-overnight-c1-23.mjs");await renderJob(sb,final.data[0],mod,{tryCommercialSlot,releaseCommercialSlot});continue;}
   const recovery=await sb.from("overnight_queue_v1").select("id,title,script,format,state,attempts,failure,autonomous_plan,autonomous_audit").eq("id","c1-23").eq("state","failed").eq("failure","water-drink-camera-v2-ready").limit(1);
   if(recovery.error)throw Error("Water recovery read failed");
   if(recovery.data?.length){const row=recovery.data[0];const mod=await import("./vmv-overnight-c1-23.mjs");await renderJob(sb,row,mod,{tryCommercialSlot,releaseCommercialSlot});continue;}
   const q=await sb.from("overnight_queue_v1").select("id,title,script,format,state,attempts,autonomous_plan,autonomous_audit,source_note").eq("state","prepared").eq("format","short").order("position").limit(40);
   if(q.error)throw Error("Queue read failed");
   let didWork=false;
   for(const row of q.data||[]){
    if(shouldStop())return;
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(row.id))continue;if(!isDynamicRow(row)&&!/^c[12]-[0-9]{2}$/.test(row.id))continue;
    let mod;try{if(row.autonomous_plan){if(!isDynamicRow(row)||row.autonomous_audit?.revision!==REVISION_2D||row.autonomous_audit?.dynamicRevision!==DYNAMIC_REVISION||row.autonomous_plan?.dynamicRevision!==DYNAMIC_REVISION)continue;if(row.autonomous_audit?.pass!==true)throw Error("2D plan lacks passing audit");if(JSON.stringify(readDirectorConfig(row))!==JSON.stringify(readDirectorConfig({source_note:DYNAMIC_PREFIX+JSON.stringify(row.autonomous_audit.config)})))throw Error("Director config changed after review");mod=compile2D(row.autonomous_plan,row.script)}else {if(isDynamicRow(row))throw Error("Dynamic row lacks validated plan");mod=await import("./vmv-overnight-"+row.id+".mjs")}}catch(e){if(e.code==="ERR_MODULE_NOT_FOUND"&&String(e.message).includes("vmv-overnight-"+row.id+".mjs"))continue;await sb.from("overnight_queue_v1").update({state:"failed",failure:"Scene module import failed",updated_at:new Date().toISOString()}).eq("id",row.id).eq("state","prepared");continue}
    try{await renderJob(sb,row,mod,{tryCommercialSlot,releaseCommercialSlot});}catch(e){await sb.from("overnight_queue_v1").update({state:"failed",failure:String(e.message).slice(0,200),updated_at:new Date().toISOString()}).eq("id",row.id).eq("state","prepared")}
    didWork=true;break;
   }
   // 2D only. Preserve old experimental jobs and receipts, never resume spatial revisions.
   if(!didWork&&!shouldStop()){
    const active=await sb.from("overnight_queue_v1").select("id").eq("state","working").limit(1);
    if(active.error)throw Error("Queue activity check failed");
    if(!active.data?.length){didWork=await runCodePilot(sb,{shouldStop,tryCommercialSlot,releaseCommercialSlot});if(!didWork)didWork=await runClassB(sb,{shouldStop,tryCommercialSlot,releaseCommercialSlot});if(!didWork)didWork=await runClassCSafe(sb,{shouldStop,tryCommercialSlot,releaseCommercialSlot});if(!didWork)didWork=await prepare2D(sb,{shouldStop,tryCommercialSlot,releaseCommercialSlot});}
   }
   await pause(didWork?1000:15000);
  }catch(e){console.error("overnight_queue_error",String(e.message).slice(0,160));await pause(30000)}
 }
}
