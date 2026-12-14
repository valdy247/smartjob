import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawn,execFile} from "node:child_process";
import {once} from "node:events";
import {promisify} from "node:util";
import {mkdtemp,readFile,writeFile,mkdir,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import sharp from "sharp";
import {frame} from "./vmv-blood-cinema.mjs";
const VERSION="blood-world-cinema-001",FPS=30;
const SHOTS=[
  [
    "anatomy",
    "¿Qué pasaría si juntáramos toda la sangre"
  ],
  [
    "people",
    "de los seres humanos del planeta?"
  ],
  [
    "dive",
    "Aunque parezca una película de terror,"
  ],
  [
    "dive",
    "lo verdaderamente impresionante no sería la cantidad de sangre,"
  ],
  [
    "microscopic",
    "sino lo que se esconde dentro de ella."
  ],
  [
    "fiveLiters",
    "Una persona adulta tiene aproximadamente cinco litros de sangre en su cuerpo."
  ],
  [
    "people",
    "Si reuniéramos la sangre de toda la población mundial,"
  ],
  [
    "park",
    "podríamos convertir Central Park, en Nueva York,"
  ],
  [
    "parkDepth",
    "en un gigantesco lago rojo de casi diez metros de profundidad."
  ],
  [
    "amazon",
    "También tendríamos suficiente para sustituir todo el caudal del río Amazonas"
  ],
  [
    "amazon",
    "durante casi tres minutos."
  ],
  [
    "dive",
    "Pero apenas estamos comenzando."
  ],
  [
    "microscopic",
    "Dentro de cada litro de sangre existen alrededor de cinco billones de glóbulos rojos,"
  ],
  [
    "microscopic",
    "tan pequeños que son invisibles a simple vista."
  ],
  [
    "chain",
    "Si colocáramos todos los glóbulos rojos de la población mundial"
  ],
  [
    "chain",
    "uno al lado del otro, formaríamos una cadena tan larga"
  ],
  [
    "lightJourney",
    "que la luz tardaría más de cien años en recorrerla."
  ],
  [
    "lightJourney",
    "Pero aquí viene lo verdaderamente absurdo."
  ],
  [
    "history",
    "Si recuperáramos todos los glóbulos rojos que ha producido la humanidad"
  ],
  [
    "history",
    "desde que apareció nuestra especie,"
  ],
  [
    "galaxy",
    "podríamos formar una cadena capaz de atravesar nuestra galaxia de extremo a extremo."
  ],
  [
    "galaxy",
    "¡Toda la Vía Láctea!"
  ],
  [
    "marrow",
    "Y mientras estabas viendo este video,"
  ],
  [
    "marrow",
    "tu propio cuerpo acaba de fabricar alrededor de 120 millones de nuevos glóbulos rojos."
  ],
  [
    "finish",
    "Tu cuerpo es mucho más impresionante de lo que imaginas."
  ]
];
const EXACT="¿Qué pasaría si juntáramos toda la sangre de los seres humanos del planeta? Aunque parezca una película de terror, lo verdaderamente impresionante no sería la cantidad de sangre, sino lo que se esconde dentro de ella. Una persona adulta tiene aproximadamente cinco litros de sangre en su cuerpo. Si reuniéramos la sangre de toda la población mundial, podríamos convertir Central Park, en Nueva York, en un gigantesco lago rojo de casi diez metros de profundidad. También tendríamos suficiente para sustituir todo el caudal del río Amazonas durante casi tres minutos. Pero apenas estamos comenzando. Dentro de cada litro de sangre existen alrededor de cinco billones de glóbulos rojos, tan pequeños que son invisibles a simple vista. Si colocáramos todos los glóbulos rojos de la población mundial uno al lado del otro, formaríamos una cadena tan larga que la luz tardaría más de cien años en recorrerla. Pero aquí viene lo verdaderamente absurdo. Si recuperáramos todos los glóbulos rojos que ha producido la humanidad desde que apareció nuestra especie, podríamos formar una cadena capaz de atravesar nuestra galaxia de extremo a extremo. ¡Toda la Vía Láctea! Y mientras estabas viendo este video, tu propio cuerpo acaba de fabricar alrededor de 120 millones de nuevos glóbulos rojos. Tu cuerpo es mucho más impresionante de lo que imaginas.";
const run=async(cmd,args,timeout=180000)=>(await promisify(execFile)(cmd,args,{timeout,maxBuffer:1024*1024})).stdout;
const dur=async f=>Number((await run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",f])).trim());
function speech(s){return s.replace("120","ciento veinte")}
function stamp(t){let n=Math.round(t*100);return Math.floor(n/360000)+":"+String(Math.floor(n/6000)%60).padStart(2,"0")+":"+String(Math.floor(n/100)%60).padStart(2,"0")+"."+String(n%100).padStart(2,"0")}
function groups(s){const w=s.split(/\s+/),n=Math.ceil(w.length/7);return Array.from({length:n},(_,i)=>w.slice(Math.round(i*w.length/n),Math.round((i+1)*w.length/n)).join(" "))}
const assHeader="[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Caption,DejaVu Sans,38,&H00FFFFFF,&H00FFFFFF,&H00473D26,&H00000000,-1,0,0,0,100,100,0,0,1,3,0,2,50,50,125,1\nStyle: Note,DejaVu Sans,23,&H003D4E34,&H00FFFFFF,&H00F3F3E3,&H00000000,-1,0,0,0,100,100,0,0,1,2,0,8,40,40,38,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
function validate(){if(SHOTS.map(s=>s[1]).join(" ")!==EXACT)throw Error("Exact script mismatch");for(const [key,s]of SHOTS){if(groups(s).join(" ")!==s)throw Error("Subtitle mismatch");for(let j=0;j<=16;j++){const a=frame(key,j/16);if(/NaN|Infinity|undefined|<text\b/.test(a))throw Error("Invalid frame "+key);}}}
export async function runBloodCinema({tryCommercialSlot,releaseCommercialSlot}){
 if(process.env.VMV_BLOOD_CINEMA!==VERSION)return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");if(!pair)throw Error("Private storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}}),table=()=>sb.from("influencer_narrative_v1");
 const claim=await table().update({state:"working",reserved_micros:0,actual_micros:0,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","queued").select("id");if(claim.error)throw Error("Claim failed");if(claim.data?.length!==1)return;
 let dir,locked=false;
 async function save(fields){const r=await table().update({...fields,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("State write failed")}
 try{
 validate();await save({plan:{phase:"voice",total:SHOTS.length}});const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000))}
 dir=await mkdtemp(path.join(tmpdir(),"vmv-blood-"));sharp.concurrency(1);sharp.cache(false);
 const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview"),model=path.join(modelDir,"es_ES-sharvard-medium.onnx");await mkdir(modelDir,{recursive:true});try{await stat(model);await stat(model+".json")}catch{await run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000)}
 const audio=[],plans=[],cues=[];let clock=0;
 // Each clause is synthesized in full; numeric formatting is expanded only for speech.
 for(let i=0;i<SHOTS.length;i++){const [key,words]=SHOTS[i],raw=path.join(dir,i+"-raw.wav"),wav=path.join(dir,i+".wav");
  await run(python,["-m","piper_tts","-m",model,"-f",raw,"--speaker","0","--",speech(words)],60000);
  const d=await dur(raw);if(!Number.isFinite(d)||d<.25||d>12)throw Error("Invalid speech "+i);const count=Math.ceil((d+.08)*FPS),total=count/FPS;
  await run("ffmpeg",["-y","-v","error","-i",raw,"-af","apad","-t",String(total),"-ar","24000","-ac","1","-c:a","pcm_s16le",wav]);audio.push(wav);
  const gs=groups(words),wordCount=words.split(/\s+/).length;let k=0;for(const g of gs){const next=k+g.split(/\s+/).length;cues.push({start:clock+d*k/wordCount,end:clock+(next===wordCount?total:d*next/wordCount),text:g});k=next}
  plans.push({key,count,duration:total,start:clock});clock+=total;
 }
 if(cues.map(x=>x.text).join(" ")!==EXACT)throw Error("Subtitle integrity");
 await save({plan:{phase:"render",completed:0,total:SHOTS.length,shots:plans.map((x,i)=>({key:x.key,duration:x.duration,text:SHOTS[i][1]})),duration:clock,voice:"piper-preview"}});
 const list=path.join(dir,"audio.txt"),audioFile=path.join(dir,"all.wav"),ass=path.join(dir,"captions.ass"),out=path.join(dir,"final.mp4");
 await writeFile(list,audio.map(f=>"file '"+f+"'").join("\n"));await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",list,"-c","copy",audioFile]);
 await writeFile(ass,assHeader+cues.map(c=>"Dialogue: 0,"+stamp(c.start)+","+stamp(c.end)+",Caption,,0,0,0,,"+c.text).join("\n"));
 const proc=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s","720x1280","-r",String(FPS),"-i","pipe:0","-i",audioFile,"-map","0:v","-map","1:a","-vf","ass="+ass,"-c:v","libx264","-preset","veryfast","-crf","21","-threads","2","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-ar","44100","-af","highpass=f=70,alimiter=limit=0.92,apad","-t",String(clock),"-movflags","+faststart",out],{stdio:["pipe","ignore","pipe"]});
 let stderr="";proc.stderr.on("data",b=>{stderr=(stderr+b).slice(-500)});proc.stdin.on("error",()=>{});const done=once(proc,"close"),timer=setTimeout(()=>proc.kill("SIGKILL"),900000);
 let cutCount=0,maxShot=0;
 // A shot can span multiple narration clauses; its camera and action use one continuous clock.
 const timeline=[];for(let i=0;i<plans.length;i++){const p=plans[i],last=timeline.at(-1);if(last&&last.key===p.key){last.indices.push(i);last.count+=p.count;}else timeline.push({key:p.key,indices:[i],count:p.count});}
 try{
  for(const shot of timeline){cutCount++;maxShot=Math.max(maxShot,shot.count/FPS);let offset=0;
   for(const i of shot.indices){const p=plans[i];for(let j=0;j<p.count;j++){if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped "+stderr);const t=(offset+j)/Math.max(1,shot.count-1),svg=frame(shot.key,t);if(/<text\b/.test(svg))throw Error("Unexpected in-scene text");const buf=await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();if(buf.length!==720*1280*3)throw Error("Frame size");if(!proc.stdin.write(buf))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped "+stderr)})]);}
    offset+=p.count;await save({plan:{phase:"render",completed:i+1,total:plans.length,duration:clock}});console.log("blood_cinema_shot_ready",i+1,plans.length,p.duration.toFixed(2));}
  }
  proc.stdin.end();await save({plan:{phase:"montage",completed:plans.length,total:plans.length,duration:clock}});if((await done)[0]!==0)throw Error("Encoding failed "+stderr);
 }finally{clearTimeout(timer);if(proc.exitCode===null)proc.kill();}
 await save({plan:{phase:"verify",completed:plans.length,total:plans.length,duration:clock}});const d=await dur(out),streams=JSON.parse(await run("ffprobe",["-v","error","-show_streams","-of","json",out])).streams,v=streams.find(x=>x.codec_type==="video"),a=streams.find(x=>x.codec_type==="audio");if(!v||!a||v.width!==720||v.height!==1280||Math.abs(d-clock)>.15||Math.abs(Number(v.duration)-Number(a.duration))>.2)throw Error("Final audiovisual validation");
 const bytes=await readFile(out);if(bytes.length<10000||bytes.length>50000000)throw Error("File size");
 const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex"),media=sb.storage.from("vmv-viral-media");const up=await media.upload(id+".mp4",bytes,{contentType:"video/mp4",upsert:false});if(up.error)throw Error("Upload failed");
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"Toda la sangre de la humanidad",p_caption:"Guion original íntegro. Cámara subpíxel a 30 fps, zoom suave y seguimiento de glóbulos rojos y escalas microscópicas y galácticas, sin textos gráficos fuera de subtítulos. Las comparaciones son estimaciones hipotéticas no verificadas. Revisión privada.",p_metadata:{category:"VMV Narrative Lab",duration:d,width:720,height:1280,voiceProvider:"piper-preview",voiceModel:"es_ES-sharvard-medium",exactScript:EXACT,shotCount:cutCount,maxShotDuration:maxShot,cameraEngine:"subpixel-quintic-v1",fps:FPS,captionTiming:"phrase-duration-weighted",engineVersion:VERSION,requiresHumanReview:true,gptPlanDraft:{excluded:true},costEstimateMicros:0},p_download_key:randomUUID()+randomUUID()});if(reg.error)throw Error("Register failed");if(reg.data.duplicate)await media.remove([id+".mp4"]);await save({state:"review",video_id:reg.data.id,plan:{phase:"ready",completed:plans.length,total:plans.length,duration:d,shotCount:cutCount,maxShotDuration:maxShot,voice:"piper-preview",narrationIntegrity:true}});console.log("blood_cinema_ready",reg.data.id,d.toFixed(2),cutCount);
 }catch(e){console.error("blood_cinema_failed",String(e.message).slice(0,220));try{await save({state:"failed",failure:String(e.message).slice(0,200)})}catch{}}finally{if(locked)releaseCommercialSlot();if(dir)await rm(dir,{recursive:true,force:true});}
}
if(process.argv.includes("--self-test")){validate();console.log("Blood cinematic validation passed",SHOTS.length)}
