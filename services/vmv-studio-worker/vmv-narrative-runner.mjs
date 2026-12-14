import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {spawn,execFileSync} from "node:child_process";
import {once} from "node:events";
import {mkdtemp,readFile,writeFile,rm,mkdir,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import sharp from "sharp";
import {compile,ACTIONS,EVIDENCE,BODIES,COLORS,CAMERAS} from "./vmv-narrative-contract.mjs";
import {narrativeFrame} from "./vmv-narrative-renderer.mjs";
const ID=process.env.VMV_NARRATIVE_PILOT,REVISION=ID==="hair-journey-002",CAP=REVISION?0:50000,MAX=3600,FPS=24,WIDTH=720,HEIGHT=1280;
const str={type:"string"},en=values=>({type:"string",enum:values}),obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const schema=obj({title:str,scenes:{type:"array",items:obj({action:en(Object.keys(ACTIONS)),location:en([...new Set(Object.values(ACTIONS).flatMap(a=>a.locations))]),body:en(BODIES),color:en(COLORS),camera:en(CAMERAS),narration:str})}});
const instructions="You are the director of a Spanish educational short. Create a compelling original 110–190 spoken word narrative answering where discarded barbershop hair goes, starting with a strong question and ending with an interesting alternative. Follow the actual catalog state transitions, no invented capabilities. Use 9–12 scenes and 7–42 words in each. Show one plausible municipal waste route, not universal. Mention possible transfer station, compaction and cover, resistant keratin and slow variable degradation; no invented duration or numerical claims. Alternative use means SEPARATELY collected hair, not material recovered from the landfill. Use only given evidence. Same adult barber appearance across shop scenes. Pick framing and appropriate locations for each action. Make narration natural, not lists. Do not describe exact scientific mechanisms beyond provided evidence. Output schema only.";
const run=(cmd,args,timeout=120000)=>execFileSync(cmd,args,{timeout,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]});
const duration=f=>Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",f]).toString().trim());
function captionAt(text,t,total){const words=text.split(/\s+/),k=Math.floor(Math.min(.999,t/total)*words.length),start=Math.floor(k/7)*7;return words.slice(start,start+7).join(" ");}
let voiceProvider="espeak-ng",voiceModel=null;
async function prepareVoice(){
 const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview"),model=path.join(modelDir,"es_ES-sharvard-medium.onnx");
 try{await mkdir(modelDir,{recursive:true});try{await stat(model);await stat(model+".json");}catch{run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000);}voiceModel=model;voiceProvider="piper-preview";}catch{console.log("narrative_neural_voice_unavailable");}
}
async function renderScene(s,dir){
 const voice=path.join(dir,s.index+".wav"),mp4=path.join(dir,s.index+".mp4");
 // Free offline voice. No external media API.
 if(voiceModel)run("/opt/vmv-tts/bin/python",["-m","piper_tts","-m",voiceModel,"-f",voice,"--speaker","0","--",s.narration],60000);else run("espeak-ng",["-v","es","-s","154","-w",voice,"--",s.narration]);
 const d=duration(voice);if(!Number.isFinite(d)||d<1||d>24)throw Error("Narration duration");
 const frames=Math.ceil((d+.35)*FPS),total=frames/FPS;
 const proc=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",WIDTH+"x"+HEIGHT,"-r",String(FPS),"-i","pipe:0","-i",voice,"-map","0:v","-map","1:a","-c:v","libx264","-preset","veryfast","-crf","22","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-ar","44100","-ac","1","-af","apad","-t",String(total),"-movflags","+faststart",mp4],{stdio:["pipe","ignore","pipe"]});
 let err="";proc.stderr.on("data",b=>{err=(err+b).slice(-500)});proc.stdin.on("error",()=>{});const done=once(proc,"close"),timer=setTimeout(()=>proc.kill("SIGKILL"),180000);
 try{for(let i=0;i<frames;i++){if(proc.exitCode!==null||proc.stdin.destroyed)throw Error("Encoder stopped");const t=i/FPS,raw=await sharp(Buffer.from(narrativeFrame(s,Math.min(1,t/total),captionAt(s.narration,t,d)))).removeAlpha().raw().toBuffer();if(!proc.stdin.write(raw))await Promise.race([once(proc.stdin,"drain"),done.then(()=>{throw Error("Encoder stopped")})]);}proc.stdin.end();if((await done)[0]!==0)throw Error(err);}finally{clearTimeout(timer);if(proc.exitCode===null)proc.kill();}
 return mp4;
}
export async function runNarrativePilot({tryCommercialSlot,releaseCommercialSlot}){
 if(!["hair-journey-001","hair-journey-002"].includes(ID)||(!REVISION&&!process.env.OPENAI_API_KEY))return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
 if(!pair)throw Error("Narrative storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}}),table=()=>sb.from("influencer_narrative_v1");
 const claim=await table().update({state:"working",reserved_micros:CAP}).eq("id",ID).eq("state","queued").select("id");if(claim.error)throw Error("Claim failed");if(claim.data?.length!==1)return;
 let locked=false,dir,actual=0;
 async function save(x){const r=await table().update({...x,updated_at:new Date().toISOString()}).eq("id",ID).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("State write failed");}
 try{
  // Preserve the agent-authored original plan, not a handcrafted replacement.
  // A visual revision needs zero additional text-model calls.
  let compiled=null,sourceVideoId=null;
  if(REVISION){
    const prior=await table().select("plan,video_id").eq("id","hair-journey-001").eq("state","review").single();
    if(prior.error||!prior.data?.plan)throw Error("Original agent plan unavailable");
    sourceVideoId=prior.data.video_id;
    compiled=compile({title:prior.data.plan.title+" — V2",scenes:prior.data.plan.scenes});
    await save({plan:compiled,actual_micros:0});
  }else{
  let reserved=0,reason="";
  for(let i=0;i<2;i++){
   const body=JSON.stringify({model:"gpt-6.1-terra",store:false,service_tier:"default",max_output_tokens:MAX,instructions,input:JSON.stringify({actions:ACTIONS,evidence:EVIDENCE,previousValidationError:reason}),text:{format:{type:"json_schema",name:"narrative",schema,strict:true}}});
   const upper=Buffer.byteLength(body)+1024+MAX*5;if(reserved+upper>CAP)throw Error("Narrative budget exhausted");reserved+=upper;
   const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{authorization:"Bearer "+process.env.OPENAI_API_KEY,"content-type":"application/json"},body,signal:AbortSignal.timeout(90000)});if(!r.ok)throw Error("OpenAI HTTP "+r.status);
   const o=await r.json(),u=o.usage;if(!Number.isSafeInteger(u?.input_tokens)||!Number.isSafeInteger(u?.output_tokens)||u.input_tokens<0||u.output_tokens<0)throw Error("Usage unavailable");const charge=u.input_tokens+5*u.output_tokens;actual+=charge;await save({actual_micros:actual});if(charge>upper||actual>CAP||o.status!=="completed")throw Error("Budget or completion guard");
   try{const p=JSON.parse((o.output||[]).flatMap(x=>x.content||[]).filter(x=>x.type==="output_text").map(x=>x.text).join(""));compiled=compile(p);break;}catch(e){reason=String(e.message).slice(0,160);}
  }
  if(!compiled)throw Error("No valid director plan: "+reason);await save({plan:compiled});

  }
  // Validate all frames at sample points before spending CPU on the MP4.
  for(const s of compiled.scenes)for(let i=0;i<=24;i++)if(/NaN|Infinity|undefined/.test(narrativeFrame(s,i/24,"Prueba")))throw Error("Frame invalid");
  const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Engine occupied");await new Promise(r=>setTimeout(r,2000));}
  sharp.concurrency(1);sharp.cache(false);dir=await mkdtemp(path.join(tmpdir(),"vmv-narrative-"));
  await prepareVoice();const clips=[];for(const s of compiled.scenes){clips.push(await renderScene(s,dir));console.log("narrative_scene_ready",s.index,s.action);}
  await writeFile(path.join(dir,"list.txt"),clips.map(f=>"file '"+f+"'").join("\n"));
  const output=path.join(dir,"video.mp4");run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",path.join(dir,"list.txt"),"-c","copy","-movflags","+faststart",output]);
  const d=duration(output);if(!Number.isFinite(d)||d<35||d>110)throw Error("Unexpected narrative length");
  const bytes=await readFile(output);if(bytes.length<10000||bytes.length>50000000)throw Error("Invalid file");
  const id=randomUUID(),sha=createHash("sha256").update(bytes).digest("hex"),media=sb.storage.from("vmv-viral-media");const up=await media.upload(id+".mp4",bytes,{contentType:"video/mp4",upsert:false});if(up.error)throw Error("Upload failed");
  const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:compiled.title,p_caption:"V2 del mismo guion creado por el agente. Motor visual mejorado, voz local y animación HD. Revisión privada.",p_metadata:{category:"VMV Narrative Lab",duration:d,width:WIDTH,height:HEIGHT,provider:"local-cpu",voiceProvider,sourceVideoId,engineVersion:"narrative-v2",requiresHumanReview:true,preview:true,gptPlanDraft:{excluded:true},narrativeId:ID,source:compiled.source,sceneActions:compiled.scenes.map(s=>s.action),director:"gpt-6.1-terra",costEstimateMicros:actual},p_download_key:randomUUID()+randomUUID()});
  if(reg.error)throw Error("Register failed");if(reg.data.duplicate)await media.remove([id+".mp4"]);await save({state:"review",video_id:reg.data.id});console.log("narrative_pilot_ready");
 }catch(e){try{await save({state:"failed",failure:String(e.message).slice(0,200)});}catch{}console.error("narrative_pilot_failed",String(e.message).slice(0,160));}finally{if(locked)releaseCommercialSlot();if(dir)await rm(dir,{recursive:true,force:true});}
}
