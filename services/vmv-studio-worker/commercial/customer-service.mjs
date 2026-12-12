import {validateTicket} from "./support.mjs";
import {validatePublication} from "./social-policy.mjs";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function uid(session){if(!uuid.test(session?.sub||"")||session.verified!==true)throw Error("authentication_required");return session.sub;}
function checked(result){if(result.error)throw Error("service_unavailable");return result.data;}
export function customerService(db,storage){
 // session must be constructed only by the verified OAuth/auth middleware.
 const accounts=db.from.bind(db);
 return {
 async openTicket(session,input){const user=uid(session),t=validateTicket(input);const data=checked(await db.rpc("open_ticket",{p_user:user,p_request:t.requestId,p_job:t.jobId,p_category:t.category,p_subject:t.subject,p_message:t.message}));return {ticketId:data,status:"open"};},
 async listTickets(session){return checked(await accounts("tickets").select("id,job_id,category,subject,state,created_at,updated_at").eq("user_id",uid(session)).order("updated_at",{ascending:false}).limit(50));},
 async ticketThread(session,id){const user=uid(session);if(!uuid.test(id||""))throw Error("ticket_not_found");const t=checked(await accounts("tickets").select("id,subject,state,category,created_at,updated_at").eq("id",id).eq("user_id",user).maybeSingle());if(!t)throw Error("ticket_not_found");const messages=checked(await accounts("ticket_messages").select("id,author_role,message,created_at").eq("ticket_id",t.id).order("created_at",{ascending:true}).limit(200));return {...t,messages};},
 async library(session){return checked(await accounts("jobs").select("id,state,engine,created_at,finished_at,media_bytes,media_verified_at").eq("user_id",uid(session)).order("created_at",{ascending:false}).limit(50));},
 async download(session,id){const user=uid(session);if(!uuid.test(id||""))throw Error("video_not_found");const j=checked(await accounts("jobs").select("id,media_path,media_sha256,media_verified_at").eq("id",id).eq("user_id",user).eq("state","ready").maybeSingle());if(!j?.media_verified_at||!j.media_sha256||j.media_path!==user+"/"+id+"/video.mp4")throw Error("video_not_found");const out=checked(await storage.from("vmv-commercial-private").createSignedUrl(j.media_path,300));return {url:out.signedUrl,expiresIn:300};},
 async connections(session){return checked(await accounts("social_connections").select("id,platform,destination_id,display_name,verified_at").eq("user_id",uid(session)).is("revoked_at",null));},
 async approvePublication(session,input){const user=uid(session),p=validatePublication(input);const data=checked(await db.rpc("approve_publication",{p_user:user,p_request:p.requestId,p_connection:p.connectionId,p_job:p.jobId,p_hash:p.approvalHash,p_media:p.mediaSha256,p_spec:p,p_when:p.publishAt}));return {publicationId:data,state:"approved",beta:true};}
 };
}
