import {createClient} from "@supabase/supabase-js";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,writeFile,readFile,mkdir,stat,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {randomUUID,createHash} from "node:crypto";
import path from "node:path";
const exec=promisify(execFile);
const SOURCE="ee8c39df-4c81-42e6-8122-47bc50850b8d",VERSION="cabello-oceanos-neural-001";
const SCRIPT=[
 [7.208333,["¿Sabías que el cabello que tiramos a la basura podría ayudar a salvar nuestros océanos?"]],
 [7.125011,["Cada vez que vas a la barbería, el pelo que cae al suelo puede terminar en un vertedero."]],
 [10.333333,["La queratina, una proteína muy resistente, hace que se descomponga lentamente.","Puede tardar años, dependiendo de las condiciones."]],
 [9.958333,["Pero hay otro destino.","Matter of Trust recoge cabello de las barberías y lo convierte en almohadillas para capturar aceites."]],
 [10.875011,["En experimentos, un kilo de cabello retuvo hasta nueve kilos de aceite.","Con petróleo crudo, el máximo fue de ocho coma uno."]],
 [8.875011,["Imagina que recuperáramos ochocientas toneladas de cabello en un solo día.","¿Cuánto petróleo podría retener?"]],
 [14.5,["En condiciones ideales de laboratorio, hasta seis mil cuatrocientas ochenta toneladas de crudo.","En 2025, los derrames de buques tanque sumaron unas cuatro mil toneladas."]],
 [10.5,["¡Un solo día hipotético de cabello frente a un año de derrames!","En el mar, la recuperación real sería mucho más compleja."]],
 [10,["Y hay más.","El cabello contiene aproximadamente un dieciséis por ciento de nitrógeno, un nutriente esencial para las plantas."]],
 [14.5,["Con ochocientas toneladas de cabello limpio, podrían tratarse unas doscientas cuarenta mil toneladas de suelo,","siguiendo una proporción investigada de cero coma treinta y tres por ciento."]],
 [8.125011,["¿Te imaginas?","Lo que hoy barremos podría ayudar a proteger nuestros océanos y nutrir nuestros cultivos."]],
 [7.75,["Quizás el cabello no sea basura, sino un recurso que todavía no hemos aprendido a aprovechar."]]
];
const run=async(cmd,args,timeout=180000)=>(await exec(cmd,args,{timeout,maxBuffer:1024*1024})).stdout;
const duration=async f=>Number((await run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",f])).trim());
const esc=s=>s.replace(/\\/g,"\\\\").replace(/[{}]/g,"").replace(/\n/g," ");
function stamp(t){const n=Math.round(t*100),h=Math.floor(n/360000),m=Math.floor(n/6000)%60,s=Math.floor(n/100)%60,c=n%100;return h+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+"."+String(c).padStart(2,"0")}
function groups(phrase){const words=phrase.split(/\s+/),out=[];for(let i=0;i<words.length;){const left=words.length-i,n=left<=9?left:left<=12?Math.ceil(left/2):7;out.push(words.slice(i,i+n).join(" "));i+=n}if(out.join(" ")!==phrase)throw Error("Subtitle text integrity");return out}
function subtitles(cues){return "[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Caption,DejaVu Sans,35,&H00E7F6FF,&H00FFFFFF,&H00102020,&H00000000,-1,0,0,0,100,100,0,0,1,1,0,2,60,60,120,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n"+cues.map(c=>"Dialogue: 0,"+stamp(c.start)+","+stamp(c.end)+",Caption,,0,0,0,,"+esc(c.text)).join("\n")+"\n"}
export function validateScript(){if(SCRIPT.length!==12)throw Error("Expected twelve scenes");const combined=SCRIPT.flatMap(s=>s[1]).join(" ");if(!combined.startsWith("¿Sabías")||!combined.includes("Matter of Trust recoge")||!combined.includes("¿Te imaginas?")||!combined.endsWith("aprendido a aprovechar."))throw Error("Missing required narration");for(const [,phrases]of SCRIPT)for(const phrase of phrases)if(groups(phrase).join(" ")!==phrase)throw Error("Invalid script");return combined}
export async function runDocumentaryVoiceRevision({tryCommercialSlot,releaseCommercialSlot}){
 if(process.env.VMV_DOCUMENTARY_VOICE_REVISION!==VERSION)return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");if(!pair)throw Error("Storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}}),media=sb.storage.from("vmv-viral-media");
 // Existing private bucket, immutable one-shot claim prevents duplicate work on restart.
 const table=()=>sb.from("influencer_narrative_v1");
 const claim=await table().update({state:"working",reserved_micros:0,actual_micros:0,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","queued").select("id");
 if(claim.error)throw Error("Job claim failed");if(claim.data?.length!==1)return;
 async function save(fields){const r=await table().update({...fields,updated_at:new Date().toISOString()}).eq("id",VERSION).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("Job state update failed")}
 let locked=false,dir;
 try{
  const script=validateScript();const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000))}
  dir=await mkdtemp(path.join(tmpdir(),"vmv-doc-voice-"));const source=path.join(dir,"source.mp4");const data=await media.download(SOURCE+".mp4");if(data.error||!data.data)throw Error("Source download failed");await writeFile(source,Buffer.from(await data.data.arrayBuffer()));const sourceDuration=await duration(source),expected=SCRIPT.reduce((a,s)=>a+s[0],0);if(Math.abs(sourceDuration-expected)>.15)throw Error("Source scene timing mismatch");
  const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview"),model=path.join(modelDir,"es_ES-sharvard-medium.onnx");await mkdir(modelDir,{recursive:true});try{await stat(model);await stat(model+".json")}catch{await run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000)}
  const conf=JSON.parse(await readFile(model+".json","utf8"));if(!conf.num_speakers)throw Error("Neural voice configuration unavailable");
  const clips=[],allCues=[];let sourceStart=0,videoClock=0,spoken=[];
  for(let i=0;i<SCRIPT.length;i++){
   const [oldDuration,phrases]=SCRIPT[i],parts=[],cues=[];let clock=0;
   for(let j=0;j<phrases.length;j++){
    const phrase=phrases[j],wav=path.join(dir,i+"-"+j+"-raw.wav"),part=path.join(dir,i+"-"+j+".wav"),gap=j===phrases.length-1?.28:.14;
    // Whole clauses, one neural voice. No eSpeak fallback and no pitch manipulation.
    await run(python,["-m","piper_tts","-m",model,"-f",wav,"--speaker","0","--",phrase],60000);
    const d=await duration(wav);if(!Number.isFinite(d)||d<.25||d>35)throw Error("Invalid neural speech duration");
    await run("ffmpeg",["-y","-v","error","-i",wav,"-af","apad=pad_dur="+gap,"-ar","24000","-ac","1","-c:a","pcm_s16le",part]);
    const pd=await duration(part);parts.push(part);const g=groups(phrase),count=phrase.split(/\s+/).length;let prior=0;
    for(let k=0;k<g.length;k++){const next=prior+g[k].split(/\s+/).length;cues.push({start:clock+d*prior/count,end:clock+(k===g.length-1?pd:d*next/count),text:g[k]});prior=next}
    spoken.push(phrase);clock+=pd;
   }
   const audioList=path.join(dir,i+"-audio.txt"),audio=path.join(dir,i+".wav"),ass=path.join(dir,i+".ass"),clip=path.join(dir,i+".mp4");
   await writeFile(audioList,parts.map(p=>"file '"+p+"'").join("\n"));await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",audioList,"-c","copy",audio]);const aud=await duration(audio),total=Math.ceil(aud*24)/24;
   if(aud<=1||Math.abs(aud-clock)>.06||total/oldDuration<.5||total/oldDuration>1.8)throw Error("Scene duration outside safe retiming envelope "+i);
   await writeFile(ass,subtitles(cues));
   const vf="setpts=(PTS-STARTPTS)*"+(total/oldDuration).toFixed(9)+",fps=24,drawbox=x=27:y=1037:w=666:h=157:color=0x102e32:t=fill,ass="+ass+",tpad=stop_mode=clone:stop_duration=0.12";
   await run("ffmpeg",["-y","-v","error","-ss",sourceStart.toFixed(6),"-t",oldDuration.toFixed(6),"-i",source,"-i",audio,"-map","0:v:0","-map","1:a:0","-vf",vf,"-af","highpass=f=70,acompressor=threshold=-20dB:ratio=2:attack=12:release=150,alimiter=limit=0.9,apad","-c:v","libx264","-preset","veryfast","-crf","19","-threads","2","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-ar","44100","-ac","1","-t",String(total),"-movflags","+faststart",clip]);
   const cd=await duration(clip);if(Math.abs(cd-total)>.10)throw Error("Scene mux mismatch "+i);
   clips.push(clip);allCues.push(...cues.map(c=>({start:videoClock+c.start,end:videoClock+c.end,text:c.text})));videoClock+=cd;sourceStart+=oldDuration;console.log("documentary_neural_scene_ready",i+1,12,cd.toFixed(2));
  }
  if(spoken.join(" ")!==script||allCues.map(c=>c.text).join(" ")!==script)throw Error("Narration integrity check failed");
  const list=path.join(dir,"concat.txt"),out=path.join(dir,"final.mp4");await writeFile(list,clips.map(f=>"file '"+f+"'").join("\n"));await run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",list,"-c","copy","-movflags","+faststart",out]);const d=await duration(out);
  const streams=JSON.parse(await run("ffprobe",["-v","error","-show_streams","-of","json",out])).streams;const video=streams.find(s=>s.codec_type==="video"),audio=streams.find(s=>s.codec_type==="audio");if(!video||!audio||video.width!==720||video.height!==1280||Math.abs(d-videoClock)>.5||Math.abs(Number(video.duration)-Number(audio.duration))>.4)throw Error("Final audiovisual validation failed");
  const bytes=await readFile(out);if(bytes.length<10000||bytes.length>50000000)throw Error("Unexpected final size");
  const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex"),up=await media.upload(id+".mp4",bytes,{contentType:"video/mp4",upsert:false});if(up.error)throw Error("Final upload failed");
  const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"¿Puede nuestro cabello salvar los océanos? — Voz neuronal",p_caption:"Revisión privada del minidocumental: las doce escenas originales, narración nueva con Piper, subtítulos reconstruidos y cifras hipotéticas identificadas. No aprobado para publicar.",p_metadata:{category:"VMV Narrative Lab",source:"chatgpt",sourceVideoId:SOURCE,duration:d,width:720,height:1280,voiceProvider:"piper-preview",voiceModel:"es_ES-sharvard-medium",narrationIntegrity:true,captionTiming:"phrase-duration-weighted",sceneCount:12,engineVersion:VERSION,requiresHumanReview:true,preview:true,gptPlanDraft:{excluded:true},costEstimateMicros:0},p_download_key:randomUUID()+randomUUID()});
  if(reg.error)throw Error("Final registration failed");if(reg.data.duplicate)await media.remove([id+".mp4"]);await save({state:"review",video_id:reg.data.id,plan:{duration:d,sceneCount:12,voice:"piper-preview",sourceVideoId:SOURCE,captionCount:allCues.length,narrationIntegrity:true}});console.log("documentary_neural_ready",reg.data.id,d.toFixed(2));
 }catch(e){console.error("documentary_neural_failed",String(e.message).slice(0,300));await save({state:"failed",failure:String(e.message).slice(0,200)});}finally{if(locked)releaseCommercialSlot();if(dir)await rm(dir,{recursive:true,force:true})}
}
if(process.argv.includes("--self-test")){validateScript();console.log("documentary script integrity passed",SCRIPT.length)}
