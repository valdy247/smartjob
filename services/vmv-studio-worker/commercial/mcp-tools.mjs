// Transport-independent tool implementation. It must receive a verified
// session from a separate commercial OAuth server, not the legacy owner MCP.
import {customerService} from "./customer-service.mjs";
import {supportedStyles,validateDraft,accountResult} from "./contract.mjs";
import {issueQuote,verifyQuote} from "./quote.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function subject(session){if(session?.verified!==true||!uuid.test(session.sub||""))throw Error("authentication_required");return session.sub;}
function unwrap(x){if(x.error)throw Error("service_unavailable");return x.data;}
export const studioResource="ui://vmv-commercial/studio-v1.html";
export const toolNames=["vmv_account","vmv_styles","vmv_draft","vmv_quote","vmv_generate","vmv_status","vmv_library","vmv_download","vmv_support_create","vmv_support_list","vmv_support_thread","vmv_social_connections","vmv_social_approve"];
export function commercialTools({db,storage,quoteKey,validateEngineSpec}){
 const customer=customerService(db,storage);
 async function account(session){
  const user=subject(session);
  const a=unwrap(await db.from("accounts").select("user_id,plan,subscription_state,paid_until,credit_balance,enabled").eq("user_id",user).maybeSingle());
  const limits=unwrap(await db.from("limits").select("admission_enabled,daily_free_per_user").eq("singleton",true).single());
  if(!a)return {status:"account_required",canGenerate:false};
  const start=new Date();start.setUTCHours(0,0,0,0);
  const x=await db.from("jobs").select("id",{count:"exact",head:true}).eq("user_id",user).eq("free_job",true).gte("created_at",start.toISOString());
  if(x.error||!Number.isInteger(x.count))throw Error("service_unavailable");
  return {...accountResult(a,Math.max(0,limits.daily_free_per_user-x.count)),canGenerate:limits.admission_enabled&&accountResult(a,Math.max(0,limits.daily_free_per_user-x.count)).canGenerate,admissionEnabled:limits.admission_enabled};
 }
 async function capabilities(session){
  subject(session);const a=await account(session);
  const rows=unwrap(await db.from("catalog").select("engine,enabled,free_allowed,max_seconds,credits_per_10s,provider_budget_cents,formats,voices,languages").eq("enabled",true));
  return supportedStyles.filter(s=>s.engine).flatMap(s=>{const c=rows.find(r=>r.engine===s.engine);if(!c||!a.admissionEnabled||(a.plan==="free"&&(!c.free_allowed||c.provider_budget_cents!==0)))return [];
  const cap={...s,available:true,durations:s.durations.filter(n=>n<=c.max_seconds),formats:s.formats.filter(x=>c.formats.includes(x)),voices:s.voices.filter(x=>c.voices.includes(x)),languages:s.languages.filter(x=>c.languages.includes(x)),creditsPer10s:a.plan==="paid"?c.credits_per_10s:0};
  return cap.durations.length&&cap.formats.length&&cap.voices.length&&cap.languages.length?[cap]:[];});
 }
 async function draft(session,input){const cap=(await capabilities(session)).find(c=>c.engine===input?.engine);return {kind:"draft",draft:validateDraft(input,cap),capability:cap};}
 return {async invoke(session,name,input={}){
  const user=subject(session);
  switch(name){
  case "vmv_account":return account(session);
  case "vmv_styles":return {styles:await capabilities(session)};
  case "vmv_draft":return draft(session,input);
  case "vmv_quote":{
   const d=await draft(session,input);
   if(typeof validateEngineSpec!=="function")throw Error("production_not_enabled");
   await validateEngineSpec(d.draft);
   return issueQuote({userId:user,draft:d.draft,capability:d.capability,credits:Math.ceil(d.draft.duration/10)*d.capability.creditsPer10s,key:quoteKey});
  }
  case "vmv_generate":{
   if(input.confirmed!==true)throw Error("approval_required");
   const q=verifyQuote({token:input.quoteToken,userId:user,key:quoteKey});
   if(typeof validateEngineSpec!=="function")throw Error("production_not_enabled");
   await validateEngineSpec(q.spec);
   return unwrap(await db.rpc("admit",{p_user:user,p_request:q.requestId,p_spec:q.spec,p_expected_credits:q.credits}));
  }
  case "vmv_status":{
   if(!uuid.test(input.id||""))throw Error("video_not_found");
   const j=unwrap(await db.from("jobs").select("id,state,created_at,started_at,finished_at,public_error,media_verified_at").eq("user_id",user).eq("id",input.id).maybeSingle());
   if(!j)throw Error("video_not_found");return j;
  }
  case "vmv_library":return customer.library(session);
  case "vmv_download":return customer.download(session,input.id);
  case "vmv_support_create":return customer.openTicket(session,input);
  case "vmv_support_list":return customer.listTickets(session);
  case "vmv_support_thread":return customer.ticketThread(session,input.id);
  case "vmv_social_connections":return customer.connections(session);
  case "vmv_social_approve":return customer.approvePublication(session,input);
  default:throw Error("unknown_tool");
  }
 }};
}
