// Draft preparation only. This module never calls Meta, reserves a publication or uploads media.
import {facebookConfig} from "./facebook-studio.mjs";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const TZ="America/New_York",HOURS=["09:00","12:00","20:00"];
const fmt=new Intl.DateTimeFormat("en-GB",{timeZone:TZ,hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
export function draft(v){const d=v?.metadata?.gptPlanDraft||{};return {excluded:d.excluded===true,priorityAt:typeof d.priorityAt==="number"&&Number.isFinite(d.priorityAt)?d.priorityAt:0,requestedAt:typeof d.requestedAt==="string"?d.requestedAt:null};}
export function sortDrafts(rows){return [...rows].sort((a,b)=>draft(b).priorityAt-draft(a).priorityAt||Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));}
export function draftTime(s,now=Date.now()){
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(?:\.000)?(?:Z|[+-]\d{2}:\d{2})$/.test(s))throw Error("Indica fecha y hora ISO con zona horaria.");
 const t=Date.parse(s);if(!Number.isFinite(t)||t<now+45*60000||t>now+75*86400000||!HOURS.includes(fmt.format(new Date(t))))throw Error("El horario propuesto debe ser futuro (45 minutos a 75 días) y a las 9:00, 12:00 o 20:00 de Nueva York.");
 return new Date(t).toISOString();
}
const publicDraft=v=>({videoId:v.id,title:v.topic,duration:v.metadata?.duration??null,...draft(v)});
export function createDraftQueue({db,page=()=>facebookConfig().page,now=Date.now}){
 const publications=()=>db("publications?page_id=eq."+encodeURIComponent(page())+"&select=id,video_id,state,scheduled_at,videos(topic)&order=scheduled_at.asc&limit=1000");
 const eligible=()=>db("videos?status=eq.ready&metadata->>source=eq.chatgpt&select=id,topic,created_at,metadata,media_path&order=created_at.asc&limit=1000");
 function validateCoverage(rows,limit){if(!Array.isArray(rows)||rows.length>=limit)throw Error("La cola supera el límite de consulta segura.");}
 function existing(rows,id){return rows.some(x=>x.video_id===id);}
 return async function manage(action,args={}){
  const pubs=await publications();validateCoverage(pubs,1000);
  if(action==="list"){
   const rows=await eligible();validateCoverage(rows,1000);
   const candidates=sortDrafts(rows.filter(v=>v.media_path===v.id+".mp4"&&!existing(pubs,v.id)));
   const active=candidates.filter(v=>!draft(v).excluded).map(publicDraft);
   return {drafts:active.slice(0,100),excluded:candidates.filter(v=>draft(v).excluded).map(publicDraft).slice(0,100),publications:pubs.filter(p=>p.scheduled_at&&Date.parse(p.scheduled_at)>now()).map(p=>({videoId:p.video_id,title:p.videos?.topic||null,state:p.state,scheduledAt:p.scheduled_at})).slice(0,100),truncated:active.length>100||pubs.length>100,timezone:TZ,scope:"VMV draft and recorded publications; not a live Meta calendar",scheduled:false};
  }
  const id=args.id;if(!uuid(id)||!["add","prioritize","propose","remove"].includes(action))throw Error("Identificador o acción de borrador inválido.");
  if(existing(pubs,id))throw Error("Este video tiene un registro de publicación; no se modifica desde la cola de borradores.");
  const rows=await db("videos?id=eq."+id+"&status=eq.ready&metadata->>source=eq.chatgpt&select=id,topic,created_at,metadata,media_path");
  const v=rows[0];if(rows.length!==1||v.media_path!==id+".mp4")throw Error("Video no disponible: debe estar listo y aprobado para GPT Plan.");
  const old=draft(v),next={...old};
  if(action==="add")next.excluded=false;
  if(action==="prioritize"){const all=await eligible();validateCoverage(all,1000);const others=all.filter(x=>x.id!==id&&!draft(x).excluded&&!existing(pubs,x.id));const highest=Math.max(0,...others.map(x=>draft(x).priorityAt));next.excluded=false;next.priorityAt=old.priorityAt>highest?old.priorityAt:Math.max(now(),highest+1);next.requestedAt=null;}
  if(action==="remove"){next.excluded=true;next.priorityAt=0;next.requestedAt=null;}
  if(action==="propose"){next.excluded=false;next.requestedAt=draftTime(args.when,now());}
  if(JSON.stringify(old)!==JSON.stringify(next)){
   const match=encodeURIComponent(JSON.stringify(v.metadata));
   const changed=await db("videos?id=eq."+id+"&status=eq.ready&metadata=eq."+match,"PATCH",{metadata:{...v.metadata,gptPlanDraft:next}});
   if(!Array.isArray(changed)||changed.length!==1)throw Error("El video cambió durante la operación. Consulta la cola y repite.");
  }
  const verify=await db("videos?id=eq."+id+"&select=id,topic,metadata");
  if(verify.length!==1||JSON.stringify(draft(verify[0]))!==JSON.stringify(next))throw Error("No se pudo verificar el cambio de borrador.");
  return {...publicDraft(verify[0]),action,verified:true,scheduled:false,published:false,message:"Cola de preparación actualizada. La programación real requiere la autorización existente de GPT Plan."};
 };
}
