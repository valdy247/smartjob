// Private narrative status adapter. Uses the existing authenticated MCP route.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const titles={"heart-world-cinema-002":"La energía de nuestros corazones — V2","heart-world-cinema-001":"La energía de nuestros corazones","blood-world-cinema-001":"Toda la sangre de la humanidad","hair-world-cinema-002":"Todo el cabello — V2 cámara fluida","hair-world-cinema-001":"Todo el cabello de la humanidad","saliva-cinema-002":"El diluvio de saliva — V2","saliva-final-001":"El diluvio de saliva","unas-final-001":"Las uñas de toda la humanidad","cabello-final-001":"El cabello y los océanos","cabello-oceanos-neural-001":"El cabello y los océanos — voz neuronal","hair-journey-001":"El viaje de un cabello","hair-journey-002":"El viaje de un cabello — V2"};
export async function narrativeStatus({db,savedJob,root},id,withFile=false){
 if(!UUID.test(id||""))return null;
 const rows=await db("influencer_narrative_v1?widget_id=eq."+id+"&select=id,widget_id,state,plan,video_id&limit=1");
 const row=rows[0];if(!row)return null;
 const p=row.plan||{},state=row.state==="review"?"ready":row.state;
 if(!["queued","working","ready","failed"].includes(state))return null;
 const total=Number.isInteger(p.total)&&p.total>0?p.total:Array.isArray(p.shots)?p.shots.length:null;
 const completed=Number.isInteger(p.completed)&&p.completed>=0&&p.completed<=total?p.completed:null;
 let step=state==="queued"?"En cola":state==="failed"?"Producción detenida":state==="ready"?"Video terminado":p.phase==="render"?"Animando escenas":p.phase==="montage"?"Montando MP4 y subtítulos":p.phase==="verify"?"Almacenando y verificando MP4":"Generando narración";
 const title=titles[row.id]||"Documental del motor propio";
 const result={id,state,step,title,duration:state==="ready"?p.duration??null:null,...(total!==null&&completed!==null?{completed,total}:{})};
 if(state==="ready"&&withFile&&UUID.test(row.video_id||"")){
 const j=await savedJob(row.video_id);if(j?.state==="ready"&&typeof j.downloadKey==="string")return {...result,videoId:row.video_id,videoUrl:root+"/viral/jobs/"+row.video_id+"/video?key="+encodeURIComponent(j.downloadKey),library:"https://vmv-viral.vercel.app/",published:false};
 }
 return result;
}

export const OVERNIGHT_MONITOR="d6fd0000-0000-4000-8000-000000000001";
export async function overnightMonitor({db},id){
 if(id!==OVERNIGHT_MONITOR)return null;
 const rows=await db("overnight_queue_v1?select=id,title,state,progress,failure,video_id,updated_at,position&order=position.desc&limit=100");
 if(!Array.isArray(rows))throw Error("No se confirmó la cola de producción.");
 const stages={design:"Diseñando escena",repair:"Corrigiendo escena",audit:"Revisando escena",reaudit:"Verificando corrección",accepted:"Escena aprobada","approved-for-render":"Plan visual listo",blocked:"Control de calidad",start:"Preparando guion"};
 const mapped=rows.map(r=>{
  const p=r.progress||{},phase=String(p.phase||""),retry=r.state==="failed"&&["water-brian-final-authorized-v1","water-drink-camera-v2-ready","2D bounded-response recovery"].includes(r.failure);
  const state=r.state==="working"?"working":r.state==="review"&&UUID.test(r.video_id||"")?"ready":r.state==="failed"&&!retry?"failed":"queued";
  const total=Number.isInteger(p.total)&&p.total>0?p.total:null,completed=total!==null&&Number.isInteger(p.completed)&&p.completed>=0&&p.completed<=total?p.completed:null;
  const step=state==="ready"?"Video terminado":state==="failed"?"Producción detenida":retry?"Reintento autorizado; en espera":r.state==="prepared"?"Escenas listas para renderizar":state==="queued"?"En cola":phase==="render"?"Animando escenas":phase==="voice"?"Generando narración":phase==="montage"?"Montando MP4 y subtítulos":phase==="verify"?"Almacenando y verificando MP4":stages[p.stage]||"Preparando producción";
  return {id:r.id,title:r.title,state,step,phase,completed,total,updatedAt:r.updated_at,videoId:state==="ready"?r.video_id:null,...(state==="failed"?{failure:String(r.failure||"Sin detalle registrado").slice(0,200)}:{})};
 });
 const counts={working:0,queued:0,ready:0,failed:0};for(const r of mapped)counts[r.state]++;
 const active=mapped.filter(r=>r.state==="working"),recent=mapped.filter(r=>r.state!=="queued").sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
 const ordered=[...active,...mapped.filter(r=>r.state==="queued"&&(r.phase||r.id==="c1-25")),...recent.filter(r=>r.state!=="working")].slice(0,15);
 const primary=active[0]||recent[0]||mapped[0];
 return {id,monitor:true,state:primary?.state||"queued",step:primary?.step||"Sin producciones",title:"VMV Viral — Producción en vivo",completed:primary?.completed??null,total:primary?.total??null,phase:primary?.phase||"",counts,items:ordered,checkedAt:new Date().toISOString(),library:"https://vmv-viral.vercel.app/?library=1",published:false};
}
