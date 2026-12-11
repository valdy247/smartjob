import {createHmac} from "node:crypto";
const ENDPOINT="https://vmv-viral.vercel.app/api/youtube/connector";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateYouTubeCommand(x,now=Date.now()){
 if(!uuid.test(x?.id||"")||x.confirmed!==true||typeof x.title!=="string"||!x.title.trim()||x.title.length>100||/[<>]/.test(x.title)||typeof x.description!=="string"||Buffer.byteLength(x.description,"utf8")>5000||/[<>]/.test(x.description)||!["public","unlisted","private","scheduled"].includes(x.visibility)||typeof x.madeForKids!=="boolean"||typeof x.synthetic!=="boolean"||typeof x.notifySubscribers!=="boolean")throw Error("Confirma video, título, descripción, privacidad y audiencia antes de enviar.");
 let publishAt=null;if(x.visibility==="scheduled"){const when=Date.parse(x.publishAt);if(typeof x.publishAt!=="string"||!/(?:Z|[+-]\d{2}:\d{2})$/.test(x.publishAt)||!Number.isFinite(when)||when<now+300000||when>now+90*86400000)throw Error("Fecha futura inválida.");publishAt=new Date(when).toISOString();}
 return {id:x.id,title:x.title.trim(),description:x.description,visibility:x.visibility,publishAt,madeForKids:x.madeForKids,synthetic:x.synthetic,notifySubscribers:x.notifySubscribers,confirmed:true};
}
export async function youtubeRelay(method,data,{fetcher=fetch,secret=process.env.VMV_VIRAL_SECRET,now=Date.now()}={}){
 if(typeof secret!=="string"||secret.length<32)throw Error("YouTube no configurado.");
 const body=method==="POST"?JSON.stringify(data):"",timestamp=String(now),signature=createHmac("sha256",secret).update("vmv-youtube-connector-v1\n"+method+"\n"+timestamp+"\n"+body).digest("hex");
 try{
  const r=await fetcher(ENDPOINT,{method,headers:{"x-vmv-timestamp":timestamp,"x-vmv-signature":signature,"content-type":"application/json"},...(method==="POST"?{body}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(method==="POST"?175000:20000)});
  const d=await r.json();if(!r.ok){const messages={upload_permission:"Autoriza publicación de YouTube desde YouTube Studio de VMV.",invalid_grant:"Google requiere reconectar el canal.",wrong_channel:"El canal no corresponde a @ValdyMena.",existing_attempt:"Ya existe un intento; consulta su estado, no repitas.",invalid_media:"El archivo no pasó la verificación.",invalid_input:"Datos de publicación inválidos.",invalid_time:"Fecha inválida.",backend_unavailable:"Registro no disponible.",grant_unavailable:"No se pudo leer autorización."};return {error:messages[d.error]||"Resultado no confirmado. Consulta el registro antes de repetir."};}
  if(method==="GET")return {connected:d.connected===true,canUpload:d.canUpload===true,channel:"@ValdyMena"};
  if(data?.action==="analytics"){if(d.action!=="analytics")return {error:"Estadísticas aún no disponibles."};return {connected:d.connected===true,canUpload:d.canUpload===true,channel:d.channel??null,recent:d.recent??[],recentAvailable:d.recentAvailable===true,observedAt:d.observedAt??null,analyticsAvailable:d.analyticsAvailable===true,analytics:d.analytics??null,analyticsError:d.analyticsError??null};}
  if(d.accepted!==true||!(/^[A-Za-z0-9_-]{11}$/).test(d.id||""))return {error:"Resultado no confirmado. Consulta el registro."};
  return {accepted:true,id:d.id,url:"https://www.youtube.com/watch?v="+d.id,privacy:d.privacy??null,publishAt:d.publishAt??null,processing:d.processing??null};
 }catch{return {error:data?.action==="analytics"?"No se pudieron consultar estadísticas.":method==="POST"?"Resultado no confirmado. No repitas: consulta el registro de publicación.":"No se pudo consultar YouTube."};}
}
export async function readYouTubeReceipt(id,db){
 if(!uuid.test(id||""))throw Error("ID inválido");
 const rows=await db("youtube_uploads?video_id=eq."+id+"&select=video_id,state,youtube_id,title,privacy,publish_at,updated_at");
 return {videoId:id,receipt:rows[0]||null,scope:"Registro local de YouTube; accepted significa recibido por YouTube, no confirma visibilidad actual."};
}

// YouTube approval belongs to the explicitly confirmed upload command, not GPT Plan.
export function youtubeMediaEligible(v){
 const m=v?.metadata;
 return Boolean(uuid.test(v?.id||"")&&v.media_path===v.id+".mp4"&&["chatgpt","chatgpt_directed"].includes(m?.source)&&/^[a-f0-9]{64}$/.test(m.sha256||"")&&Number.isInteger(m.bytes)&&m.bytes>0&&m.bytes<=52428800&&(m.visualMode!=="cinema"||m.cinemaReview?.dialoguePass===true));
}
