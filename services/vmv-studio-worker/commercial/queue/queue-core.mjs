import {setTimeout as delay} from "node:timers/promises";
const uuid=v=>typeof v==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
export const storageOrigin="https://zlcvigvvluvxdwmofmnw.supabase.co";
export function checkClaim(j,{allowCinema=false}={}){
 if(!j||![j.job_id,j.user_id,j.request_id,j.lease_id].every(uuid)||(j.style!=="stickman-15"&&!(allowCinema&&j.style==="cinema-dialogue"&&j.attempt===1&&j.draft?.visualMode==="cinema"))||!Number.isInteger(j.attempt)||j.attempt<1||j.attempt>3||typeof j.title!=="string"||j.draft?.requestId!==j.request_id||j.draft?.title?.trim()!==j.title)throw Error("invalid_claim");
 const path=j.user_id+"/"+j.job_id+"/"+j.lease_id+".mp4";
 if(j.media_path!==path||typeof j.upload_url!=="string")throw Error("invalid_claim");
 const u=new URL(j.upload_url);
 if(u.origin!==storageOrigin||u.pathname!=="/storage/v1/object/upload/sign/vmv-customer-videos/"+path||u.username||u.password||u.hash||u.searchParams.getAll("token").length!==1||!u.searchParams.get("token")||[...u.searchParams.keys()].some(k=>k!=="token"))throw Error("invalid_upload");
 return j;
}
export function createBroker({secret,bypass,fetcher=fetch}){
 if(typeof secret!=="string"||! /^[A-Za-z0-9_-]{43,128}$/.test(secret))throw Error("worker configuration missing");
 return async(action,args={})=>{
  const res=await fetcher("https://viral.valdyweb.com/api/commercial-worker",{method:"POST",headers:{"Authorization":"Bearer "+secret,"Content-Type":"application/json",...(bypass?{"x-vercel-protection-bypass":bypass}:{})},body:JSON.stringify({action,...args}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(20000)});
  if(!res.ok)throw Error("broker_unavailable");
  return await res.json();
 };
}
export async function processOne({broker,validate,render,upload,renderCinema,cinemaEnabled=false,sleep=delay}){
 await broker("expire");
 let raw=await broker("claim");
 if(raw.job===null&&cinemaEnabled===true&&typeof renderCinema==="function")raw=await broker("claim_cinema");
 if(raw.job===null)return "idle";
 let j;try{j=checkClaim(raw.job,{allowCinema:cinemaEnabled===true&&typeof renderCinema==="function"});}catch{return "invalid_claim";}
 const cinema=j.style==="cinema-dialogue";
 const settle=async success=>{
  for(let i=0;i<3;i++){try{const r=await broker("settle",{job_id:j.job_id,lease_id:j.lease_id,success});if(r.state===(success?"ready":"failed"))return true;}catch{}if(i<2)await sleep(1000*(i+1));}
  return false;
 };
 if(!cinema){try{validate(j.draft);}catch{return await settle(false)?"failed":"retry";}}
 let artifact;
 try{
  artifact=cinema?await renderCinema(j):await render(j.draft);
  const target=cinema?j.draft.durationSeconds:15;
  const durationValid=cinema&&target===undefined?artifact?.duration>=7.5&&artifact?.duration<=12.5:Math.abs(artifact?.duration-target)<=(cinema?0.25:0.1);
  if(!artifact||typeof artifact.file!=="string"||!Number.isInteger(artifact.bytes)||artifact.bytes<25000||artifact.bytes>50*1024*1024||!Number.isFinite(artifact.duration)||!durationValid||(cinema&&artifact.review?.dialoguePass!==true))throw Error("invalid_render");
  // An uncertain upload can still have succeeded. Only the database can confirm the object and settle.
  try{await upload(j.upload_url,artifact);}catch{}
  return await settle(true)?"ready":"retry";
 }catch{return cinema?(await settle(false)?"failed":"retry"):"retry";}finally{if(artifact?.cleanup)await artifact.cleanup().catch(()=>{});}
}
