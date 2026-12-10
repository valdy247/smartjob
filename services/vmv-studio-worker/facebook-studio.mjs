import {mkdtemp,appendFile,rm,stat,open} from "node:fs/promises";
import {createReadStream} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {randomUUID} from "node:crypto";

const PREFIX="/viral/facebook-studio";
const CHUNK=2*1024*1024, MAX=100*1024*1024, TTL=60*60*1000;
const uploads=new Map();
function reply(res,status,data){res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});res.end(JSON.stringify(data));}
function config(){const token=process.env.FACEBOOK_PAGE_ACCESS_TOKEN,page=process.env.FACEBOOK_PAGE_ID,version=process.env.FACEBOOK_API_VERSION||"v27.0";if(!token||!/^\d+$/.test(page||"")||!/^v\d+\.\d+$/.test(version))throw Error("Facebook no configurado");return {token,page,version};}
async function checked(r){const d=await r.json().catch(()=>({}));if(!r.ok||d.error){const code=d.error?.code||r.status;const err=Error("Facebook rechazó la operación ("+code+")."+([10,190,200].includes(Number(code))?" Revisa el acceso y los permisos de la página.":""));err.graph=true;throw err;}return d;}
async function graph(c,p,params,method="GET"){const u=new URL("https://graph.facebook.com/"+c.version+"/"+p);const opts={method,headers:{Authorization:"Bearer "+c.token},signal:AbortSignal.timeout(20000),redirect:"error"};if(method==="GET")for(const [k,v] of Object.entries(params||{}))u.searchParams.set(k,String(v));else{opts.headers["Content-Type"]="application/x-www-form-urlencoded";opts.body=new URLSearchParams(params);}return checked(await fetch(u,opts));}
async function bytes(req,max){const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>max)throw Error("Solicitud demasiado grande");chunks.push(chunk);}return Buffer.concat(chunks,n);}
async function data(req){try{return JSON.parse((await bytes(req,24000)).toString("utf8"));}catch{throw Error("Datos inválidos");}}
function prune(){for(const [id,j] of uploads)if(!j.lock&&j.state!=="sending"&&Date.now()-j.updated>TTL){uploads.delete(id);void rm(j.dir,{recursive:true,force:true}).catch(()=>{});}}
const cleanup=setInterval(prune,60000);cleanup.unref();
function status(j){return {id:j.id,state:j.state,received:j.received,size:j.size,mode:j.mode,scheduledAt:j.scheduledAt,videoId:j.videoId||null,postId:j.postId||null,error:j.error||null};}
function scheduleValid(t){const now=Math.floor(Date.now()/1000);return Number.isSafeInteger(t)&&t>=now+600&&t<=now+180*86400;}
async function scheduled(c){
 const fields="id,message,scheduled_publish_time,permalink_url,full_picture,attachments{media_type,type,title,target}";
 let result;
 try{result=await graph(c,c.page+"/scheduled_posts",{fields,limit:100});}
 catch(e){if(!e.graph)throw e;result=await graph(c,c.page+"/scheduled_posts",{fields:"id,message,scheduled_publish_time",limit:100});}
 const items=(result.data||[]).filter(p=>p.scheduled_publish_time).map(p=>({id:p.id,message:p.message||"",scheduledAt:Number(p.scheduled_publish_time),thumbnail:p.full_picture||null,permalink:p.permalink_url||null,mediaType:p.attachments?.data?.[0]?.media_type||p.attachments?.data?.[0]?.type||null})).sort((a,b)=>a.scheduledAt-b.scheduledAt);
 return {items,hasMore:!!result.paging?.next,source:"Meta scheduled_posts",notice:"Meta puede no devolver todos los Reels programados en esta consulta. Contrasta con el planificador de Business Suite."};
}
async function send(j,c){
 let finishing=false;
 try{
  if(j.mode==="schedule"&&!scheduleValid(j.scheduledAt))throw Error("La hora programada debe estar al menos 10 minutos en el futuro.");
  const size=(await stat(j.file)).size;if(size!==j.size)throw Error("El archivo no está completo.");
  const fh=await open(j.file,"r");try{const head=Buffer.alloc(12);await fh.read(head,0,12,0);if(head.toString("ascii",4,8)!=="ftyp")throw Error("El archivo no parece ser un MP4 válido.");}finally{await fh.close();}
  if(j.beforeStart)await j.beforeStart();
  const started=await graph(c,c.page+"/video_reels",{upload_phase:"start"},"POST");
  if(!/^\d+$/.test(String(started.video_id||"")))throw Error("Facebook no devolvió un ID de video.");
  j.videoId=String(started.video_id);
  if(j.onVideoId)await j.onVideoId(j.videoId);
  const u=new URL(started.upload_url||"https://rupload.facebook.com/video-upload/"+c.version+"/"+j.videoId);
  if(u.protocol!=="https:"||u.hostname!=="rupload.facebook.com"||!u.pathname.startsWith("/video-upload/")||u.username||u.password||u.port)throw Error("Destino de carga de Facebook inválido.");
  const stream=createReadStream(j.file);
  try{const uploaded=await checked(await fetch(u,{method:"POST",headers:{Authorization:"OAuth "+c.token,offset:"0",file_size:String(size),"Content-Length":String(size),"Content-Type":"application/octet-stream"},body:stream,duplex:"half",signal:AbortSignal.timeout(180000),redirect:"error"}));if(uploaded.success!==true)throw Error("Facebook no confirmó la carga del archivo.");}finally{stream.destroy();}
  if(j.mode==="schedule"&&!scheduleValid(j.scheduledAt))throw Error("La hora elegida quedó demasiado próxima. Selecciona una hora posterior.");
  const payload={upload_phase:"finish",video_id:j.videoId,video_state:j.mode==="schedule"?"SCHEDULED":j.mode==="draft"?"DRAFT":"PUBLISHED",description:j.description,title:j.title,is_ai_generated:String(j.ai)};
  if(j.mode==="schedule")payload.scheduled_publish_time=String(j.scheduledAt);
  if(j.beforeFinish)await j.beforeFinish();
  finishing=true;
  const done=await graph(c,c.page+"/video_reels",payload,"POST");
  if(done.success!==true)throw Error("Facebook no confirmó la solicitud de publicación.");
  j.postId=done.post_id?String(done.post_id):null;j.state="accepted";
 }catch(e){j.state=finishing&&!e.graph?"unknown":"failed";j.error=j.state==="unknown"?"No se pudo confirmar la publicación. Revisa Facebook antes de volver a enviar.":(e.graph?e.message:typeof e.message==="string"&&/^(La hora|El archivo|Facebook no|Destino)/.test(e.message)?e.message:"No se pudo completar la carga a Facebook.");}
 finally{j.updated=Date.now();await rm(j.dir,{recursive:true,force:true}).catch(()=>{});}
}
// Caller has already verified the existing private VMV server secret.
export async function handleFacebookStudio(req,res,url){
 if(url.pathname!==PREFIX&&!url.pathname.startsWith(PREFIX+"/"))return false;
 prune();const action=url.pathname.slice(PREFIX.length).replace(/^\//,"")||"schedule";
 try{
  if(req.method==="GET"&&action==="schedule"){const c=config();const profile=await graph(c,c.page,{fields:"id,name"});try{reply(res,200,{profile,...await scheduled(c)});}catch(e){reply(res,200,{profile,items:null,hasMore:false,error:e.graph?e.message:"No se pudo consultar el planificador de Facebook."});}return true;}
  if(req.method==="POST"&&action==="start"){
   config();const d=await data(req);const size=Number(d.size),mode=d.mode,scheduledAt=Number(d.scheduledAt||0);
   if(!Number.isSafeInteger(size)||size<1024||size>MAX||!/\.mp4$/i.test(String(d.name||"")))throw Error("Selecciona un archivo MP4 de hasta 100 MB.");
   if(!["schedule","publish","draft"].includes(mode))throw Error("Elige una modalidad.");
   if(mode==="schedule"&&!scheduleValid(scheduledAt))throw Error("Elige una fecha entre 10 minutos y 180 días en el futuro.");
   if(typeof d.description!=="string"||d.description.length>5000||typeof d.title!=="string"||d.title.length>255)throw Error("Título o descripción inválidos.");
   if(uploads.size>=20||[...uploads.values()].filter(j=>["receiving","sending"].includes(j.state)).length>=3){reply(res,429,{error:"Hay demasiadas cargas activas. Intenta después."});return true;}
   const id=randomUUID(),dir=await mkdtemp(path.join(tmpdir(),"vmv-facebook-"));const j={id,dir,file:path.join(dir,"upload.mp4"),size,mode,scheduledAt,description:d.description,title:d.title,ai:d.ai===true,state:"receiving",received:0,updated:Date.now(),lock:false};uploads.set(id,j);reply(res,201,status(j));return true;
  }
  if(!["chunk","finish","status"].includes(action)){reply(res,404,{error:"Operación no encontrada"});return true;}
  const j=uploads.get(url.searchParams.get("id")||"");if(!j){reply(res,404,{error:"Sesión no disponible. Si ya enviaste el video, comprueba Facebook antes de repetir."});return true;}
  if(action==="status"&&req.method==="GET"){reply(res,200,status(j));return true;}
  if(action==="chunk"&&req.method==="POST"){
   if(j.state!=="receiving"||j.lock){reply(res,409,{error:"Carga ocupada o cerrada",...status(j)});return true;}
   const offset=Number(url.searchParams.get("offset"));if(!Number.isSafeInteger(offset)||offset!==j.received){reply(res,409,{error:"Desfase de carga",...status(j)});return true;}
   j.lock=true;try{const b=await bytes(req,CHUNK);if(!b.length||j.received+b.length>j.size)throw Error("Bloque de archivo inválido");await appendFile(j.file,b);j.received+=b.length;j.updated=Date.now();reply(res,200,status(j));}finally{j.lock=false;}return true;
  }
  if(action==="finish"&&req.method==="POST"){
   if(j.state!=="receiving"){reply(res,200,status(j));return true;}
   if(j.lock||j.received!==j.size){reply(res,409,{error:"El archivo todavía no está completo",...status(j)});return true;}
   const c=config();j.state="sending";j.updated=Date.now();reply(res,202,status(j));void send(j,c);return true;
  }
  reply(res,405,{error:"Método inválido"});return true;
 }catch(e){reply(res,e.graph?502:400,{error:e.graph?e.message:/^(Selecciona|Elige|Título|Datos|Solicitud|Bloque|Facebook no configurado)/.test(String(e.message))?e.message:"No se pudo completar la solicitud."});return true;}
}

export {config as facebookConfig, graph as facebookGraph, scheduled as facebookScheduled, send as sendFacebookReel};
