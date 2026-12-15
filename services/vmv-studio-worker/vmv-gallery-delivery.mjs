// Durable handoff between rendering and the private gallery.
// One Render instance, one commercial slot. No provider calls, publication, or new schema.
import {createHash} from "node:crypto";
import {mkdir,open,readFile,rename,readdir,rm,statfs,realpath} from "node:fs/promises";
import path from "node:path";
const BUCKET="vmv-viral-media", MAX=50000000, MIN=10000;
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HASH=/^[0-9a-f]{64}$/;
const JOB=/^[a-zA-Z0-9_-]{1,120}$/;
const sha=b=>createHash("sha256").update(b).digest("hex");
const iso=()=>new Date().toISOString();
export class DeliveryStageError extends Error {
 constructor(){super("delivery_stage_failed_preserve_render");this.retainRender=true;}
}
export class DeliveryDeferred extends Error {
 constructor(id){super("delivery_pending:"+id);this.deliveryId=id;}
}
async function syncDir(p){const f=await open(p,"r");try{await f.sync();}finally{await f.close();}}
async function atomicFile(file,data){const t=file+".tmp";const f=await open(t,"w",0o600);try{await f.writeFile(data);await f.sync();}finally{await f.close();}await rename(t,file);await syncDir(path.dirname(file));}
function valid(m){
 if(m.version!==1||!ID.test(m.id)||!HASH.test(m.sha)||!Number.isSafeInteger(m.bytes)||m.bytes<MIN||m.bytes>MAX)throw Error("invalid delivery manifest");
 if(m.rpc?.p_id!==m.id||m.rpc?.p_sha!==m.sha||typeof m.rpc?.p_topic!=="string"||typeof m.rpc?.p_download_key!=="string")throw Error("invalid registration manifest");
 const t=m.target;
 if(!t||!["overnight_queue_v1","creative_room_jobs","cartoon_night_jobs"].includes(t.table))throw Error("invalid delivery table");
 if(t.table==="cartoon_night_jobs"){
  if(!JOB.test(t.batchId)||!JOB.test(t.jobId)||t.ready.state!=="ready"||!Number.isInteger(t.attempt))throw Error("invalid cartoon target");
 }else if(!JOB.test(t.jobId)||!Number.isInteger(t.attempt)||t.ready.state!=="review")throw Error("invalid day target");
 if(t.ready.video_id!==undefined||t.ready.failure&&t.ready.failure!==null)throw Error("invalid ready patch");
}
export async function deliverySpool({root=process.env.VMV_DELIVERY_SPOOL,mount=process.env.VMV_DELIVERY_MOUNT,checkMount=true}={}){
 if(!root||!path.isAbsolute(root))throw Error("persistent_delivery_spool_not_configured");
 if(checkMount){
  if(!mount||!path.isAbsolute(mount)||mount==="/"||!(root.startsWith(mount+"/")))throw Error("persistent_delivery_mount_required");
  const info=await readFile("/proc/self/mountinfo","utf8");
  if(!info.split("\n").some(l=>l.split(" ")[4]===mount))throw Error("delivery_mount_not_mounted");
 }
 await mkdir(root,{recursive:true,mode:0o700});
 const resolved=await realpath(root);
 if(resolved!==root)throw Error("delivery_spool_symlink");
 return resolved;
}
export async function requireDeliveryCapacity(root){
 const fs=await statfs(root);
 if(Number(fs.bavail)*Number(fs.bsize)<128*1024*1024)throw Error("delivery_spool_insufficient_space");
}
export async function stageDelivery(root,bytes,rpc,target){
 const m={version:1,id:rpc.p_id,sha:rpc.p_sha,bytes:bytes.length,rpc,target,tries:0,nextAt:0,createdAt:iso()};
 valid(m);if(sha(bytes)!==m.sha)throw Error("delivery_hash_mismatch");
 const final=path.join(root,m.id),tmp=final+".staging";
 try{
  await mkdir(tmp,{mode:0o700});
  await atomicFile(path.join(tmp,"final.mp4"),bytes);
  await atomicFile(path.join(tmp,"manifest.json"),JSON.stringify(m));
  await rename(tmp,final);await syncDir(root);
 }catch{throw new DeliveryStageError();}
 return m;
}
async function verifiedBlob(sb,object,m){
 // The actual object, not merely metadata, must match the already ffprobe-validated local MP4.
 const r=await sb.storage.from(BUCKET).download(object);
 if(r.error||!r.data)throw Error("storage_readback_unavailable");
 const b=r.data;
 if(b.size!==m.bytes)throw Error("storage_size_mismatch");
 const hash=createHash("sha256");for await(const chunk of b.stream())hash.update(chunk);
 if(hash.digest("hex")!==m.sha)throw Error("storage_hash_mismatch");
}
async function libraryRow(sb,id,m){
 const v=await sb.from("videos").select("id,status,media_path,metadata").eq("id",id).maybeSingle();
 if(v.error)throw Error("library_read_unavailable");
 if(!v.data)return null;
 if(v.data.status!=="ready"||v.data.metadata?.sha256!==m.sha||v.data.media_path!==id+".mp4")throw Error("library_record_conflict");
 return v.data;
}
function targetQuery(sb,t){
 let q=sb.from(t.table).select("*");
 return t.table==="cartoon_night_jobs"?q.eq("batch_id",t.batchId).eq("job_id",t.jobId):q.eq("id",t.jobId);
}
async function targetRow(sb,m){
 const r=await targetQuery(sb,m.target).maybeSingle();if(r.error||!r.data)throw Error("delivery_target_missing");return r.data;
}
function allowed(row,m){
 const t=m.target;
 if(t.table==="cartoon_night_jobs")return row.render_attempts===t.attempt&&row.final_sha===m.sha&&row.video_id===m.id&&["rendering","queued","blocked"].includes(row.state);
 return row.attempts===t.attempt&&(row.state==="working"||row.state==="failed"&&row.failure==="delivery_pending:"+m.id);
}
async function reserveCartoonFinal(sb,m){
 const t=m.target;if(t.table!=="cartoon_night_jobs")return;
 const row=await targetRow(sb,m);
 if(row.state==="ready"||row.final_sha===m.sha&&row.video_id===m.id)return;
 if(row.render_attempts!==t.attempt||row.final_sha!==null||row.video_id!==null||!["rendering","queued","blocked"].includes(row.state))throw Error("delivery_target_superseded");
 const patch={video_id:m.id,final_sha:m.sha,final_bytes:m.bytes,duration:m.rpc.p_metadata.duration};
 const r=await sb.from(t.table).update(patch).eq("batch_id",t.batchId).eq("job_id",t.jobId).eq("render_attempts",t.attempt).is("final_sha",null).is("video_id",null).in("state",["rendering","queued","blocked"]).select("video_id");
 if(r.error||r.data?.length!==1){const fresh=await targetRow(sb,m);if(!allowed(fresh,m))throw Error("delivery_reservation_unconfirmed");}
}
export async function hasPendingGalleryJob(root,batchId,jobId){
 for(const name of await readdir(root)){
  if(!ID.test(name)&&!(name.endsWith(".staging")&&ID.test(name.slice(0,-8))))continue;
  try{
   const m=JSON.parse(await readFile(path.join(root,name,"manifest.json"),"utf8"));valid(m);
   if(m.target.table==="cartoon_night_jobs"&&m.target.batchId===batchId&&m.target.jobId===jobId)return true;
  }catch{}
 }
 return false;
}
async function notifyCartoon(sb,m,outcome,id=null){
 const t=m.target;if(t.table!=="cartoon_night_jobs")return;
 const r=await sb.from("production_email_outbox").upsert({event_key:"cartoon-delivery:"+t.batchId+":"+t.jobId+":"+t.attempt+":"+outcome,job_id:t.batchId+"/"+t.jobId,outcome,attempt:t.attempt,title:m.rpc.p_topic,video_id:id,failure:outcome==="failed"?"Entrega pendiente; MP4 conservado en disco persistente. No regenerar.":null,progress:{stage:outcome==="review"?"owner-review":"gallery-delivery",duration:m.rpc.p_metadata?.duration,completed:m.rpc.p_metadata?.sceneCount,total:m.rpc.p_metadata?.sceneCount}},{onConflict:"event_key",ignoreDuplicates:true});
 if(r.error)throw Error("delivery_notification_unconfirmed");
}
async function receipt(sb,m){
 let row=await targetRow(sb,m), t=m.target;
 if(row.state===t.ready.state&&row.video_id){
  const v=await libraryRow(sb,row.video_id,m);if(!v)throw Error("delivery_receipt_missing");
  await verifiedBlob(sb,v.media_path,m);return v.id;
 }
 if(!allowed(row,m))throw Error("delivery_target_superseded");
 return null;
}
async function commitTarget(sb,m,id){
 const t=m.target;let q=sb.from(t.table).update({...t.ready,video_id:id,...(t.table==="cartoon_night_jobs"?{}:{updated_at:iso()})});
 q=t.table==="cartoon_night_jobs"?q.eq("batch_id",t.batchId).eq("job_id",t.jobId).eq("render_attempts",t.attempt).eq("final_sha",m.sha).eq("video_id",m.id).in("state",["rendering","queued","blocked"]):q.eq("id",t.jobId).eq("attempts",t.attempt).or("state.eq.working,and(state.eq.failed,failure.eq.delivery_pending:"+m.id+")");
 const r=await q.select("video_id");if(r.error||r.data?.length!==1){if(await receipt(sb,m)!==id)throw Error("delivery_receipt_write_failed");}
}
export async function completeDelivery(sb,root,m,localBytes){
 valid(m);await reserveCartoonFinal(sb,m);const already=await receipt(sb,m);
 if(already){await notifyCartoon(sb,m,"review",already);await rm(path.join(root,m.id),{recursive:true,force:true});await syncDir(root);return already;}
 const bytes=localBytes||await readFile(path.join(root,m.id,"final.mp4"));
 if(bytes.length!==m.bytes||sha(bytes)!==m.sha)throw Error("delivery_spool_corrupt");
 // Stable object name, no overwrite. If upload response is lost, the next readback reconciles it.
 const storage=sb.storage.from(BUCKET);
 let verified=false;
 try{await verifiedBlob(sb,m.id+".mp4",m);verified=true;}catch(e){if(/mismatch/.test(e.message))throw e;}
 if(!verified){
  try{await storage.upload(m.id+".mp4",bytes,{contentType:"video/mp4",upsert:false});}catch{}
  await verifiedBlob(sb,m.id+".mp4",m);
 }
 let v=await libraryRow(sb,m.id,m),id=v?.id;
 if(!id){
  const r=await sb.rpc("register_chat_video",m.rpc);
  if(r.error||!ID.test(r.data?.id||""))throw Error("registration_unconfirmed");
  id=r.data.id;v=await libraryRow(sb,id,m);if(!v)throw Error("library_record_unconfirmed");
  if(id!==m.id)await verifiedBlob(sb,v.media_path,m);
 }
 await commitTarget(sb,m,id);
 // The committed receipt and exact library bytes are verified before the local backup is removed.
 if(await receipt(sb,m)!==id)throw Error("delivery_receipt_unconfirmed");
 await notifyCartoon(sb,m,"review",id);
 await rm(path.join(root,m.id),{recursive:true,force:true});await syncDir(root);
 return id;
}
async function defer(root,m){
 m.tries=(m.tries||0)+1;m.nextAt=Date.now()+Math.min(3600000,30000*Math.pow(2,Math.min(m.tries,7)));
 await atomicFile(path.join(root,m.id,"manifest.json"),JSON.stringify(m));
}
export async function deliverGallery(sb,bytes,rpc,target){
 let root,m;
 try{root=await deliverySpool();m=await stageDelivery(root,bytes,rpc,target);}catch{throw new DeliveryStageError();}
 try{return await completeDelivery(sb,root,m,bytes);}catch{
  // After durable checkpoint, never call a generator or discard the original MP4.
  try{await notifyCartoon(sb,m,"failed");}catch{}
  try{await defer(root,m);}catch{}
  throw new DeliveryDeferred(m.id);
 }
}
export async function drainGalleryDeliveries(sb,root,{limit=2}={}){
 // A crash after fsync but before directory rename must not strand a completed handoff.
 for(const name of await readdir(root)){
  if(!name.endsWith(".staging")||!ID.test(name.slice(0,-8)))continue;
  const id=name.slice(0,-8),dir=path.join(root,name);
  try{
   const m=JSON.parse(await readFile(path.join(dir,"manifest.json"),"utf8"));valid(m);
   const bytes=await readFile(path.join(dir,"final.mp4"));
   if(m.id!==id||bytes.length!==m.bytes||sha(bytes)!==m.sha)throw Error("incomplete staging");
   await rename(dir,path.join(root,id));await syncDir(root);
  }catch{console.error("delivery_staging_needs_review",id);}
 }
 let n=0;for(const name of await readdir(root)){
  if(n>=limit)break;if(!ID.test(name))continue;
  let m;try{m=JSON.parse(await readFile(path.join(root,name,"manifest.json"),"utf8"));valid(m);if(m.id!==name)throw Error("manifest identity mismatch");}
  catch{console.error("delivery_manifest_needs_review",name);continue;}
  if(m.nextAt>Date.now())continue;n++;
  try{await completeDelivery(sb,root,m);console.log("gallery_delivery_recovered",name);}
  catch{try{await notifyCartoon(sb,m,"failed");}catch{}try{await defer(root,m);}catch{}console.error("gallery_delivery_pending",name);}
 }
 return n;
}
