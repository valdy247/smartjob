// Only the worker broker can grant per-stage permission or sign exact tenant objects.
const origin="https://zlcvigvvluvxdwmofmnw.supabase.co";
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const names=new Set(["dialogue.mp3","character-0.jpg","character-1.jpg"]);
export function referenceUrl(value,key,read){
 if(typeof value!=="string")throw Error("reference_denied");
 const u=new URL(value);
 if(u.origin!==origin||u.pathname!=="/storage/v1/object/"+(read?"sign/":"upload/sign/")+"vmv-customer-cinema-refs/"+key||u.username||u.password||u.hash||u.searchParams.getAll("token").length!==1||!u.searchParams.get("token")||[...u.searchParams.keys()].some(k=>k!=="token"))throw Error("invalid_reference_url");
 return u.href;
}
export function cinemaBrokerCapabilities({broker,fetcher=fetch}){
 if(typeof broker!=="function")throw Error("broker_required");
 return {
  authorizePaid:async({jobId,userId,leaseId,stage,metadata})=>{
   if(![jobId,userId,leaseId].every(uuid)||!["dialogue","reference-0","reference-1","video","audit"].includes(stage))throw Error("invalid_stage");
   const seconds=metadata?.seconds;
   if(stage==="video"&&(!Number.isInteger(seconds)||seconds<8||seconds>12))throw Error("invalid_duration");
   const r=await broker("authorize_cinema_stage",{job_id:jobId,user_id:userId,lease_id:leaseId,stage,...(stage==="video"?{seconds}:{})});
   return {allowed:r?.allowed===true};
  },
  store:{put:async(key,bytes,mime)=>{
   const parts=typeof key==="string"?key.split("/"):[];
   if(parts.length!==4||!parts.slice(0,3).every(uuid)||!names.has(parts[3])||mime!==(parts[3]==="dialogue.mp3"?"audio/mpeg":"image/jpeg")||!ArrayBuffer.isView(bytes)||bytes.byteLength<1000||bytes.byteLength>5000000)throw Error("invalid_reference");
   const [user_id,job_id,lease_id,name]=parts,args={user_id,job_id,lease_id,name};
   const signed=await broker("cinema_ref_upload",args);
   const url=referenceUrl(signed?.url,key,false);
   const response=await fetcher(url,{method:"PUT",headers:{"Content-Type":mime,"x-upsert":"false"},body:bytes,redirect:"error",signal:AbortSignal.timeout(60000)});
   if(!response.ok)throw Error("reference_upload_failed");
   const read=await broker("cinema_ref_read",args);
   return referenceUrl(read?.url,key,true);
  }}
 };
}
