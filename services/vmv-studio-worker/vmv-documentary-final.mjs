import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawn,execFile} from "node:child_process";
import {once} from "node:events";
import {promisify} from "node:util";
import {mkdtemp,readFile,writeFile,mkdir,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import sharp from "sharp";
import {frame} from "./vmv-documentary-fullscreen.mjs";
const VERSION="cabello-final-001",FPS=24;
const SHOTS=[
 ["ocean:1","¿Sabías que el cabello que tiramos a la basura"],
 ["ocean:0","podría ayudar a salvar nuestros océanos?"],
 ["cut:0","Cada vez que vas a la barbería,"],
 ["cut:1","tu cabello suele terminar"],
 ["sweep:2","enterrado en un vertedero."],
 ["collect:0","Y como está compuesto principalmente de queratina,"],
 ["transport:2","una proteína muy resistente,"],
 ["unload:0","puede tardar años en descomponerse."],
 ["fiber:0","En condiciones favorables del suelo,"],
 ["compact:2","aproximadamente uno o dos años."],
 ["bag:2","Pero existe un destino mucho más increíble."],
 ["work:0","Organizaciones como Matter of Trust recolectan cabello de las barberías"],
 ["work:1","para fabricar almohadillas capaces de capturar petróleo."],
 ["lab:0","¡Un solo kilogramo de cabello ha logrado retener"],
 ["lab:1","hasta nueve kilogramos de aceite en experimentos!"],
 ["globe:0","Se estima que la humanidad desecha"],
 ["collect:1","más de 800 toneladas de cabello diariamente."],
 ["lab:1","En condiciones ideales de laboratorio,"],
 ["work:1","el cabello desechado en un solo día"],
 ["ocean:1","podría retener una cantidad equivalente"],
 ["ocean:0","a todo el petróleo derramado por buques petroleros durante 2025."],
 ["compare:0","¡Un solo día de cabello contra un año de derrames!"],
 ["field:0","Pero eso no es todo."],
 ["fiber:0","El cabello contiene aproximadamente un 16 % de nitrógeno,"],
 ["field:1","un nutriente fundamental para las plantas."],
 ["field:0","Con el cabello desechado en un solo día,"],
 ["field:1","podríamos enriquecer cerca de 250.000 toneladas de tierra,"],
 ["field:0","siguiendo las proporciones utilizadas en investigaciones agrícolas."],
 ["ocean:1","¿Te imaginas?"],
 ["sweep:1","Lo que hoy estamos barriendo de las barberías"],
 ["ocean:0","mañana podría ayudar a limpiar nuestros océanos"],
 ["field:0","y alimentar nuestros cultivos."],
 ["work:1","Quizás el cabello no sea basura,"],
 ["end:0","sino un recurso que todavía no hemos aprendido a aprovechar."]
];
const EXACT="¿Sabías que el cabello que tiramos a la basura podría ayudar a salvar nuestros océanos? Cada vez que vas a la barbería, tu cabello suele terminar enterrado en un vertedero. Y como está compuesto principalmente de queratina, una proteína muy resistente, puede tardar años en descomponerse. En condiciones favorables del suelo, aproximadamente uno o dos años. Pero existe un destino mucho más increíble. Organizaciones como Matter of Trust recolectan cabello de las barberías para fabricar almohadillas capaces de capturar petróleo. ¡Un solo kilogramo de cabello ha logrado retener hasta nueve kilogramos de aceite en experimentos! Se estima que la humanidad desecha más de 800 toneladas de cabello diariamente. En condiciones ideales de laboratorio, el cabello desechado en un solo día podría retener una cantidad equivalente a todo el petróleo derramado por buques petroleros durante 2025. ¡Un solo día de cabello contra un año de derrames! Pero eso no es todo. El cabello contiene aproximadamente un 16 % de nitrógeno, un nutriente fundamental para las plantas. Con el cabello desechado en un solo día, podríamos enriquecer cerca de 250.000 toneladas de tierra, siguiendo las proporciones utilizadas en investigaciones agrícolas. ¿Te imaginas? Lo que hoy estamos barriendo de las barberías mañana podría ayudar a limpiar nuestros océanos y alimentar nuestros cultivos. Quizás el cabello no sea basura, sino un recurso que todavía no hemos aprendido a aprovechar.";
const run=async(cmd,args,timeout=180000)=>(await promisify(execFile)(cmd,args,{timeout,maxBuffer:1024*1024})).stdout;
const dur=async f=>Number((await run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",f])).trim());
function speech(s){return s.replace("250.000","doscientas cincuenta mil").replace("800","ochocientas").replace("2025","dos mil veinticinco").replace("16 %","dieciséis por ciento")}
function stamp(t){let n=Math.round(t*100);return Math.floor(n/360000)+":"+String(Math.floor(n/6000)%60).padStart(2,"0")+":"+String(Math.floor(n/100)%60).padStart(2,"0")+"."+String(n%100).padStart(2,"0")}
function groups(s){const w=s.split(/\s+/),n=Math.ceil(w.length/7);return Array.from({length:n},(_,i)=>w.slice(Math.round(i*w.length/n),Math.round((i+1)*w.length/n)).join(" "))}
const assHeader="[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Caption,DejaVu Sans,38,&H00FFFFFF,&H00FFFFFF,&H00473D26,&H00000000,-1,0,0,0,100,100,0,0,1,3,0,2,50,50,125,1\nStyle: Note,DejaVu Sans,23,&H003D4E34,&H00FFFFFF,&H00F3F3E3,&H00000000,-1,0,0,0,100,100,0,0,1,2,0,8,40,40,38,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
function validate(){if(SHOTS.map(s=>s[1]).join(" ")!==EXACT)throw Error("Exact script mismatch");for(const [key,s]of SHOTS){if(groups(s).join(" ")!==s)throw Error("Subtitle mismatch");for(let j=0;j<=16;j++){const a=frame(key,j/16);if(/NaN|Infinity|undefined/.test(a))throw Error("Invalid frame "+key);}}}
export async function runFinalDocumentary({tryCommercialSlot,releaseCommercialSlot}){
 if(process.env.VMV_DOCUMENTARY_FINAL!==VERSION)return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");if(!pair)throw Error("Private storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}}),table=()=>sb.from("influencer_narrative_v1");
 const claim=await table().update({state:"working",reserved_micros:0,actual_micros:0,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","queued").select("id");if(claim.error)throw Error("Claim failed");if(claim.data?.length!==1)return;
 let dir,locked=false;
 async function save(fields){const r=await table().update({...fields,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("State write failed")}
 try{
 validate();const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000))}
 dir=await mkdtemp(path.join(tmpdir(),"vmv-final-doc-"));sharp.concurrency(1);sharp.cache(false);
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
 await save({plan:{phase:"render",shots:plans.map((x,i)=>({key:x.key,duration:x.duration,text:SHOTS[i][1]})),duration:clock,voice:"piper-preview"}});
 const list=path.join(dir,"audio.txt"),audioFile=path.join(dir,"all.wav"),ass=path.join(dir,"captions.ass"),out=path.join(dir,"final.mp4");
 await writeFile(list,audio.map(f=>"file '"+f+"'").join("\n"));await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",list,"-c","copy",audioFile]);
 const notes=[{a:15,b:16,text:"Estimación mundial sin fuente confirmada"},{a:17,b:21,text:"Comparación teórica, no eficacia real"},{a:25,b:27,text:"Extrapolación teórica, no resultado comprobado"}];
 await writeFile(ass,assHeader+cues.map(c=>"Dialogue: 0,"+stamp(c.start)+","+stamp(c.end)+",Caption,,0,0,0,,"+c.text).concat(notes.map(n=>"Dialogue: 1,"+stamp(plans[n.a].start)+","+stamp(plans[n.b].start+plans[n.b].duration)+",Note,,0,0,0,,"+n.text)).join("\n"));
 const proc=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s","720x1280","-r",String(FPS),"-i","pipe:0","-i",audioFile,"-map","0:v","-map","1:a","-vf","ass="+ass,"-c:v","libx264","-preset","veryfast","-crf","21","-threads","2","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-ar","44100","-af","highpass=f=70,alimiter=limit=0.92,apad","-t",String(clock),"-movflags","+faststart",out],{stdio:["pipe","ignore","pipe"]});
 let stderr="";proc.stderr.on("data",b=>{stderr=(stderr+b).slice(-500)});proc.stdin.on("error",()=>{});const done=once(proc,"close"),timer=setTimeout(()=>proc.kill("SIGKILL"),900000);
 let cutCount=0,maxShot=0;
 try{for(let i=0;i<plans.length;i++){const p=plans[i],segments=Math.ceil(p.duration/3.9);for(let seg=0;seg<segments;seg++){const a=Math.round(seg*p.count/segments),b=Math.round((seg+1)*p.count/segments);maxShot=Math.max(maxShot,(b-a)/FPS);cutCount++;for(let j=a;j<b;j++){if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped "+stderr);let key=p.key;const base=key.split(":")[0];if(seg%2===1){if(["cut","sweep","bag","collect","transport","unload","compact"].includes(base))key=base+":1";else if(["work","lab","field","ocean"].includes(base))key=base+":"+(key.endsWith(":1")?0:1)}const t=j/Math.max(1,p.count-1);const buf=await sharp(Buffer.from(frame(key,t))).removeAlpha().raw().toBuffer();if(buf.length!==720*1280*3)throw Error("Frame size");if(!proc.stdin.write(buf))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped "+stderr)})]);}}console.log("documentary_final_shot_ready",i+1,plans.length,p.duration.toFixed(2));}proc.stdin.end();if((await done)[0]!==0)throw Error("Encoding failed "+stderr);}finally{clearTimeout(timer);if(proc.exitCode===null)proc.kill();}
 const d=await dur(out),streams=JSON.parse(await run("ffprobe",["-v","error","-show_streams","-of","json",out])).streams,v=streams.find(x=>x.codec_type==="video"),a=streams.find(x=>x.codec_type==="audio");if(!v||!a||v.width!==720||v.height!==1280||Math.abs(d-clock)>.15||Math.abs(Number(v.duration)-Number(a.duration))>.2)throw Error("Final audiovisual validation");
 const bytes=await readFile(out);if(bytes.length<10000||bytes.length>50000000)throw Error("File size");
 const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex"),media=sb.storage.from("vmv-viral-media");const up=await media.upload(id+".mp4",bytes,{contentType:"video/mp4",upsert:false});if(up.error)throw Error("Upload failed");
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"¿Puede nuestro cabello salvar los océanos? — Montaje final",p_caption:"Guion original íntegro, animación vertical luminosa, planos breves, personajes activos y narración neuronal Piper. Estimaciones y extrapolaciones identificadas visualmente. Revisión privada.",p_metadata:{category:"VMV Narrative Lab",duration:d,width:720,height:1280,voiceProvider:"piper-preview",voiceModel:"es_ES-sharvard-medium",exactScript:EXACT,shotCount:cutCount,maxShotDuration:maxShot,captionTiming:"phrase-duration-weighted",engineVersion:VERSION,requiresHumanReview:true,gptPlanDraft:{excluded:true},costEstimateMicros:0},p_download_key:randomUUID()+randomUUID()});if(reg.error)throw Error("Register failed");if(reg.data.duplicate)await media.remove([id+".mp4"]);await save({state:"review",video_id:reg.data.id,plan:{duration:d,shotCount:cutCount,maxShotDuration:maxShot,voice:"piper-preview",narrationIntegrity:true}});console.log("documentary_final_ready",reg.data.id,d.toFixed(2),cutCount);
 }catch(e){console.error("documentary_final_failed",String(e.message).slice(0,220));try{await save({state:"failed",failure:String(e.message).slice(0,200)})}catch{}}finally{if(locked)releaseCommercialSlot();if(dir)await rm(dir,{recursive:true,force:true});}
}
if(process.argv.includes("--self-test")){validate();console.log("Final documentary validation passed",SHOTS.length)}
