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
