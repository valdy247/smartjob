import {createHash} from "node:crypto";
const BUCKET="vmv-viral-checkpoints";
const MAX=30_000_000;
export function checkpointKey(kind,parts){
 const ext={voice:"json",seedance:"mp4",image:"jpg"}[kind];
 if(!ext)throw Error("Tipo de checkpoint inválido");
 return "v1/"+kind+"/"+createHash("sha256").update(JSON.stringify(parts)).digest("hex")+"."+ext;
}
export function createDirectedCheckpoints({base,headers,fetcher=fetch}){
 const keyOk=/^v1\/(voice|seedance|image)\/[a-f0-9]{64}\.(json|mp4|jpg)$/;
 const endpoint=(key,read=false)=>{
  if(!keyOk.test(key))throw Error("Checkpoint inválido");
  return base()+"/storage/v1/object/"+(read?"authenticated/":"")+BUCKET+"/"+key;
 };
 async function load(key){
  const r=await fetcher(endpoint(key,true),{headers:headers(),signal:AbortSignal.timeout(90000),cache:"no-store"});
  if(!r.ok){
   const e=await r.json().catch(()=>({}));
   if((r.status===404||r.status===400)&&(/object not found|not_found|not found/i.test(String(e.message||e.error||""))||String(e.statusCode)==="404"))return null;
   throw Error("No se pudo consultar el checkpoint privado ("+r.status+")");
  }
  if(!r.body||Number(r.headers.get("content-length")||0)>MAX)throw Error("Checkpoint demasiado grande");
  const reader=r.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX)throw Error("Checkpoint demasiado grande");chunks.push(Buffer.from(value));}}finally{await reader.cancel().catch(()=>{});}
  if(size===0)throw Error("Checkpoint vacío");
  return Buffer.concat(chunks,size);
 }
 async function save(key,data,mime){
  if(!Buffer.isBuffer(data)||!data.length||data.length>MAX)throw Error("Checkpoint inválido");
  for(let i=0;i<3;i++){
   try{
    const r=await fetcher(endpoint(key),{method:"POST",headers:{...headers(),"Content-Type":mime,"Content-Length":String(data.length),"x-upsert":"false"},body:data,signal:AbortSignal.timeout(90000)});
    if(r.ok)return;
    if(r.status===409||(r.status===400&&/already exists|duplicate/i.test(await r.text()))){if(await load(key))return;}
   }catch{}
  }
  const e=Error("No se pudo conservar un recurso generado; no se continuó cobrando");e.code="VMV_CHECKPOINT_WRITE";throw e;
 }
 return {load,save};
}
