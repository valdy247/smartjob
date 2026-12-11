import {writeFile,readFile,stat} from "node:fs/promises";
import {checkpointKey} from "./directed-checkpoints.mjs";
import {parsePuzzle,renderPuzzleClips} from "./visual-puzzle.mjs";
import {createReadStream} from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
import {seedancePlan,animateSeedance,seedanceClipFilter,SEEDANCE_MODEL} from "./seedance-directed.mjs";
import {validateCinema,renderCinemaPilot} from "./cinema-pilot.mjs";
import {speechTimeline} from "./speech-timeline.mjs";
import {STORY_MARKER,validateSilentStory,renderSilentStory} from "./stickman-story.mjs";
import {validateVectorScene,renderVectorClip,FPS} from "./stickman-vector.mjs";

export const BRIAN_C="Czw3Dn181ypdrCOnPfif";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const directedId=value=>typeof value==="string"&&UUID.test(value);
const moves=["push","pull","pan-left","pan-right","still"];
function field(v,min,max){return typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max&&!/[\u0000-\u001f\u007f{}\\]/u.test(v);}
export function validateDirected(a){
 if(a?.visualMode==="cinema")return validateCinema(a);
 if(a?.storyBible===STORY_MARKER){if(!directedId(a.requestId))throw Error("UUID inválido.");return validateSilentStory(a);}
 if(!a||!directedId(a.requestId)||!field(a.title,3,160)||!Array.isArray(a.scenes)||a.scenes.length<3||a.scenes.length>15)throw Error("Solicitud dirigida inválida: título, UUID y 3–15 escenas.");
 // Backwards-compatible explicit vector scene transport for older MCP clients.
 const prefix="VMV-STICKMAN-V1:";
 const legacy=a.scenes.some(s=>typeof s?.imagePrompt==="string"&&s.imagePrompt.startsWith(prefix));
 if(legacy){
  if(a.visualMode&&a.visualMode!=="stickman")throw Error("Modo visual incompatible.");
  a={...a,visualMode:"stickman",scenes:a.scenes.map(s=>{
   if(typeof s?.imagePrompt!=="string"||!s.imagePrompt.startsWith(prefix)||s.imagePrompt.length>650)throw Error("Todas las escenas Stickman requieren datos vectoriales.");
   let vector;try{vector=JSON.parse(s.imagePrompt.slice(prefix.length));}catch{throw Error("Datos vectoriales inválidos.");}
   return {...s,vector};
  })};
 }
 const visualMode=a.visualMode??"illustration";
 if(!["illustration","stickman","seedance"].includes(visualMode))throw Error("Modo visual inválido.");
 const seedance=visualMode==="seedance";
 if(seedance&&(!field(a.storyBible,20,650)||a.scenes.length<6||a.scenes.length>8))throw Error("Solicitud dirigida Seedance: requiere 6–8 escenas y una descripción común de personajes.");
 const scenes=a.scenes.map(s=>{
  if(!s||!field(s.narration,8,360)||(visualMode!=="stickman"&&(!field(s.imagePrompt,12,650)||!moves.includes(s.motion||"push"))))throw Error("Escena inválida: narración, descripción visual y movimiento.");
  const speech=s.narration.trim().replace(/\s+/gu," ");
  if(speech.split(" ").length>45)throw Error("Cada escena admite hasta 45 palabras.");
  return visualMode==="stickman"?{speech,vector:validateVectorScene(s.vector)}:{speech,imagePrompt:s.imagePrompt.trim(),motion:s.motion||"push"};
 });
 parsePuzzle({visualMode,scenes});
 const narration=scenes.map(s=>s.speech).join(" ");
 if(narration.length>1800||narration.split(" ").length>250)throw Error("La narración supera el límite de 1800 caracteres o 250 palabras.");
 if(seedance&&(narration.split(" ").length<45||narration.split(" ").length>95||scenes.some(s=>s.speech.split(" ").length>18)))throw Error("La narración Seedance requiere entre 45 y 95 palabras, máximo 18 por escena.");
 const caption=a.caption??"";
 if(typeof caption!=="string"||caption.length>2500||/[\u0000-\u0008\u000b-\u001f\u007f]/.test(caption))throw Error("Descripción social inválida.");
 return {requestId:a.requestId.toLowerCase(),title:a.title.trim(),scenes,narration,caption,voiceId:BRIAN_C,...(visualMode==="stickman"?{visualMode}:seedance?{visualMode,storyBible:a.storyBible.trim()}: {})};
}
export function fingerprintDirected(spec){return createHash("sha256").update(JSON.stringify(spec)).digest("hex");}
function time(t){const n=Math.max(0,Math.round(t*100)),h=Math.floor(n/360000),m=Math.floor(n/6000)%60,s=Math.floor(n/100)%60;return h+":"+String(m).padStart(2,"0")+":"+String(s).padStart(2,"0")+"."+String(n%100).padStart(2,"0");}
export function wordsFromAlignment(a,text,total){
 const c=a?.characters,s=a?.character_start_times_seconds,e=a?.character_end_times_seconds;
 if(!Array.isArray(c)||!Array.isArray(s)||!Array.isArray(e)||c.length!==s.length||c.length!==e.length||c.join("")!==text)throw Error("La voz no tiene alineación exacta.");
 const words=[];let word="",start=0,end=0;
 const flush=()=>{if(!word)return;if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>total+.5||words.length&&start<words.at(-1).start)throw Error("Marcas de voz inválidas.");words.push({word,start,end:Math.min(end,total)});word="";};
 for(let i=0;i<c.length;i++){if(/\s/u.test(c[i])){flush();continue;}if(!word)start=s[i];word+=c[i];end=e[i];}flush();
 if(!words.length)throw Error("No hay palabras sincronizadas.");
 return words;
}
export function buildCaptions(words,total){
 const header="[Script Info]\nScriptType: v4.00+\nPlayResX: 720\nPlayResY: 1280\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Main,DejaVu Sans,46,&H00FFFFFF,&H00FFFFFF,&H00100C08,&H66000000,-1,0,0,0,100,100,0,0,1,4,2,2,68,100,244,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";
 const groups=[];let g=[];
 for(const w of words){if(g.length&&(g.length>=4||g.map(x=>x.word).join(" ").length+w.word.length+1>24||w.start-g.at(-1).end>.55)){groups.push(g);g=[];}g.push(w);}if(g.length)groups.push(g);
 const events=[];
 const safe=t=>t.replace(/[{}\\\r\n]/g,"");
 for(let k=0;k<groups.length;k++){
  const a=groups[k],next=groups[k+1]?.[0]?.start??total;
  for(let i=0;i<a.length;i++){
   const w=a[i],end=Math.min(total,i+1<a.length?a[i+1].start:Math.min(next,w.end+.16));
   if(end-w.start<.015)continue;
   const line=a.map((x,j)=>j===i?"{\\c&H0048DFFF&}"+safe(x.word)+"{\\c&H00FFFFFF&}":safe(x.word)).join(" ");
   events.push("Dialogue: 0,"+time(w.start)+","+time(end)+",Main,,0,0,0,,"+line);
  }
 }
 if(!events.length)throw Error("No se pudieron preparar los subtítulos.");
 return header+events.join("\n")+"\n";
}
export function motionFilter(motion,seconds,fps=24){
 if(!moves.includes(motion)||!Number.isFinite(seconds)||seconds<.25||seconds>120)throw Error("Duración de escena inválida.");
 const frames=Math.max(2,Math.round(seconds*fps)),p="min(on/"+(frames-1)+",1)";
 let z="1+0.16*"+p,x="(iw-iw/zoom)/2",y="(ih-ih/zoom)/2";
 if(motion==="pull")z="1.16-0.16*"+p;
 if(motion==="pan-left"){z="1.18";x="(iw-iw/zoom)*(1-"+p+")";}
 if(motion==="pan-right"){z="1.18";x="(iw-iw/zoom)*"+p;}
 if(motion==="still")z="1";
 return {frames,vf:"scale=1440:2560:force_original_aspect_ratio=increase,crop=1440:2560,zoompan=z='"+z+"':x='"+x+"':y='"+y+"':d="+frames+":s=720x1280:fps="+fps+",format=yuv420p"};
}
export async function renderDirectedMedia(spec,dir,deps){
 if(spec.visualMode==="cinema")return renderCinemaPilot(spec,dir,deps);
 if(spec.silent===true)return renderSilentStory(spec,dir,deps);
 const {paidFetch,fluxImage,command,duration,progress,reserveCall,checkpoints}=deps;
 const puzzleVoice=Boolean(parsePuzzle(spec));
 const voiceSettings=puzzleVoice?{stability:0.28,similarity_boost:0.78,style:0.65,use_speaker_boost:true,speed:1.04}:null;
 const voiceKey=checkpointKey("voice",[BRIAN_C,"eleven_multilingual_v2","es","mp3_44100_128",spec.narration,...(voiceSettings?[voiceSettings]:[])]);
 progress("Buscando narración guardada");
 const savedVoice=checkpoints?await checkpoints.load(voiceKey):null;
 let d;
 if(savedVoice){d=JSON.parse(savedVoice.toString("utf8"));progress("Reutilizando narración Brian C");}
 else{
  progress("Generando narración Brian C con marcas temporales");
  const r=await paidFetch("https://api.elevenlabs.io/v1/text-to-speech/"+BRIAN_C+"/with-timestamps?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":process.env.ELEVENLABS_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({text:spec.narration,model_id:"eleven_multilingual_v2",language_code:"es",...(voiceSettings?{voice_settings:voiceSettings}:{})}),signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw Error("ElevenLabs: narración no disponible ("+r.status+").");
  d=await r.json();
 }
 let audio=path.join(dir,"voice.mp3");
 if(typeof d.audio_base64!=="string"||d.audio_base64.length>8_000_000)throw Error("Audio inválido.");
 const bytes=Buffer.from(d.audio_base64,"base64");if(bytes.length<1000)throw Error("Audio incompleto.");
 await writeFile(audio,bytes);
 let total=await duration(audio);if(!Number.isFinite(total)||total<5||total>150)throw Error("Duración de narración fuera del límite.");
 let words=wordsFromAlignment(d.alignment,spec.narration,total);
 let timeline=speechTimeline(spec.scenes,total,d.alignment);
 if(checkpoints&&!savedVoice){progress("Guardando narración y sincronización");const snapshot=Buffer.from(JSON.stringify({audio_base64:d.audio_base64,alignment:d.alignment}));await writeFile(path.join(dir,"voice-checkpoint.json"),snapshot);await checkpoints.save(voiceKey,snapshot,"application/json");}
 const vector=spec.visualMode==="stickman",seedance=spec.visualMode==="seedance",fps=vector?FPS:24,clips=[];
 const puzzle=parsePuzzle(spec);
 if(puzzle){const out=await renderPuzzleClips({rounds:puzzle,segments:timeline.segments,words,audio,dir,deps});clips.push(...out.clips);audio=out.audio;total=out.total;words=out.words;timeline={segments:out.segments};}
 else {
 const plan=seedance?seedancePlan(timeline.segments,total):null;
 for(let i=0;i<spec.scenes.length;i++){
  const scene=spec.scenes[i],seg=timeline.segments[i];
  progress("Escena "+(i+1)+"/"+spec.scenes.length+(vector?": animación vectorial":seedance?": animación Seedance":": ilustración y movimiento"));
  const image=path.join(dir,"scene-"+i+".jpg"),clip=path.join(dir,"clip-"+i+".mp4");
  const start=Math.round(seg.start*fps),end=Math.round(seg.end*fps),frames=Math.max(2,end-start);
  if(vector){await renderVectorClip(scene.vector,frames/fps,clip);clips.push(clip);continue;}
  if(seedance){const raw=path.join(dir,"seedance-"+i+".mp4"),entry=plan[i];const key=checkpointKey("seedance",[SEEDANCE_MODEL,"9:16","1280x720",spec.storyBible,scene.imagePrompt,entry.seconds]);const saved=checkpoints?await checkpoints.load(key):null;if(saved){progress("Reutilizando escena "+(i+1)+"/"+spec.scenes.length);await writeFile(raw,saved);}else{await animateSeedance({scene,bible:spec.storyBible,seconds:entry.seconds,file:raw,reserveCall});}const actual=await duration(raw);const filter=seedanceClipFilter(entry.frames,actual);if(checkpoints&&!saved){progress("Guardando escena "+(i+1)+"/"+spec.scenes.length);await checkpoints.save(key,await readFile(raw),"video/mp4");}await command("ffmpeg",["-y","-i",raw,"-vf",filter,"-frames:v",String(entry.frames),"-an","-c:v","libx264","-preset","veryfast","-crf","20",clip],120000);const normalized=await duration(clip);if(Math.abs(normalized-entry.frames/24)>.15)throw Error("Duración de clip Seedance incorrecta.");clips.push(clip);continue;}
  const prompt="Vertical 9:16 cinematic editorial illustration, coherent with the storyboard, no words, captions, logos or watermark. Keep lower fifth uncluttered for captions. "+scene.imagePrompt;
  const key=checkpointKey("image",[prompt,720,1280]);const saved=checkpoints?await checkpoints.load(key):null;
  const imageBytes=saved||await fluxImage(prompt,720,1280);await writeFile(image,imageBytes);
  if(checkpoints&&!saved)await checkpoints.save(key,imageBytes,"image/jpeg");
  const filter=motionFilter(scene.motion,frames/fps,fps);
  await command("ffmpeg",["-y","-i",image,"-vf",filter.vf,"-frames:v",String(frames),"-an","-c:v","libx264","-preset","ultrafast","-crf","20",clip],120000);
  clips.push(clip);
 }
 }
 const list=path.join(dir,"clips.txt"),ass=path.join(dir,"captions.ass"),video=path.join(dir,"directed.mp4");
 await writeFile(list,clips.map(p=>"file '"+p+"'").join("\n")+"\n");
 await writeFile(ass,buildCaptions(words,total));
 progress("Montando MP4 vertical y subtítulos");
 await command("ffmpeg",["-y","-f","concat","-safe","0","-i",list,"-i",audio,"-map","0:v:0","-map","1:a:0","-vf","ass="+ass,"-af","loudnorm=I=-14:TP=-1.5:LRA=11","-c:v","libx264","-preset","veryfast","-crf","21","-c:a","aac","-b:a","160k","-ac","2","-ar","48000","-movflags","+faststart","-t",total.toFixed(3),video],300000);
 progress("Comprobando decodificación y duración del MP4");
 await command("ffmpeg",["-v","error","-xerror","-i",video,"-map","0:v:0","-map","0:a:0","-f","null","-"],120000);
 const size=(await stat(video)).size,actual=await duration(video);
 if(size<25000||size>50*1024*1024||Math.abs(actual-total)>.2)throw Error("MP4 fuera del estándar técnico.");
 const hash=createHash("sha256");for await(const chunk of createReadStream(video))hash.update(chunk);
 return {video,bytes:size,duration:actual,sha256:hash.digest("hex"),timeline:timeline.segments};
}
