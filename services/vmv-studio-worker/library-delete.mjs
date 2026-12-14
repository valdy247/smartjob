// Owner-only irreversible media removal, with retryable tombstone.
// Keep minimal accounting/publication relations; never delete external social posts.
export const strictUuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const terminal=new Set(["ready","failed","interrupted","deleted"]);
const publishActive=new Set(["queued","working","processing","uploading","publishing","scheduled","pending"]);
const result=(status,error)=>({status,body:{error}});
export async function deleteLibraryVideo({id,confirmed,db,removeMedia,removeLocal}){
 if(confirmed!==true||!strictUuid(id))return result(400,"Confirma la eliminación permanente de un video válido.");
 id=id.toLowerCase();const filter="id=eq."+id;
 const rows=await db("videos?"+filter+"&select=id,status,media_path");
 const video=rows[0];if(!video)return result(404,"Video no encontrado.");
 if(video.status==="deleted")return {status:200,body:{deleted:true,id}};
 if(!["ready","failed","deleting"].includes(video.status))return result(409,"El video está en producción.");
 const media=id+".mp4";
 if(video.media_path&&video.media_path!==media)return result(409,"Ruta de archivo no reconocida.");
 const [jobs,publications,youtube]=await Promise.all([db("jobs?video_id=eq."+id+"&select=id,state"),db("publications?video_id=eq."+id+"&select=state"),db("youtube_uploads?video_id=eq."+id+"&select=state")]);
 if(jobs.some(j=>!terminal.has(j.state))||[...publications,...youtube].some(p=>publishActive.has(p.state)))return result(409,"Existe una producción o publicación activa. Finalízala o cancélala primero.");
 // Hide from all ready-only endpoints before removing bytes. Leave retry available if storage fails.
 if(video.status!=="deleting"){
  const claimed=await db("videos?"+filter+"&status=eq."+video.status,"PATCH",{status:"deleting"});
  if(claimed.length!==1)return result(409,"El video cambió de estado. Actualiza la biblioteca.");
 }
 await removeLocal(id);
 await removeMedia(media);
 // Redact the original library entry and its job payload, retaining only the record IDs and cost references.
 for(const j of jobs){await db("jobs?id=eq."+j.id+"&video_id=eq."+id,"PATCH",{state:"deleted",data:{deleted:true}});}
 const completed=await db("videos?"+filter+"&status=eq.deleting","PATCH",{status:"deleted",media_path:null,script:null,topic:"Video eliminado",metadata:{deleted:true,deletedAt:new Date().toISOString()}});
 if(completed.length!==1)return result(409,"Actualiza la biblioteca para verificar la eliminación.");
 return {status:200,body:{deleted:true,id}};
}
