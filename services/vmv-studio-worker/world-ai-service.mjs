// Dedicated private World AI pilot. Never uses or mutates Cartoon Lab queues.
import {createHash,createHmac,randomBytes,randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {buildWorldWorkflow} from "./world-ai-prototype.mjs";
import {createCompute,ROOT} from "./world-ai-compute.mjs";
const compute=createCompute();
const sha=x=>createHash("sha256").update(x).digest("hex");
const mac=(key,value)=>createHmac("sha256",key).update(value).digest();
const enc=x=>encodeURIComponent(x).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
const active=["queued","starting","generating","saving","shutdown_attention"];
const env=()=>process.env;
const MAX=15*1024*1024, CHUNK=300*1024;
const nowISO=()=>new Date().toISOString();
function config(e=env()){
 const fields=["VMV_RUNPOD_API_KEY","VMV_R2_ACCOUNT_ID","VMV_R2_ACCESS_KEY_ID","VMV_R2_SECRET_ACCESS_KEY","VMV_R2_BUCKET"];
 const missing=fields.filter(k=>!e[k]?.trim());
 if(e.VMV_R2_ACCOUNT_ID&&!/^[a-f0-9]{32}$/.test(e.VMV_R2_ACCOUNT_ID))missing.push("invalid_r2_account");
 if(e.VMV_R2_BUCKET&&e.VMV_R2_BUCKET!=="vmv-media")missing.push("invalid_r2_bucket");
 return {enabled:e.VMV_WORLD_AI_ENABLED==="true",missing};
}
// S3 SigV4 presigned URLs. No permanent R2 credentials ever enter a browser or GPU.
export function signR2(method,key,{account,bucket,access,secret},date=new Date(),expires=600){
 if(!/^[a-f0-9]{32}$/.test(account)||!/^[a-z0-9-]{3,63}$/.test(bucket)||!access||!secret||!["GET","PUT","HEAD","DELETE"].includes(method)||expires<1||expires>3600)throw Error("r2_sign_invalid");
 const host=account+".r2.cloudflarestorage.com";
 const stamp=date.toISOString().replace(/[:-]|\.\d{3}/g,""),day=stamp.slice(0,8),scope=day+"/auto/s3/aws4_request";
 const path="/"+enc(bucket)+(key?"/"+key.split("/").map(enc).join("/"):"");
 const query={"X-Amz-Algorithm":"AWS4-HMAC-SHA256","X-Amz-Credential":access+"/"+scope,"X-Amz-Date":stamp,"X-Amz-Expires":String(expires),"X-Amz-SignedHeaders":"host"};
 const canonical=Object.entries(query).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>enc(k)+"="+enc(v)).join("&");
 const request=[method,path,canonical,"host:"+host+"\n","host","UNSIGNED-PAYLOAD"].join("\n");
 const signing=mac(mac(mac(mac("AWS4"+secret,day),"auto"),"s3"),"aws4_request");
 const signature=mac(signing,["AWS4-HMAC-SHA256",stamp,scope,sha(request)].join("\n")).toString("hex");
 return "https://"+host+path+"?"+canonical+"&X-Amz-Signature="+signature;
}
function r2(method,key,expires){const e=env();return signR2(method,key,{account:e.VMV_R2_ACCOUNT_ID,bucket:e.VMV_R2_BUCKET,access:e.VMV_R2_ACCESS_KEY_ID,secret:e.VMV_R2_SECRET_ACCESS_KEY},new Date(),expires);}
async function r2request(method,key,data,type){
 const res=await fetch(r2(method,key),{method,body:data,headers:type?{"Content-Type":type}:{},redirect:"error",signal:AbortSignal.timeout(45000)});
 if(!res.ok)throw Error("r2_"+method.toLowerCase()+"_"+res.status);return res;
}
async function putVerified(key,buf,type){
 if(!buf.length||buf.length>MAX)throw Error("invalid_media_size");
 await r2request("PUT",key,buf,type);
 const h=await r2request("HEAD",key);
 if(Number(h.headers.get("content-length"))!==buf.length)throw Error("r2_size_mismatch");
 const got=Buffer.from(await (await r2request("GET",key)).arrayBuffer());
 if(sha(got)!==sha(buf))throw Error("r2_hash_mismatch");
 return {key,bytes:buf.length,hash:sha(buf)};
}
async function verifyWritable(id){
 const key="world-ai/checks/"+id+".txt";
 try{await putVerified(key,Buffer.from("vmv-world-ai-storage-probe"),"text/plain");}
 finally{await r2request("DELETE",key);}
}
export function startPayload(deadline){return {stopAt:new Date(deadline).toISOString()};}
async function startupPreflight(){
 if(env().VMV_WORLD_AI_PREFLIGHT!=="true")return;
 const cfg=config();if(cfg.missing.length){console.info("world_ai_preflight_missing",cfg.missing.join(","));return;}
 try{await verifyWritable(randomUUID());const g=await compute.catalog();console.info("world_ai_preflight",JSON.stringify({r2Ok:true,gpuStarted:false,compatible:g.length,cheapest:g[0]?.name,rate:g[0]?.price.secure}));}catch(e){console.error("world_ai_preflight_failed",String(e?.message||"unknown").slice(0,100));}
}
async function readWorldBody(req){
 const chunks=[];let n=0;
 for await(const c of req){n+=c.length;if(n>2800000)throw Error("request_too_large");chunks.push(c);}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function deadlineCheck(deadline){if(Date.now()>=deadline-10000)throw Error("job_deadline");}
async function stopAndVerify(row){try{return await compute.terminate(row.id,row.runpod_id);}catch(e){console.error("world_ai_shutdown_failed",String(e?.message||"unknown").slice(0,100));return false;}}
const local="http://127.0.0.1:8188";
async function ready(pid,deadline){
 const exec=(cmd,t)=>compute.exec(pid,cmd,t);
 while(Date.now()<deadline-30000){
  try{const out=await exec(["python","-c","import urllib.request; print(urllib.request.urlopen('"+local+"/system_stats',timeout=3).status)"],6);if(out.trim()==="200")return;}
  catch{}await delay(5000);
 }throw Error("comfy_startup_timeout");
}
async function render(row,deadline){
 const exec=(cmd,t)=>compute.exec(row.runpod_id,cmd,t);
 const job={id:row.id,prompt:row.prompt,seed:Number(row.seed),style:"2.5D",seconds:5,width:576,height:1024};
 if(row.reference_key){
  const ext=row.reference_key.endsWith(".png")?".png":".jpg";
  job.referenceImage="world-"+row.id+ext;
  const target=ROOT+"/input/"+job.referenceImage;
  const code="import sys,urllib.request,hashlib,pathlib; b=urllib.request.urlopen(sys.argv[1],timeout=15).read(2000001); assert len(b)<=2000000 and hashlib.sha256(b).hexdigest()==sys.argv[3]; pathlib.Path(sys.argv[2]).write_bytes(b)";
  await exec(["python","-c",code,r2("GET",row.reference_key),target,row.reference_sha],20);
 }
 const workflow=buildWorldWorkflow(job);
 // A lost submit is never replayed automatically.
 const parts=JSON.stringify(workflow).match(/[\s\S]{1,1500}/gu);
 const submit=await exec(["python","-c","import json,sys,urllib.request; p=json.loads(''.join(sys.argv[2:])); r=urllib.request.Request('"+local+"/prompt',data=json.dumps({'prompt':p,'client_id':sys.argv[1]}).encode(),headers={'Content-Type':'application/json'}); print(urllib.request.urlopen(r,timeout=10).read().decode())",row.id,...parts],15);
 const id=JSON.parse(submit).prompt_id;if(!uuid(id))throw Error("comfy_submission_failed");
 let file;
 while(!file){deadlineCheck(deadline);
  const out=await exec(["python","-c","import json,sys,urllib.request; h=json.load(urllib.request.urlopen('"+local+"/history/'+sys.argv[1],timeout=5)).get(sys.argv[1],{}); print(json.dumps({'status':h.get('status',{}).get('status_str'),'outputs':h.get('outputs')}))",id],8);
  const h=JSON.parse(out);
  if(h.status&&h.status!=="success")throw Error("comfy_render_failed");
  if(h.status==="success"){
   file=h.outputs?.["11"]?.images?.[0]??h.outputs?.["11"]?.videos?.[0];
   if(!file||file.type!=="output"||file.subfolder!=="VMV-World-AI"||!new RegExp("^"+row.id+"_[0-9]+_?\\.mp4$").test(file.filename))throw Error("comfy_output_invalid");
  }else await delay(5000);
 }
 const path=ROOT+"/output/VMV-World-AI/"+file.filename;
 const stat=JSON.parse(await exec(["python","-c","import sys,os,hashlib,json; p=sys.argv[1]; n=os.path.getsize(p); assert 1024<n<=15728640; print(json.dumps({'size':n,'sha':hashlib.sha256(open(p,'rb').read()).hexdigest()}))",path],10));
 const chunks=[];
 for(let offset=0;offset<stat.size;offset+=CHUNK){deadlineCheck(deadline);
  const length=Math.min(CHUNK,stat.size-offset);
  const raw=await exec(["python","-c","import sys,base64; f=open(sys.argv[1],'rb'); f.seek(int(sys.argv[2])); print(base64.b64encode(f.read(int(sys.argv[3]))).decode())",path,String(offset),String(length)],20);
  const chunk=Buffer.from(raw.trim(),"base64");if(chunk.length!==length)throw Error("pod_chunk_invalid");chunks.push(chunk);
 }
 const buffer=Buffer.concat(chunks);
 if(buffer.length!==stat.size||sha(buffer)!==stat.sha||buffer.subarray(4,8).toString()!=="ftyp")throw Error("pod_media_invalid");
 return buffer;
}
export function validateWorldInput(x){
 if(!x||!uuid(x.id)||typeof x.prompt!=="string"||!x.prompt.trim()||x.prompt.length>2000||x.confirmCost!==true)throw Error("invalid_prompt");
 const prompt=x.prompt.trim();let reference=null;
 if(x.reference){
  if(typeof x.reference!=="string"||x.reference.length>2700000)throw Error("invalid_reference");
  const m=x.reference.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!m)throw Error("invalid_reference");const b=Buffer.from(m[2],"base64");
  const png=b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),jpg=b[0]===255&&b[1]===216&&b[2]===255;
  if(!b.length||b.length>2000000||(m[1]==="png"?!png:!jpg))throw Error("invalid_reference");
  reference={b,ext:m[1]==="png"?"png":"jpg",type:"image/"+m[1],hash:sha(b)};
 }
 return {id:x.id,prompt,reference};
}
// A batch is an owner-authorized set of 2–3 distinct clips. The parent alone owns the GPU.
export function normalizeWorldBatch(value,parentId){
 if(value==null)return null;
 if(!Array.isArray(value)||value.length<2||value.length>3)throw Error("invalid_world_batch");
 const ids=new Set([parentId]);
 return value.map(c=>{
  if(!c||!uuid(c.id)||ids.has(c.id)||typeof c.prompt!=="string"||!c.prompt.trim()||c.prompt.length>2000||!Number.isInteger(c.seed)||c.seed<0||c.seed>4294967295)throw Error("invalid_world_batch");
  ids.add(c.id);
  const base={id:c.id,prompt:c.prompt.trim(),seed:c.seed};
  if(c.output_key==="world-ai/videos/"+c.id+".mp4"&&typeof c.output_sha==="string"&&/^[a-f0-9]{64}$/.test(c.output_sha)&&Number.isInteger(c.output_bytes)&&c.output_bytes>0&&c.output_bytes<=MAX){Object.assign(base,{output_key:c.output_key,output_sha:c.output_sha,output_bytes:c.output_bytes});}
  return base;
 });
}
export function worldBatchDeadline(count,now=Date.now()){
 if(!Number.isInteger(count)||count<1||count>3)throw Error("invalid_world_batch");
 return now+count*15*60*1000;
}
export function worldBatchViews(row){
 const clips=normalizeWorldBatch(row.batch_clips,row.id);
 if(!clips)return [row];
 const final=!active.includes(row.status);
 return clips.map((clip,i)=>{
  const complete=!!clip.output_key;
  let status,error=null;
  if(final){status=complete&&row.gpu_off?"ready":"failed";error=status==="failed"?(row.error_code||"generation_failed"):null;}
  else if(row.status==="shutdown_attention"){status="shutdown_attention";error=row.error_code;}
  else if(complete)status="saving";
  else if(i===Number(row.batch_index??0))status=row.status;
  else status="queued";
  return {...row,id:clip.id,prompt:clip.prompt,status,error_code:error,output_key:clip.output_key??null,output_bytes:clip.output_bytes??null,batch_id:row.id,batch_position:i+1,batch_total:clips.length,batch_saved:complete};
 });
}

export function createWorldAIHandler({db,json}){
 let running=false;
 const get=async id=>(await db("world_ai_jobs?id=eq."+id+"&select=*"))[0];
 const patch=async(id,expected,p)=>{const a=await db("world_ai_jobs?id=eq."+id+"&status=eq."+expected,"PATCH",{...p,updated_at:nowISO()});if(a.length!==1)throw Error("world_job_conflict");return a[0];};
 const present=x=>({id:x.id,prompt:x.prompt,status:x.status,createdAt:x.created_at,gpuOff:x.gpu_off,error:x.error_code,videoUrl:x.status==="ready"&&x.output_key?r2("GET",x.output_key,3600):null,bytes:x.output_bytes,gpuModel:x.gpu_model,gpuRate:x.gpu_rate,batchId:x.batch_id,batchPosition:x.batch_position,batchTotal:x.batch_total,batchSaved:x.batch_saved??false});
 async function processRow(row){
  let batch;try{batch=normalizeWorldBatch(row.batch_clips,row.id);}catch{
   await patch(row.id,"queued",{status:"failed",gpu_off:true,error_code:"invalid_world_batch"});return;
  }
  // Only queued rows with no previously-produced clips may start a paid session.
  if(batch?.some(c=>c.output_key)){await patch(row.id,"queued",{status:"failed",gpu_off:true,error_code:"invalid_world_batch"});return;}
  let allocationAttempted=false,error=null,result=null;
  const deadline=worldBatchDeadline(batch?.length??1);
  row=await patch(row.id,"queued",{status:"starting",deadline:new Date(deadline).toISOString(),...(batch?{batch_index:0}:{})});
  try{
   await verifyWritable(row.id);
   allocationAttempted=true;
   await compute.allocate(row.id,deadline,async p=>{
    row=await patch(row.id,row.status,{runpod_id:p.id,gpu_model:p.gpu?.id,gpu_rate:p.cost});
   });
   await ready(row.runpod_id,deadline);
   const clips=batch??[{id:row.id,prompt:row.prompt,seed:Number(row.seed)}];
   for(let i=0;i<clips.length;i++){
    deadlineCheck(deadline);
    const clip=clips[i];
    row=await patch(row.id,row.status,{status:"generating",...(batch?{batch_index:i}:{})});
    const run=batch?{...row,...clip,reference_key:null,reference_sha:null}:row;
    // Never overlap or replay a generation, even on failure. Reuse the one running ComfyUI.
    const video=await render(run,Math.min(deadline,Date.now()+15*60*1000));
    row=await patch(row.id,row.status,{status:"saving"});
    deadlineCheck(deadline);
    const stored=await putVerified("world-ai/videos/"+clip.id+".mp4",video,"video/mp4");
    const metadata={output_key:stored.key,output_sha:stored.hash,output_bytes:stored.bytes};
    if(batch){batch[i]={...clip,...metadata};row=await patch(row.id,row.status,{batch_clips:batch});}
    else row=await patch(row.id,row.status,metadata);
    result=stored;
   }
  }catch(e){error=String(e?.message||"generation_failed").slice(0,100);}
  finally{
   const off=allocationAttempted?await stopAndVerify(row):true;
   if(allocationAttempted&&(!off||error==="runpod_create_uncertain")){await patch(row.id,row.status,{status:"shutdown_attention",error_code:error==="runpod_create_uncertain"?"runpod_create_uncertain":"gpu_shutdown_unverified"});return;}
   const complete=batch?batch.every(c=>c.output_key):!!result;
   await patch(row.id,row.status,{status:complete&&!error&&off?"ready":"failed",gpu_off:off,error_code:error||(complete?null:"generation_failed")});
  }
 }
 async function tick(){
  if(running||config().missing.length)return;
  running=true;
  try{
   const rows=await db("world_ai_jobs?status=in.(queued,starting,generating,saving,shutdown_attention)&order=created_at.asc&limit=1");
   const row=rows[0];if(!row)return;
   if(row.status==="queued"){if(config().enabled)await processRow(row);return;}
   // Only expired jobs are reclaimed. Never re-submit a paid generation.
   if((row.status==="shutdown_attention"&&row.error_code!=="runpod_create_uncertain")||Date.parse(row.deadline)<Date.now()-30000){
    const off=await stopAndVerify(row);if(off){let complete=!!row.output_key;try{const batch=normalizeWorldBatch(row.batch_clips,row.id);if(batch)complete=batch.every(c=>c.output_key);}catch{complete=false;}await patch(row.id,row.status,{status:complete?"ready":"failed",gpu_off:true,error_code:complete?null:(row.error_code||"interrupted_job")});}
   }
  }catch(e){console.error("world_ai_tick_failed",String(e?.message||e).slice(0,100));}
  finally{running=false;}
 }
 const timer=setInterval(()=>{void tick();},5000);timer.unref?.();
 if(env().VMV_WORLD_AI_PREFLIGHT==="true")void startupPreflight();
 return async function handle(req,res,url){
  if(url.pathname!=="/viral/world-ai")return false;
  const cfg=config();
  try{
   if(req.method==="GET"){
    if(cfg.missing.length||!cfg.enabled){json(res,200,{enabled:false,missing:cfg.missing,jobs:[]});return true;}
    const rows=await db("world_ai_jobs?select=*&order=created_at.desc&limit=30");
    let gpu="EXITED";const current=rows.find(x=>active.includes(x.status));if(current){try{const pods=await compute.find(current.id);gpu=pods.some(p=>["RUNNING","STARTING","PROVISIONING"].includes(p.status))?"RUNNING":current.status==="shutdown_attention"?"unknown":"EXITED";}catch{gpu="unknown";}}
    json(res,200,{enabled:true,gpu,jobs:rows.flatMap(worldBatchViews).map(present)});return true;
   }
   if(req.method!=="POST"){json(res,405,{error:"method_not_allowed"});return true;}
   if(!cfg.enabled||cfg.missing.length){json(res,503,{error:"world_ai_not_configured",missing:cfg.missing});return true;}
   let input;try{input=validateWorldInput(await readWorldBody(req));}catch{json(res,400,{error:"invalid_prompt_or_reference"});return true;}
   const old=await get(input.id);
   if(old){if(old.prompt!==input.prompt||old.reference_sha!==(input.reference?.hash??null)){json(res,409,{error:"request_conflict"});return true;}json(res,200,{job:present(old)});return true;}
   if((await db("world_ai_jobs?status=in.(queued,starting,generating,saving,shutdown_attention)&select=id&limit=1")).length){json(res,409,{error:"world_ai_busy"});return true;}
   await verifyWritable(input.id);
   let ref=null;if(input.reference){ref=await putVerified("world-ai/input/"+input.id+"-"+input.reference.hash+"."+input.reference.ext,input.reference.b,input.reference.type);}
   try{
    const a=await db("world_ai_jobs","POST",{id:input.id,prompt:input.prompt,seed:randomBytes(4).readUInt32BE(),reference_key:ref?.key??null,reference_sha:ref?.hash??null,status:"queued"});
    json(res,202,{job:present(a[0])});
   }catch{const found=await get(input.id);if(found&&found.prompt===input.prompt&&found.reference_sha===(input.reference?.hash??null))json(res,200,{job:present(found)});else json(res,409,{error:"world_ai_busy"});}
   return true;
  }catch{json(res,503,{error:"world_ai_unavailable"});return true;}
 };
}
