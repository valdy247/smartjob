// Private, process-local status for owner CPU productions. No credentials or media URLs.
const entries=new Map();
export function startStudioBatch(batch,list){entries.clear();for(const [i,[title]] of list.entries()){const id=batch+":"+i;entries.set(id,{id,title,state:"queued",step:"En cola",createdAt:new Date().toISOString()});}}
export function updateStudio(id,state,step,videoId){const item=entries.get(id);if(!item)return;Object.assign(item,{state,step,updatedAt:new Date().toISOString(),...(videoId?{videoId}:{})});}
export function studioLine(id,line){if(/Preparando voces ElevenLabs/.test(line))updateStudio(id,"processing","Generando voces ElevenLabs v4");else if(/ELEVENLABS V4 VALIDADO/.test(line))updateStudio(id,"processing","Preparando escenario y objetos");else if(/VOZ BLOQUEADA/.test(line))updateStudio(id,"failed","ElevenLabs v4 requiere revisión");else if(/Leyendo dialogo/.test(line))updateStudio(id,"processing","Preparando audio original");else if(/Analizando fonemas/.test(line))updateStudio(id,"processing","Sincronizando labios");else if(/Renderizando personajes/.test(line))updateStudio(id,"processing","Renderizando animación y cámaras");else if(/VIDEO GUARDADO:/.test(line)){try{const v=JSON.parse(line.slice(line.indexOf("VIDEO GUARDADO:")+15).trim());if(v.id)updateStudio(id,"processing","Verificando video guardado",v.id);}catch{}}else if(/VIDEO EXISTENTE:/.test(line)){const v=line.match(/VIDEO EXISTENTE:\s*([a-f0-9-]{36})/i)?.[1];if(v)updateStudio(id,"processing","Verificando video existente",v);}}
export function studioSnapshot(){return [...entries.values()].map(x=>({...x}));}

 // Persistent 2D/overnight queue, separate from transient process-local jobs.
export function overnightSnapshot(rows){
 const labels={"start":"Preparando guion","design":"Diseñando escena","repair":"Corrigiendo escena","audit":"Revisando animación","reaudit":"Verificando corrección","design-received":"Validando diseño","repair-received":"Validando corrección","audit-received":"Comprobando revisión","reaudit-received":"Comprobando revisión","accepted":"Escena aprobada","approved-for-render":"Plan visual listo","blocked":"Producción detenida","interrupted":"Producción interrumpida"};
 return rows.filter(r=>["working","prepared","failed"].includes(r.state)||r.state==="pending"&&r.progress?.revision).map(r=>{
  const p=r.progress||{},total=(String(p.phase||"").startsWith("autonomous")||p.phase==="render")&&Number.isInteger(p.total)&&p.total>0?p.total:null,completed=total?Math.min(total,Math.max(0,Number.isInteger(p.completed)?p.completed:0)):null;
  const state=r.state==="working"?"processing":r.state==="failed"?"failed":"queued";
  const phase=p.phase||"",stage=p.stage||"";
  let step=r.state==="failed"?"Producción detenida; requiere revisión":r.state==="prepared"?"Escenas listas para renderizar":r.state==="pending"?"En cola":phase==="render"?"Renderizando video":phase==="voice"?"Preparando narración":phase==="montage"?"Montando audio y video":phase==="verify"?"Verificando video final":labels[stage]||"Preparando producción";
  if(state==="processing"&&total&&phase.startsWith("autonomous"))step+=" · "+completed+" de "+total+" escenas aprobadas";
  return {id:"overnight:"+r.id,title:r.title,state,step,phase,completed,total,updatedAt:r.updated_at,source:"overnight",...(r.state==="failed"?{failure:String(r.failure||"").slice(0,160)}:{})};
 });
}
