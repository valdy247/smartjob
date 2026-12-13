import {createClient} from "@supabase/supabase-js";
import {experimental_generateVideo as generateVideo} from "ai";
import {writeFile,stat,readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import path from "node:path";
export const CINEMA_MODEL="bytedance/seedance-2.0-mini";
export const CINEMA_BUCKET="vmv-cinema-refs";
const safeText=(v,min,max)=>typeof v==="string"&&v.trim().length>=min&&v.trim().length<=max&&!/[\u0000-\u001f\u007f{}\\]/u.test(v);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function cinemaCast(cast){
 if(!Array.isArray(cast)||cast.length!==2)throw Error("Cinema requiere dos personajes.");
 const characters=cast.map(c=>{
  if(!safeText(c?.name,2,40)||!safeText(c.description,30,350)||!["adult_male","adult_female"].includes(c.voice))throw Error("Solicitud dirigida Cinema: personaje o voz inválidos.");
  return {name:c.name.trim(),description:c.description.trim(),voice:c.voice,voiceId:c.voice==="adult_male"?"Czw3Dn181ypdrCOnPfif":"nTkjq09AuYgsNR8E4sDe"};
 });
 if(characters[0].name===characters[1].name)throw Error("Solicitud dirigida Cinema: las identidades deben ser distintas.");
 if(characters.every(c=>c.voice==="adult_male"))characters[1].voiceId="unNVcVVQ4kvgfbikXMsp";
 if(characters[0].voiceId===characters[1].voiceId)throw Error("Solicitud dirigida Cinema: las voces deben ser distintas.");
 return characters;
}
export function validateCinema(a){
 if(!uuid.test(a?.requestId||"")||!safeText(a.title,3,160)||!safeText(a.scenePrompt,30,650)||!Array.isArray(a.dialogue)||a.dialogue.length<2||a.dialogue.length>8)throw Error("Solicitud dirigida Cinema: requiere dos personajes, 2-8 intervenciones y una escena.");
 const characters=cinemaCast(a.characters);
 const dialogue=a.dialogue.map(d=>{if(![0,1].includes(d?.speaker)||!safeText(d.text,2,100))throw Error("Solicitud dirigida Cinema: diálogo inválido.");return {speaker:d.speaker,text:d.text.trim()};});
 const narration=dialogue.map(d=>d.text).join(" ");
 if(new Set(dialogue.map(d=>d.speaker)).size!==2)throw Error("Solicitud dirigida Cinema: ambas voces deben hablar.");
 const caption=a.caption??"";if(typeof caption!=="string"||caption.length>2500)throw Error("Descripción social inválida.");
 return {requestId:a.requestId.toLowerCase(),title:a.title.trim(),visualMode:"cinema",characters,dialogue,scenePrompt:a.scenePrompt.trim(),caption,voiceId:"cinema-dialogue",narration,scenes:[{speech:narration,imagePrompt:a.scenePrompt.trim()}]};
}
export function cartoon2D(spec){return spec.characters.every(c=>/\b2D\b/i.test(c.description)&&/cartoon|stick.figure|hand.drawn/i.test(c.description));}
export function characterReferencePrompt(spec,c){
 const style=cartoon2D(spec)?"Original fictional adult human cartoon character in flat hand-drawn 2D cel animation. Clean dark ink outlines, flat warm colors, exact facial design and hair silhouette, no fruit, no 3D, no photorealism.":"Original fictional adult anthropomorphic fruit character, premium expressive 3D animation.";
 return style+" Full body in neutral T-pose, isolated light gray background, clearly visible face and mouth, no words. "+c.description;
}
export function cinemaRequest(spec,refs,audioUrl,segments,seconds){
 if(refs.length!==2||!Array.isArray(segments)||segments.length!==spec.dialogue.length||!Number.isInteger(seconds)||seconds<8||seconds>12)throw Error("Solicitud dirigida Cinema: referencias o tiempos inválidos.");
 const turns=spec.dialogue.map((d,i)=>{
  const s=segments[i];if(!Number.isFinite(s.start_time_seconds)||!Number.isFinite(s.end_time_seconds)||s.start_time_seconds<0||s.end_time_seconds<=s.start_time_seconds||s.end_time_seconds>seconds||s.dialogue_input_index!==i||s.voice_id!==spec.characters[d.speaker].voiceId||(i&&s.start_time_seconds<segments[i-1].end_time_seconds-.1))throw Error("Solicitud dirigida Cinema: marcas de diálogo inválidas.");
  return s.start_time_seconds.toFixed(2)+"–"+s.end_time_seconds.toFixed(2)+"s: only "+spec.characters[d.speaker].name+" from [Image "+(d.speaker+1)+"] speaks in Latin American Spanish: \""+d.text+"\". Other character listens with mouth closed.";
 });
 return {model:CINEMA_MODEL,prompt:[(cartoon2D(spec)?"A single coherent flat hand-drawn 2D cartoon comedy scene featuring two original fictional adult human characters. No fruit, 3D or live action. Treat both supplied character images as locked model sheets: preserve exact face outlines, eye spacing, hair silhouettes and body proportions throughout; outfits stay fixed unless the scene explicitly calls for a wardrobe change. Follow the scene's shot sequence, including specified cuts, close-ups and time jumps; otherwise use one continuous two-shot. Never morph faces. Identity references: ":"A single coherent 3D animated film scene featuring two fictional anthropomorphic fruit characters. Identity references: ")+spec.characters.map((c,i)=>c.name+" [Image "+(i+1)+"] "+c.description).join("; "),spec.scenePrompt,"Use the reference audio as the dialogue timing and voice guide. "+turns.join(" "), "Maintain faces and identity, follow explicitly requested wardrobe changes, convincing mouth articulation only for the active speaker, natural reactions, no extra words, no narrator, no captions or lettering. Keep dialogue audible and no music over speech."].join(" "),duration:seconds,resolution:"1280x720",aspectRatio:"9:16",generateAudio:true,inputReferences:refs.map(data=>({data,mediaType:"image/jpeg"})),providerOptions:{bytedance:{referenceAudio:[audioUrl],pollTimeoutMs:600000,pollIntervalMs:5000}},maxRetries:0};
}
export async function privateRefs(){
 const client=createClient(process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 let b=await client.storage.getBucket(CINEMA_BUCKET);
 if(b.error){const made=await client.storage.createBucket(CINEMA_BUCKET,{public:false,allowedMimeTypes:["image/jpeg","audio/mpeg"],fileSizeLimit:5000000});if(made.error&&!/already|duplicate/i.test(made.error.message))throw Error("Cinema: almacenamiento de referencias no disponible.");b=await client.storage.getBucket(CINEMA_BUCKET);}
 if(b.error||!b.data||b.data.public!==false)throw Error("Cinema: el almacenamiento debe ser privado.");
 const bucket=client.storage.from(CINEMA_BUCKET);
 return {sign:async(key)=>{if(!/^[0-9a-f-]{36}\/character-[01]\.jpg$/i.test(key))throw Error("Cinema: referencia no válida.");const s=await bucket.createSignedUrl(key,1800);return s.error?null:s.data?.signedUrl||null;},put:async(key,bytes,mime)=>{if(bytes.length<1000||bytes.length>5000000)throw Error("Cinema: referencia inválida.");const up=await bucket.upload(key,bytes,{contentType:mime,upsert:false});if(up.error)throw Error("Cinema: no se guardó la referencia.");const signed=await bucket.createSignedUrl(key,1800);if(signed.error||!signed.data?.signedUrl)throw Error("Cinema: no se pudo firmar la referencia.");return signed.data.signedUrl;}};
}
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9 ]/g," ").trim().split(/\s+/).filter(Boolean);
export function dialogueMatch(expected,actual){
 const a=norm(expected),b=norm(actual);if(!a.length||!b.length)return 0;
 const row=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,prev+(a[i-1]===b[j-1]?0:1));prev=old;}}
 return Math.max(0,1-row[b.length]/Math.max(a.length,b.length));
}
export async function cinemaDialogue(spec,paidFetch){
 const response=await paidFetch("https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":process.env.ELEVENLABS_API_KEY,"Content-Type":"application/json"},body:JSON.stringify({inputs:spec.dialogue.map(d=>({text:d.text,voice_id:spec.characters[d.speaker].voiceId})),model_id:"eleven_v3",language_code:"es"}),signal:AbortSignal.timeout(120000)});
 if(!response.ok)throw Error("Cinema: ElevenLabs diálogo no disponible ("+response.status+").");
 const data=await response.json();if(typeof data.audio_base64!=="string"||data.audio_base64.length>6_000_000)throw Error("Cinema: audio de referencia inválido.");
 return {audio:Buffer.from(data.audio_base64,"base64"),segments:data.voice_segments};
}
export async function cinemaTranscribe(voice,paidFetch,milliseconds){
 const form=new FormData();form.append("file",new Blob([await readFile(voice)],{type:"audio/mpeg"}),"dialogue.mp3");form.append("model","whisper-1");form.append("language","es");
 const tr=await paidFetch("https://api.openai.com/v1/audio/transcriptions",{method:"POST",headers:{Authorization:"Bearer "+process.env.OPENAI_API_KEY},body:form,signal:AbortSignal.timeout(60000)},milliseconds);
 if(!tr.ok)throw Error("Cinema: auditoría de diálogo no disponible.");
 return (await tr.json()).text;
}
export async function renderCinemaPilot(spec,dir,deps){
 const {paidFetch,fluxImage,command,duration,progress,reserveCall,jobId,reusableCinemaRefs,referenceStore,videoReceipt=async()=>{}}=deps;
 // Existing owner callers retain their original private storage. Commercial callers must supply a tenant-scoped store.
 const refs=referenceStore??await privateRefs();
 progress("Escena 1/1: preparando voces del diálogo");
 const {audio,segments}=await cinemaDialogue(spec,paidFetch),audioFile=path.join(dir,"dialogue-reference.mp3");
 await writeFile(audioFile,audio);const spoken=await duration(audioFile);
 if(spoken<2||spoken>11.5)throw Error("Cinema: diálogo fuera del intervalo de 2–11.5 segundos.");
 const seconds=Math.max(8,Math.ceil(spoken+.5));
 // Validate alignment before spending on references or video.
 cinemaRequest(spec,["fixture","fixture"],"fixture",segments,seconds);
 const audioKey=jobId+"/dialogue.mp3",audioUrl=await refs.put(audioKey,audio,"audio/mpeg");
 const imageUrls=[],referenceKeys=[];
 for(let i=0;i<2;i++){
  progress("Escena 1/1: referencia visual "+(i+1)+"/2");
  const priorKey=reusableCinemaRefs?.[i],priorUrl=priorKey?await refs.sign(priorKey):null;if(priorUrl){referenceKeys.push(priorKey);imageUrls.push(priorUrl);continue;}
  const c=spec.characters[i],image=await fluxImage(characterReferencePrompt(spec,c),720,1280);
  const key=jobId+"/character-"+i+".jpg";referenceKeys.push(key);imageUrls.push(await refs.put(key,image,"image/jpeg"));
 }
 const args=cinemaRequest(spec,imageUrls,audioUrl,segments,seconds);
 progress("Escena 1/1: Seedance 2.0 Mini animando diálogo y labios");
 // Conservative allowance, not a guaranteed invoice amount. One paid request only.
 await reserveCall("AI Gateway",1.5,{model:CINEMA_MODEL,seconds,basis:"pilot reservation; actual provider usage varies"});
 let result;try{result=await generateVideo(args);}catch(error){await videoReceipt(null,error);throw Error("Cinema: Seedance 2.0 no completó el video. Consulta el presupuesto antes de reintentar.");}
 await videoReceipt(result);
 const bytes=result.videos?.[0]?.uint8Array;if(!bytes?.length||bytes.length>50*1024*1024)throw Error("Cinema: video inválido.");
 const raw=path.join(dir,"cinema-raw.mp4"),video=path.join(dir,"directed.mp4"),voice=path.join(dir,"actual.mp3");
 await writeFile(raw,bytes);
 progress("Montando MP4 y comprobando audio original sincronizado");
 await command("ffmpeg",["-y","-i",raw,"-map","0:v:0","-map","0:a:0","-vf","scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,format=yuv420p","-c:v","libx264","-preset","veryfast","-crf","21","-af","loudnorm=I=-14:TP=-1.5:LRA=11","-c:a","aac","-b:a","160k","-movflags","+faststart",video],120000);
 await command("ffmpeg",["-v","error","-xerror","-i",video,"-map","0:v:0","-map","0:a:0","-f","null","-"],120000);
 const actual=await duration(video),size=(await stat(video)).size;
 if(Math.abs(actual-seconds)>.5||size<25000||size>50*1024*1024)throw Error("Cinema: MP4 fuera del estándar.");
 // Preserve provider audio, never replace it with the reference track blindly.
 await command("ffmpeg",["-y","-i",video,"-vn","-c:a","libmp3lame",voice],30000);
 progress("Auditando palabras del diálogo generado");
 const text=await cinemaTranscribe(voice,paidFetch,Math.round(actual*1000)),match=dialogueMatch(spec.narration,text);
 // Keep reviewable video even if wording differs; never declare lips verified.
 const review={model:CINEMA_MODEL,transcript:text,expected:spec.narration,wordSimilarity:match,dialoguePass:match>=.85,lipSyncVerified:false,characterContinuityVerified:false,requiresHumanReview:true,referenceKeys,audioKey,voiceSegments:segments.map(s=>({turn:s.dialogue_input_index,speaker:spec.dialogue[s.dialogue_input_index].speaker,start:s.start_time_seconds,end:s.end_time_seconds}))};
 const hash=createHash("sha256").update(await readFile(video)).digest("hex");
 return {video,bytes:size,duration:actual,sha256:hash,review};
}
