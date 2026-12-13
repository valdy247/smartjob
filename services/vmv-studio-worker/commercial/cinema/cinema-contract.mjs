import {audioReceipt,gatewayReceipt} from "./cinema-meter.mjs";

// Commercial Cinema boundary. Only an active lease can authorize paid operations.
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const allowedRefs=new Set(["dialogue.mp3","character-0.jpg","character-1.jpg"]);
export function cinemaIdentity(claim){
 if(!claim||![claim.user_id,claim.job_id,claim.request_id,claim.lease_id].every(uuid)||claim.style!=="cinema-dialogue"||claim.attempt!==1||claim.draft?.requestId!==claim.request_id||claim.draft?.title?.trim()!==claim.title||claim.draft?.visualMode!=="cinema")throw Error("invalid_cinema_claim");
 return {user:claim.user_id,job:claim.job_id,lease:claim.lease_id};
}
// The store is a broker-backed capability, not the private studio's Supabase credentials.
// Never allow a client-supplied key or reuse another job's references.
export function cinemaReferenceStore(identity,store){
 if(!identity||![identity.user,identity.job,identity.lease].every(uuid)||typeof store?.put!=="function")throw Error("invalid_reference_store");
 return {sign:async()=>null,put:async(key,bytes,mime)=>{
  const prefix=identity.job+"/";
  if(typeof key!=="string"||!key.startsWith(prefix))throw Error("invalid_reference");
  const name=key.slice(prefix.length);
  if(!allowedRefs.has(name)||mime!==(name==="dialogue.mp3"?"audio/mpeg":"image/jpeg")||!Number.isInteger(bytes?.length)||bytes.length<1000||bytes.length>5000000)throw Error("invalid_reference");
  return store.put(identity.user+"/"+identity.job+"/"+identity.lease+"/"+name,bytes,mime);
 }};
}
// No automatic repeat of paid calls after ambiguous provider completion. The eventual broker
// must persist a per-stage permit before the call and reject replays across leases.
export async function renderCommercialCinema({claim,dir,validate,render,store,authorizePaid,paidFetch,fluxImage,command,duration,progress,record=async()=>{},gatewayLookup}){
 const identity=cinemaIdentity(claim);
 if([validate,render,authorizePaid,paidFetch,fluxImage,command,duration,progress].some(v=>typeof v!=="function"))throw Error("missing_cinema_capability");
 const spec=validate(claim.draft);
 if(spec?.requestId!==claim.request_id||spec?.visualMode!=="cinema")throw Error("invalid_cinema_draft");
 const referenceStore=cinemaReferenceStore(identity,store);
 const allowed=new Set(["dialogue","reference-0","reference-1","video","audit"]),used=new Set();
 const permit=async(stage,metadata={})=>{
  if(!allowed.has(stage)||used.has(stage))throw Error("duplicate_paid_stage");
  used.add(stage);
  const result=await authorizePaid({jobId:identity.job,userId:identity.user,leaseId:identity.lease,stage,metadata});
  if(result?.allowed!==true)throw Error("paid_stage_denied");
 };
 let imageIndex=0,videoSeconds;
 return render(spec,dir,{jobId:identity.job,referenceStore,command,duration,progress,
  paidFetch:async(url,opts,milliseconds=null)=>{
   const stage=url==="https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128"?"dialogue":url==="https://api.openai.com/v1/audio/transcriptions"?"audit":null;
   if(!stage||opts?.method!=="POST")throw Error("unsupported_provider_call");
   await permit(stage);
   let response;
   try { response=await paidFetch(url,opts);return response; }
   finally { await record(stage,audioReceipt(response,stage==="dialogue"?"credits":"audio_ms",milliseconds)); }
  },
  fluxImage:async(...args)=>{
   const stage="reference-"+imageIndex++;
   await permit(stage);
   let result,failure;
   try {result=await fluxImage(...args);return result?.bytes??result;}
   catch(error){failure=error;throw error;}
   finally {await record(stage,await gatewayReceipt(result,failure,gatewayLookup,{units:1,unit:"images"}));}
  },
  reserveCall:async(provider,amount,metadata)=>{if(provider!=="AI Gateway"||metadata?.model!=="bytedance/seedance-2.0-mini"||!Number.isInteger(metadata?.seconds)||metadata.seconds<8||metadata.seconds>12)throw Error("unsupported_video_call");await permit("video",{model:metadata.model,seconds:metadata.seconds});videoSeconds=metadata.seconds;},
  videoReceipt:async(result,error)=>record("video",await gatewayReceipt(result,error,gatewayLookup,{units:videoSeconds,unit:"seconds"}))
 });
}
