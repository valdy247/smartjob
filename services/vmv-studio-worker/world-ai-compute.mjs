// Private, disposable World AI pods. No other RunPod workloads are touched.
import { setTimeout as delay } from "node:timers/promises";
export const WORLD_VOLUME="cmxqph8wx000007i71tay3vzq";
export const MAX_RATE=1, MIN_VRAM=24, MIN_RAM=40, CUDA="13.2";
export const ROOT="/workspace/vmv-world-ai/ComfyUI";
const IMAGE="runpod/pytorch:3.1.0-cu1320-torch280-ubuntu2404";
const stock={HIGH:3,MEDIUM:2,LOW:1};
const nameFor=id=>"vmv-world-ai-job-"+id;
const supported=/^(NVIDIA (?:GeForce RTX (?:30|40|50)|RTX (?:A[456]|PRO )|A(?:40|100)|L(?:4|40)|H(?:100|200)))/;
export function rankGpus(gpus){
 return gpus.filter(g=>g.manufacturer==="NVIDIA"&&supported.test(g.id)&&!g.id.includes("MIG")&&g.secure===true&&g.memory>=MIN_VRAM&&stock[g.availability]&&Number.isFinite(g.price?.secure)&&g.price.secure>0&&g.price.secure<=MAX_RATE&&g.cudaVersions?.some(v=>v.version===CUDA&&v.available===true))
 .sort((a,b)=>a.price.secure-b.price.secure||stock[b.availability]-stock[a.availability]||b.memory-a.memory||a.id.localeCompare(b.id));
}
// Only immutable model weights and the source archive live on object-backed global storage.
// Copy them to local disk before use: torch mmap, venv, and video writes need full POSIX behavior.
export const bootScript=`set -euo pipefail
export PYTHONUNBUFFERED=1 PIP_DISABLE_PIP_VERSION_CHECK=1
ROOT=/workspace/vmv-world-ai
mkdir -p "$ROOT/ComfyUI"
python - <<'PY'
import hashlib,json,pathlib,shutil
src=pathlib.Path("/models/world-ai-v1")
dst=pathlib.Path("/workspace/vmv-world-ai")
manifest=json.loads((src/"manifest.json").read_text())
required=["ComfyUI.tar.gz","diffusion_models/wan2.2_ti2v_5B_fp16.safetensors","vae/wan2.2_vae.safetensors","text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors"]
assert set(manifest["files"])==set(required)
for name in required:
 target=dst/name if name.endswith(".tar.gz") else dst/"weights"/name
 target.parent.mkdir(parents=True,exist_ok=True)
 h=hashlib.sha256(); n=0
 with (src/name).open("rb") as f,target.open("wb") as o:
  while True:
   b=f.read(8*1024*1024)
   if not b:break
   h.update(b);n+=len(b);o.write(b)
 info=manifest["files"][name]
 assert n==info["bytes"] and h.hexdigest()==info["sha256"],name
 print("Verified",name,flush=True)
PY
tar -xzf "$ROOT/ComfyUI.tar.gz" -C "$ROOT/ComfyUI" --strip-components=1
cd "$ROOT/ComfyUI"
for kind in diffusion_models vae text_encoders; do
 mkdir -p "models/$kind"
 mv "$ROOT/weights/$kind/"*.safetensors "models/$kind/"
done
python -m venv --system-site-packages "$ROOT/venv"
"$ROOT/venv/bin/python" -m pip install --no-cache-dir -r requirements.txt
"$ROOT/venv/bin/python" -c 'import torch; assert torch.cuda.is_available(); assert torch.cuda.get_device_properties(0).total_memory>23*1024**3; print(torch.ones(1,device="cuda"))'
exec "$ROOT/venv/bin/python" main.py --listen 127.0.0.1 --port 8188
`;
function reason(code,body){
 const msg=[body?.title,body?.detail,body?.message,body?.error,body?.error?.message,body?.error?.detail,typeof body==="string"?body:""].filter(x=>typeof x==="string").join(" ").toLowerCase();
 if(/insufficient (fund|balance|credit)|not enough (fund|balance|credit)|balance too low/.test(msg))return "runpod_insufficient_balance";
 if(code===401||code===403)return "runpod_access_denied";
 if(/(?:no|not enough|insufficient|unavailable|out of) (?:available )?(?:gpu|capacity|stock)|(?:gpu|capacity|stock).{0,35}(?:unavailable|not available|not enough)|could not (?:place|deploy|find.*gpu)|no (?:available )?(?:machines|hosts|workers)|unable to find (?:a |any )?(?:machine|host|gpu)/.test(msg))return "runpod_capacity";
 return "runpod_http_"+code;
}
export function createCompute({fetcher=fetch,key=()=>process.env.VMV_RUNPOD_API_KEY,volume=WORLD_VOLUME,sleep=delay}={}){
 async function request(path,method="GET",data,idem){
  let res;try{res=await fetcher("https://api.runpod.io/v2/"+path,{method,headers:{Authorization:"Bearer "+key(),"Content-Type":"application/json",...(idem?{"Idempotency-Key":idem}:{})},body:data===undefined?undefined:JSON.stringify(data),redirect:"error",signal:AbortSignal.timeout(35000)});}catch{throw Error("runpod_connection_uncertain");}
  const raw=await res.text();let value=null;try{value=raw?JSON.parse(raw):null;}catch{value=raw;}
  if(!res.ok){const e=Error(reason(res.status,value));e.status=res.status;throw e;}
  return value;
 }
 async function catalog(){
  const result=[];let cursor;do{
   const url="catalog/gpus?include=AVAILABILITY&product=POD&cloud=SECURE&count=1&cudaVersions="+CUDA+"&minRamPerGpu="+MIN_RAM+"&minVcpuCountPerGpu=4&limit=100"+(cursor?"&cursor="+encodeURIComponent(cursor):"");
   const out=await request(url);if(!Array.isArray(out?.gpus))throw Error("runpod_catalog_invalid");result.push(...out.gpus);cursor=out.pagination?.nextCursor;
  }while(cursor);
  return rankGpus(result);
 }
 function owns(p,id){return p?.name===nameFor(id)&&p.mounts?.global?.some(m=>m.path==="/models"&&m.volumeId===volume)&&typeof p.id==="string";}
 async function find(id){
  const result=[];let cursor;do{
   const out=await request("pods?limit=100"+(cursor?"&cursor="+encodeURIComponent(cursor):""));if(!Array.isArray(out?.pods))throw Error("runpod_pods_invalid");
   result.push(...out.pods.filter(p=>owns(p,id)));cursor=out.pagination?.nextCursor;
  }while(cursor);return result;
 }
 async function get(pid){return request("pods/"+encodeURIComponent(pid));}
 async function verify(p,id,deadline){
  if(!owns(p,id)||p.locked!==false||p.restarts?.policy!=="NEVER"||p.restarts?.terminateOnExit!==false||p.gpu?.count!==1||!Number.isFinite(p.cost)||p.cost<=0||p.cost>MAX_RATE||!Number.isFinite(Date.parse(p.stopAt))||Date.parse(p.stopAt)>deadline+1000||Date.parse(p.stopAt)<=Date.now())throw Error("runpod_guard_invalid");
  return p;
 }
 async function allocate(id,deadline,onAllocated=async()=>{}){
  const existing=await find(id);if(existing.length)throw Error("runpod_existing_job_pod");
  const candidates=await catalog();if(!candidates.length)throw Error("runpod_no_compatible_gpu");
  for(const gpu of candidates){
   if(Date.now()>=deadline-90000)throw Error("job_deadline");
   const body={name:nameFor(id),cloud:"SECURE",gpu:{id:gpu.id,count:1,allowedCudaVersions:[CUDA],minRamPerGpu:MIN_RAM,minVcpuCountPerGpu:4},image:IMAGE,disk:40,cmd:["bash","-lc",bootScript],mounts:{global:[{volumeId:volume,path:"/models"}]},ports:[],startSsh:false,startJupyter:false,restarts:{policy:"NEVER",terminateOnExit:false},stopAt:new Date(deadline).toISOString()};
   let p;
   try{p=await request("pods","POST",body,id+"-"+gpu.id.replace(/[^a-z0-9]/gi,"-"));}catch(e){
    // No replay after an uncertain create. Only an explicit capacity refusal may fall back.
    if(e.message!=="runpod_capacity"){if(!e.status||e.status>=500)throw Error("runpod_create_uncertain");throw e;}
    if((await find(id)).length)throw Error("runpod_existing_job_pod");
    continue;
   }
   // Persist identity before attempting execution; the deterministic name covers a crash before this write.
   if(!owns(p,id))throw Error("runpod_create_uncertain");
   await onAllocated(p);
   await verify(p,id,deadline);
   await verify(await get(p.id),id,deadline);
   return p;
  }
  throw Error("runpod_no_compatible_gpu");
 }
 async function terminate(id,pid){
  // Only delete the uniquely named, volume-verified, disposable pod for this paid job.
  let candidates=await find(id);
  if(pid&&!candidates.some(p=>p.id===pid)){try{const p=await get(pid);if(owns(p,id))candidates.push(p);else return false;}catch(e){if(e.status!==404)throw e;}}
  for(const p of candidates){
   try{await request("pods/"+encodeURIComponent(p.id),"DELETE");}catch(e){if(e.status!==404)throw e;}
  }
  for(let i=0;i<5;i++){
   if((await find(id)).length===0){
    let allGone=true;
    for(const p of candidates){try{const a=await get(p.id);if(a.status!=="TERMINATED")allGone=false;}catch(e){if(e.status!==404)allGone=false;}}
    if(allGone)return true;
   }
   await sleep(3000);
  }
  return false;
 }
 async function exec(pid,command,timeoutSeconds=20){
  const r=await request("pods/"+encodeURIComponent(pid)+"/exec","POST",{command,timeoutSeconds});
  if(r?.timedOut||r?.truncated||r?.exitCode!==0)throw Error("pod_exec_failed");return r.stdout;
 }
 return {catalog,allocate,terminate,exec,find,get};
}
