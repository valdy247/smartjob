// Persistent, private, transactional production alerts. No dependency on AI generation.
const TABLE="production_email_outbox";
const DAY=24*60*60*1000, WINDOW=23*60*60*1000;
const LIBRARY="https://vmv-viral.vercel.app/?library=1";
const money=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0?"$"+n.toFixed(4):"No confirmado";
const safe=(v,n=300)=>String(v??"").replace(/[\u0000-\u001f\u007f]/g," ").slice(0,n);
const number=n=>Number.isFinite(n)&&n>=0?n:null;
export function composeProductionEmail(event,{from,to}){
 const ready=event.outcome==="review",p=event.progress||{},cost=p.openAiCost||{},title=safe(event.title,200);
 const duration=number(p.duration),completed=number(p.completed),total=number(p.total);
 const lines=[
  ready?"Tu video ya está disponible para revisión.":"La producción se detuvo por un error.",
  "",title,"Trabajo: "+safe(event.job_id,80),
  "Estado: "+(ready?"Terminado":"Fallido"),
  ...(duration!==null?["Duración: "+Math.round(duration)+" segundos"]:[]),
  ...(completed!==null&&total!==null?["Escenas: "+completed+"/"+total]:[]),
  ...(!ready?["Etapa: "+safe(p.stage||"No registrada",100),"Error: "+safe(event.failure||"Sin detalle registrado")]:[]),
  "Tokens OpenAI confirmados: "+money(cost.tokenCostUsd),
  "Reserva pendiente de tokens: "+money(cost.unresolvedTokenReserveUsd),
  "Reserva de contenedores: "+money(cost.containerReserveUsd),
  "Los importes reservados no son cargos confirmados. Otros proveedores pueden tener costos separados.",
  "",ready?"Abre la biblioteca: "+LIBRARY:"Revisa la producción en VMV Viral: "+LIBRARY,
  "No se ha publicado automáticamente."
 ];
 return {from,to:[to],subject:"VMV Viral | "+(ready?"Video terminado":"Video fallido")+" | "+title,text:lines.join("\n")};
}
async function save(sb,event,fields){
 const r=await sb.from(TABLE).update(fields).eq("event_key",event.event_key).eq("state","sending").eq("tries",event.tries).select("event_key");
 if(r.error||r.data?.length!==1)throw Error("Alert receipt update failed");
}
async function claim(sb,event,now){
 const fields={state:"sending",tries:event.tries+1,first_attempt_at:event.first_attempt_at||now,lease_until:new Date(Date.parse(now)+120000).toISOString()};
 let q=sb.from(TABLE).update(fields).eq("event_key",event.event_key).eq("state",event.state).eq("tries",event.tries);
 if(event.state==="sending")q=q.lte("lease_until",now);
 const r=await q.select("*");
 if(r.error)throw Error("Alert claim failed");
 return r.data?.[0]||null;
}
export async function drainProductionEmails(sb,{env=process.env,send=fetch,now=Date.now()}={}){
 const key=env.VMV_RESEND_API_KEY,from=env.VMV_EMAIL_FROM,to=env.VMV_EMAIL_TO;
 if(env.VMV_EMAIL_ALERTS!=="1"||!key||!from||!to)return {disabled:true};
 const iso=new Date(now).toISOString();
 const r=await sb.from(TABLE).select("*").or("and(state.eq.pending,next_at.lte."+iso+"),and(state.eq.sending,lease_until.lte."+iso+")").order("created_at",{ascending:true}).limit(8);
 if(r.error)throw Error("Alert queue read failed");
 let sent=0;
 for(const event of r.data||[]){
  if(event.first_attempt_at&&now-Date.parse(event.first_attempt_at)>=WINDOW||event.tries>=10){
   const claimed=await claim(sb,event,iso);
   if(claimed)await save(sb,claimed,{state:"needs_review",lease_until:null,last_error:"Retry window exhausted; verify provider before resending"});
   continue;
  }
  if(event.outcome==="review"){
   const v=await sb.from("videos").select("id,status").eq("id",event.video_id).maybeSingle();
   if(v.error)continue;
   if(v.data?.status!=="ready")continue;
  }
  const e=await claim(sb,event,iso);if(!e)continue;
  try{
   // Stable key and stable message for every retry of this exact terminal event.
   const response=await send("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"vmv-production/"+e.event_key},body:JSON.stringify(composeProductionEmail(e,{from,to})),signal:AbortSignal.timeout(15000),redirect:"error"});
   if(!response.ok){
    const status=response.status,retry=status===408||status===409||status===429||status>=500;
    const next=new Date(now+Math.min(3600000,60000*Math.pow(2,Math.min(e.tries,6)))).toISOString();
    await save(sb,e,{state:retry?"pending":"needs_review",next_at:next,lease_until:null,last_error:"Resend HTTP "+status});
    continue;
   }
   const receipt=await response.json();
   if(typeof receipt.id!=="string"||!receipt.id)throw Error("Missing provider receipt");
   await save(sb,e,{state:"sent",sent_at:new Date().toISOString(),provider_id:receipt.id,lease_until:null,last_error:null});
   sent++;
  }catch(err){
   // If the provider accepted but the receipt write failed, retry with the same idempotency key only inside its 24-hour validity.
   try{await save(sb,e,{state:"pending",next_at:new Date(now+Math.min(3600000,60000*Math.pow(2,Math.min(e.tries,6)))).toISOString(),lease_until:null,last_error:"Delivery uncertain; retrying with same event key"})}catch{}
  }
 }
 return {sent};
}
