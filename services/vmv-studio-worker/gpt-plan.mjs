// GPT Plan: explicit owner authorization for a batch of already imported videos.
import {createHmac,timingSafeEqual,randomUUID,createHash} from "node:crypto";
import {mkdtemp,rm,stat} from "node:fs/promises";
import {createWriteStream} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {Readable,Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {facebookConfig,facebookGraph,facebookScheduled,sendFacebookReel} from "./facebook-studio.mjs";
import {draft,sortDrafts,draftTime} from "./gpt-plan-draft.mjs";
const ROUTE="/viral/gpt-plan",TZ="America/New_York",HOURS=["09:00","12:00","20:00"],MAX=30,MAX_BYTES=50*1024*1024;
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const normalized=s=>String(s||"").normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase();
const iso=t=>new Date(t*1000).toISOString();
const safeTitle=s=>String(s||"Video de ChatGPT").slice(0,160);
const sha=s=>createHash("sha256").update(s).digest("hex");
function sign(s){const secret=process.env.VMV_VIRAL_SECRET||"";if(secret.length<32)throw Error("Configuración privada incompleta.");return createHmac("sha256",secret).update("gpt-plan-v1:"+s).digest("base64url");}
function ticket(data){const s=Buffer.from(JSON.stringify(data)).toString("base64url");return s+"."+sign(s);}
function verify(s){if(typeof s!=="string"||s.length>26000)throw Error("Actualiza la vista previa.");const [p,h,...rest]=s.split(".");if(!p||!h||rest.length||! /^[A-Za-z0-9_-]{43}$/.test(h)||!timingSafeEqual(Buffer.from(h),Buffer.from(sign(p))))throw Error("Vista previa inválida.");const d=JSON.parse(Buffer.from(p,"base64url").toString("utf8"));if(d.exp<Date.now()||!Array.isArray(d.items)||d.items.length>MAX)throw Error("Actualiza la vista previa: expiró.");return d;}
function reply(res,status,value){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(value));}
async function body(req){let size=0,b=[];for await(const c of req){size+=c.length;if(size>36000)throw Error("Solicitud demasiado grande.");b.push(c);}return JSON.parse(Buffer.concat(b).toString("utf8")||"{}");}
export function choosePlanSlots(count,occupied,now=Date.now(),minMinutes=45){
 const result=[],used=occupied.map(Number).filter(Number.isFinite);
 const start=Math.ceil((now/1000+minMinutes*60)/1800)*1800;
 for(let t=start;t<now/1000+75*86400&&result.length<count;t+=1800){
  if(!HOURS.includes(formatter.format(new Date(t*1000))))continue;
  if(used.some(x=>Math.abs(x-t)<1800))continue;
  result.push(t);used.push(t);
 }
 return result;
}
function fingerprint(v){return sha(JSON.stringify([v.id,v.topic,v.script?.socialCaption||"",v.metadata?.sha256||"",v.media_path,draft(v)]));}
function publicHistory(rows){return rows.map(p=>({id:p.id,planId:p.gpt_plan_id,videoId:p.video_id,title:p.videos?.topic||"Video de ChatGPT",scheduledAt:Math.floor(Date.parse(p.scheduled_at)/1000),state:p.state,facebookId:p.facebook_id,postId:p.gpt_post_id,error:p.gpt_error,updatedAt:p.gpt_updated_at}));}
const states="id,video_id,page_id,gpt_plan_id,state,scheduled_at,gpt_error,gpt_updated_at,facebook_id,gpt_post_id,videos(topic)";
let running=null;
export function createGPTPlanHandler(ctx){
 async function checkStop(){const s=await ctx.db("settings?select=emergency_stop&limit=1");if(s.length!==1||s[0].emergency_stop!==false)throw Error("Parada de emergencia activa.");}
 async function history(c){return ctx.db("publications?page_id=eq."+c.page+"&gpt_plan_id=not.is.null&select="+states+"&order=scheduled_at.asc&limit=200");}
 async function liveCalendar(c){const [schedule,recent]=await Promise.all([facebookScheduled(c),facebookGraph(c,c.page+"/video_reels",{fields:"id,description,created_time",limit:100})]);if(!Array.isArray(schedule.items)||schedule.hasMore||!Array.isArray(recent.data))throw Error("No se pudo verificar el calendario completo de Facebook. Revisa Business Suite.");return {occupied:schedule.items.map(x=>Number(x.scheduledAt)),captions:[...schedule.items.map(x=>x.message),...recent.data.map(x=>x.description)].map(normalized).filter(Boolean)};}
 async function snapshot(c){
  const [profile,calendar,rows,existing,settings]=await Promise.all([facebookGraph(c,c.page,{fields:"id,name"}),liveCalendar(c),ctx.db("videos?status=eq.ready&metadata->>source=eq.chatgpt&select=id,topic,created_at,script,metadata,media_path&order=created_at.asc&limit=1000"),ctx.db("publications?page_id=eq."+c.page+"&select=video_id,scheduled_at,state&limit=1000"),ctx.db("settings?select=emergency_stop&limit=1")]);
  if(String(profile.id)!==c.page)throw Error("No se pudo verificar la página de destino.");
  if(rows.length>=1000||existing.length>=1000)throw Error("No se pudo verificar la cola completa.");
  const occupied=[...calendar.occupied,...existing.filter(x=>x.scheduled_at).map(x=>Date.parse(x.scheduled_at)/1000)];
  const already=new Set(existing.map(x=>x.video_id));
  const excluded=[],eligible=[];
  for(const v of rows){if(!uuid(v.id)||v.media_path!==v.id+".mp4"||v.metadata?.source!=="chatgpt")continue;if(already.has(v.id))continue;
   if(draft(v).excluded){excluded.push({videoId:v.id,title:safeTitle(v.topic),reason:"Retirado de la cola de preparación."});continue;}
   const caption=normalized(v.script?.socialCaption);
   if(caption&&calendar.captions.includes(caption)){excluded.push({videoId:v.id,title:safeTitle(v.topic),reason:"Descripción idéntica a una publicación encontrada en Facebook."});continue;}
   eligible.push(v);
  }
  const ordered=sortDrafts(eligible),selected=ordered.slice(0,MAX),draftReserved=[],proposed=new Map();
  for(const v of selected){const wanted=draft(v).requestedAt;if(!wanted)continue;try{const t=Date.parse(draftTime(wanted))/1000;if([...occupied,...draftReserved].some(x=>Math.abs(x-t)<1800))throw Error("occupied");draftReserved.push(t);proposed.set(v.id,t);}catch{excluded.push({videoId:v.id,title:safeTitle(v.topic),reason:"Horario propuesto no disponible o vencido; actualiza el borrador."});}}
  const auto=selected.filter(v=>!draft(v).requestedAt),slots=choosePlanSlots(auto.length,[...occupied,...draftReserved]);
  if(slots.length!==auto.length)throw Error("No hay horarios libres suficientes.");
  auto.forEach((v,i)=>proposed.set(v.id,slots[i]));
  const items=selected.filter(v=>proposed.has(v.id)).map(v=>({videoId:v.id,title:safeTitle(v.topic),category:v.metadata?.category||"",duration:v.metadata?.duration||null,scheduledAt:proposed.get(v.id),fingerprint:fingerprint(v)})).sort((a,b)=>a.scheduledAt-b.scheduledAt);
  return {profile,items,excluded,more:eligible.length>MAX,occupied,stop:settings.length!==1||settings[0].emergency_stop!==false};
 }
 async function set(row,data){const result=await ctx.db("publications?id=eq."+row.id,"PATCH",{...data,gpt_updated_at:new Date().toISOString()});if(!Array.isArray(result)||result.length!==1)throw Error("No se pudo guardar el estado.");}
 async function loadMedia(row,v){
  const dir=await mkdtemp(path.join(tmpdir(),"vmv-gpt-plan-")),file=path.join(dir,"video.mp4");
  try{
   if(v.media_path!==v.id+".mp4"||v.metadata?.source!=="chatgpt")throw Error("Archivo privado no válido.");
   const url=process.env.VMV_SUPABASE_URL+"/storage/v1/object/authenticated/vmv-viral-media/"+v.id+".mp4";
   const r=await fetch(url,{headers:ctx.dbHeaders(),redirect:"error",signal:AbortSignal.timeout(90000)});
   if(!r.ok||!r.body||Number(r.headers.get("content-length")||0)>MAX_BYTES)throw Error("No se pudo obtener el MP4 privado.");
   let n=0;const digest=createHash("sha256");
   await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,enc,cb){n+=chunk.length;if(n>MAX_BYTES)return cb(Error("Archivo demasiado grande."));digest.update(chunk);cb(null,chunk);}}),createWriteStream(file,{flags:"wx",mode:0o600}));
   const bytes=(await stat(file)).size,actual=digest.digest("hex");
   if(bytes<1024||v.metadata?.sha256!==actual||v.metadata?.bytes!==bytes)throw Error("El MP4 no coincide con el archivo importado.");
   return {dir,file,size:bytes};
  }catch(e){await rm(dir,{recursive:true,force:true}).catch(()=>{});throw e;}
 }
 async function processPlan(rows,c,planId){
  let halt=false;
  for(const row of rows){
   let media=null,job=null,started=false;
   try{
    if(halt){await set(row,{state:"blocked",gpt_error:"Lote detenido tras un error anterior; revisar antes de reintentar."});continue;}
    await checkStop();
    const when=Math.floor(Date.parse(row.scheduled_at)/1000);
    if(when<Date.now()/1000+600)throw Error("El horario autorizado ya está demasiado próximo.");
    const videos=await ctx.db("videos?id=eq."+row.video_id+"&status=eq.ready&select=id,topic,script,metadata,media_path");
    if(videos.length!==1)throw Error("El video ya no está listo.");
    const v=videos[0];
    if((v.script?.socialCaption||"")!==(row.description||""))throw Error("La descripción cambió después de autorizar.");
    media=await loadMedia(row,v);
    // Recheck the calendar immediately before starting each upload.
    const cal=await liveCalendar(c);
    if(cal.occupied.some(t=>Math.abs(t-when)<1800))throw Error("El horario autorizado se ocupó en Facebook.");
    if(normalized(row.description)&&cal.captions.includes(normalized(row.description)))throw Error("Ya existe una publicación con esta descripción.");
    await set(row,{state:"sending",gpt_error:null});started=true;
    job={...media,mode:"schedule",scheduledAt:when,description:row.description||"",title:safeTitle(v.topic),ai:true,state:"sending",beforeStart:checkStop,beforeFinish:checkStop,onVideoId:async id=>set(row,{facebook_id:id})};
    await sendFacebookReel(job,c);
    await set(row,{state:job.state==="accepted"?"accepted":job.state==="unknown"?"unknown":"failed",facebook_id:job.videoId||null,gpt_post_id:job.postId||null,gpt_error:job.error||null});
    if(job.state!=="accepted")halt=true;
   }catch(e){
    halt=true;
    const safe=["Parada de emergencia activa.","El horario autorizado ya está demasiado próximo.","El video ya no está listo.","La descripción cambió después de autorizar.","El horario autorizado se ocupó en Facebook.","Ya existe una publicación con esta descripción.","El MP4 no coincide con el archivo importado."].includes(e.message)?e.message:"No se pudo completar el envío. Comprueba Facebook antes de repetir.";
    try{await set(row,{state:started?"unknown":"failed",gpt_error:safe});}catch{console.error("[vmv-gpt-plan] could not save state",row.id);}
   }finally{if(media)await rm(media.dir,{recursive:true,force:true}).catch(()=>{});}
  }
 }
 return async function(req,res,url){
  if(url.pathname!==ROUTE)return false;
  try{
   const c=facebookConfig();
   if(req.method==="GET"){
    const h=await history(c);
    const active=h.some(r=>["queued","sending"].includes(r.state));
    if(active){reply(res,200,{profile:await facebookGraph(c,c.page,{fields:"id,name"}),items:[],history:publicHistory(h),active:true,interrupted:!running,hours:HOURS,timezone:TZ});return true;}
    const snap=await snapshot(c);
    const token=ticket({page:c.page,exp:Date.now()+10*60000,items:snap.items.map(({videoId,scheduledAt,fingerprint})=>({videoId,scheduledAt,fingerprint}))});
    reply(res,200,{profile:snap.profile,items:snap.items.map(({fingerprint,...v})=>v),excluded:snap.excluded,more:snap.more,history:publicHistory(h),stop:snap.stop,previewToken:token,hours:HOURS,timezone:TZ,notice:"Solo videos importados desde ChatGPT. Meta puede omitir algunos Reels programados; confirma que no estén ya publicados o programados fuera de VMV."});return true;
   }
   if(req.method==="POST"){
    const d=await body(req),p=verify(d.previewToken);
    if(p.page!==c.page||d.confirm!==true||!Array.isArray(d.videoIds)||!d.videoIds.length||d.videoIds.length>MAX||d.videoIds.some(x=>!uuid(x))||new Set(d.videoIds).size!==d.videoIds.length)throw Error("Confirma el lote y su página de destino.");
    if(running)throw Error("Ya existe un GPT Plan en ejecución.");
    const selected=p.items.filter(x=>d.videoIds.includes(x.videoId));
    if(selected.length!==d.videoIds.length)throw Error("La selección no coincide con la vista previa.");
    await checkStop();
    const s=await snapshot(c);
    if(s.stop)throw Error("Parada de emergencia activa.");
    for(const v of selected){
     const current=s.items.find(x=>x.videoId===v.videoId);
     if(!current||current.fingerprint!==v.fingerprint||v.scheduledAt<Date.now()/1000+1800||s.occupied.some(t=>Math.abs(t-v.scheduledAt)<1800))throw Error("La biblioteca o el calendario cambió. Actualiza la vista previa antes de autorizar.");
    }
    const planId=randomUUID();
    const rows=await ctx.db("rpc/reserve_gpt_plan","POST",{p_plan:planId,p_page:c.page,p_items:selected.map(x=>({video_id:x.videoId,scheduled_at:iso(x.scheduledAt)}))});
    if(!Array.isArray(rows)||rows.length!==selected.length)throw Error("No se pudo confirmar la reserva. Actualiza antes de repetir.");
    running=planId;
    reply(res,202,{planId,accepted:rows.length,message:"Plan autorizado. Se enviarán los Reels a Facebook; consulta su estado."});
    void processPlan(rows,c,planId).catch(()=>console.error("[vmv-gpt-plan] interrupted")).finally(()=>{running=null;});
    return true;
   }
   reply(res,405,{error:"Método no admitido."});return true;
  }catch(e){const m=String(e?.message||"");reply(res,409,{error:/^(Actualiza|Vista previa|Confirma|La selección|Ya existe|Parada|La biblioteca|No se pudo|No hay|Facebook no)/.test(m)?m.slice(0,240):"No se pudo consultar o iniciar el GPT Plan. Actualiza antes de repetir."});return true;}
 };
}
