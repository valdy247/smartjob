import {dialogueToolDefinitions,isDialogueTool,invokeDialogueTool} from "./vmv-dialogue-audio.mjs";
import {ROOM_TOOLS,readRoom,sendRoom} from "./creative-room.mjs";
import {validateGeneratedImport,assertGeneratedImport} from "./cartoon-gallery-import.mjs";
// Private, single-owner VMV Viral MCP bridge. Production requires separate owner consent; no Facebook publishing tools.
import {createMuseBridge} from "./muse-gallery-mcp.mjs";
import {randomBytes,randomUUID,createHmac,createHash,timingSafeEqual} from "node:crypto";
import {mkdtemp,rm,stat,readFile} from "node:fs/promises";
import {createWriteStream} from "node:fs";
import {tmpdir} from "node:os";
import path from "node:path";
import {Readable,Transform} from "node:stream";
import {pipeline} from "node:stream/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
const exec=promisify(execFile);
const ROOT="https://smartjob-sfv5.onrender.com",RESOURCE=ROOT+"/mcp",SCOPE="vmv:library",CALLBACK="https://chatgpt.com/connector_platform_oauth_redirect";
const DASH="https://vmv-viral.vercel.app",MAX=50*1024*1024;
const PRODUCE="vmv:produce",DRAFT="vmv:queue-draft",INSIGHTS="vmv:facebook-insights",YOUTUBE="vmv:youtube-publish",ALL_SCOPES=SCOPE+" "+PRODUCE,SUPPORTED_SCOPES=[SCOPE,PRODUCE,DRAFT,INSIGHTS,YOUTUBE];
export function requestedScope(raw){if(raw===undefined||raw==="")return ALL_SCOPES;if(typeof raw!=="string")return null;const parts=raw.trim().split(/\s+/);return parts.every(s=>SUPPORTED_SCOPES.includes(s))&&parts.includes(SCOPE)?SUPPORTED_SCOPES.filter(s=>parts.includes(s)).join(" "):null;}
const validScope=s=>typeof s==="string"&&s.length>0&&requestedScope(s)===s;
export function canProduce(scope){return validScope(scope)&&scope.split(" ").includes(PRODUCE);}
export function canDraft(scope){return validScope(scope)&&scope.split(" ").includes(DRAFT);}
export function canInsights(scope){return validScope(scope)&&scope.split(" ").includes(INSIGHTS);}
export function canYouTube(scope){return validScope(scope)&&scope.split(" ").includes(YOUTUBE);}
const b64=b=>Buffer.from(b).toString("base64url");
const random=()=>randomBytes(32).toString("base64url");
const hash=s=>createHash("sha256").update(s).digest("base64url");
function eq(a,b){if(typeof a!=="string"||typeof b!=="string")return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
function key(){const s=process.env.VMV_VIRAL_SECRET||"";if(s.length<32)throw Error("Bridge not configured");return createHmac("sha256",s).update("vmv-mcp-auth-v1").digest();}
function mac(s){return createHmac("sha256",key()).update(s).digest("base64url");}
function seal(o){const p=b64(JSON.stringify(o));return p+"."+mac(p);}
function unseal(s){if(typeof s!=="string"||s.length>1500)return null;const parts=s.split(".");if(parts.length!==2||!eq(mac(parts[0]),parts[1]))return null;try{return JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));}catch{return null;}}
function callback(s){return typeof s==="string"&&(s===CALLBACK||/^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{1,160}$/.test(s));}
function client(id){const c=unseal(id);return c?.kind==="client"&&callback(c.redirect)&&["none","client_secret_post","client_secret_basic"].includes(c.method)?c:null;}
const clientSecret=id=>mac("client:"+id);
const rates=new Map();
function clean(){const n=Date.now();for(const [k,v] of rates)if(v.exp<=n)rates.delete(k);}
const validKey=k=>typeof k==="string"&&/^[A-Za-z0-9_-]{43}$/.test(k);
const iso=n=>new Date(n).toISOString();
function sessionQuery(kind,k){if(!["pending","code","access","refresh"].includes(kind)||!validKey(k))throw Error("Invalid session key");return "mcp_oauth_sessions?kind=eq."+kind+"&token_hash=eq."+hash(k);}
async function saveSession(ctx,kind,k,payload,ttl){
 if(!validKey(k))throw Error("Invalid session key");
 await ctx.db("mcp_oauth_sessions","POST",{kind,token_hash:hash(k),payload,expires_at:iso(Date.now()+ttl)});
}
async function readSession(ctx,kind,k){
 if(!validKey(k))return null;
 const rows=await ctx.db(sessionQuery(kind,k)+"&expires_at=gt."+encodeURIComponent(iso(Date.now()))+"&select=payload&limit=1");
 return rows[0]?.payload||null;
}
async function takeSession(ctx,kind,k){
 if(!validKey(k))return null;
 const rows=await ctx.db(sessionQuery(kind,k)+"&expires_at=gt."+encodeURIComponent(iso(Date.now())),"DELETE");
 return rows[0]?.payload||null;
}
async function purgeSessions(ctx){
 await ctx.db("mcp_oauth_sessions?expires_at=lt."+encodeURIComponent(iso(Date.now())),"DELETE");
}
const cookieName=tx=>"vmv_mcp_"+hash(tx).slice(0,16);
function authorizationCookie(tx,value,maxAge){return cookieName(tx)+"="+value+"; Path=/oauth/authorize; HttpOnly; Secure; SameSite=Lax; Max-Age="+maxAge;}

function limit(req,kind,max){clean();const ip=String(req.headers["x-forwarded-for"]||req.socket?.remoteAddress||"").split(",")[0].trim().slice(0,100);const now=Date.now();for(const k of [kind+":all",kind+":"+ip]){let r=rates.get(k);if(!r){if(rates.size>=1000)return false;r={n:0,exp:now+60000};rates.set(k,r);}if(++r.n>(k.endsWith(":all")?max*5:max))return false;}return true;}
const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function reply(res,status,data,extra={}){res.writeHead(status,{...headers,"Content-Type":"application/json; charset=utf-8",...extra});res.end(JSON.stringify(data));}
function empty(res,status,extra={}){res.writeHead(status,{...headers,...extra});res.end();}
function html(res,status,body,extra={}){res.writeHead(status,{...headers,"Content-Type":"text/html; charset=utf-8","Referrer-Policy":"same-origin","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://chatgpt.com; frame-ancestors 'none'; base-uri 'none'","X-Frame-Options":"DENY",...extra});res.end(body);}
function loginPage(id,message="",scope=SCOPE){return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Conectar VMV Viral</title><style>body{font:16px system-ui;background:#f6f3ff;color:#211d32;margin:0;padding:24px}main{max-width:440px;margin:8vh auto;background:white;border-radius:20px;padding:28px;border:1px solid #ded7ed}input,button{box-sizing:border-box;font:inherit;width:100%;padding:13px;margin-top:10px;border-radius:10px;border:1px solid #b5a9cb}button{background:#6d43ed;color:white;font-weight:bold}p{line-height:1.6}small{color:#675e79}</style><main><h1>VMV Viral</h1><p>Autoriza a ChatGPT a consultar tu biblioteca privada y guardar videos MP4. '+(canProduce(scope)?'También autorizas generar narraciones y videos con IA, con cargo al presupuesto existente, y marcar videos revisados para GPT Plan. ':'')+''+(canDraft(scope)?'También autorizas consultar y ordenar borradores de GPT Plan y proponer horarios, sin enviarlos a Meta. ':'')+(canInsights(scope)?'También autorizas consultar las estadísticas de los Reels de tu página de Facebook, solo en modo lectura. ':'')+(canYouTube(scope)?'También autorizas subir o programar videos aprobados exclusivamente en tu canal de YouTube @ValdyMena, después de confirmar cada publicación en el chat. Google debe autorizar el permiso de subida por separado. ':'')+'No podrá publicar ni programar contenido en Facebook.</p><p><small>Usa el mismo token privado que utilizas en VMV Viral. No lo escribas en el chat.</small></p><form method="post" action="/oauth/authorize"><input type="hidden" name="transaction" value="'+id+'"><label>Token privado de VMV Viral<input type="password" name="owner_token" autocomplete="current-password" required maxlength="1024"></label><button>Autorizar conexión</button></form><p role="alert">'+message+'</p></main></html>';}
async function body(req,kind="json",max=64*1024){const chunks=[];let n=0;for await(const b of req){n+=b.length;if(n>max)throw Error("Request too large");chunks.push(b);}const s=Buffer.concat(chunks).toString("utf8");if(kind==="form")return Object.fromEntries(new URLSearchParams(s));return JSON.parse(s||"{}");}
function oauthAudit(stage){console.info("[vmv-oauth] "+stage);}
function oauthError(res,error,status=400){oauthAudit("error:"+error);return reply(res,status,{error});}
function codeForTransaction(tx){return mac("authorization-code:"+tx);}
function readCookie(req,tx){return validKey(tx)?String(req.headers.cookie||"").split(";").map(v=>v.trim()).find(v=>v.startsWith(cookieName(tx)+"="))?.split("=")[1]:null;}
function callbackURL(t,code){if(!callback(t.redirect))throw Error("Invalid registered callback");const dest=new URL(t.redirect);dest.searchParams.set("code",code);dest.searchParams.set("state",t.state);dest.searchParams.set("iss",ROOT);return dest.toString();}
function completionPage(dest){const escaped=dest.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
return '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VMV Viral autorizado</title><style>body{font:16px system-ui;background:#f6f3ff;color:#211d32;padding:24px}main{max-width:440px;margin:8vh auto;background:white;border-radius:20px;padding:28px;border:1px solid #ded7ed}a{display:block;text-align:center;background:#6d43ed;color:white;font-weight:bold;padding:14px;border-radius:10px;text-decoration:none}p{line-height:1.6}</style><main><h1>Acceso autorizado</h1><p>VMV Viral ha validado tu acceso. Pulsa el botón para finalizar la conexión con ChatGPT en este mismo navegador.</p><a href="'+escaped+'" rel="noreferrer">Continuar a ChatGPT</a><p>Este enlace solo sirve durante cinco minutos. No vuelvas a introducir tu token.</p></main></html>';}
async function showCompletion(ctx,req,res,tx){
 const cookie=readCookie(req,tx),code=validKey(tx)?codeForTransaction(tx):null;
 const rec=code?await readSession(ctx,"code",code):null;
 if(!rec||!cookie||!eq(rec.cookieHash,hash(cookie)))return false;
 oauthAudit("callback_page_shown");
 html(res,200,completionPage(callbackURL(rec,code)),{"Referrer-Policy":"no-referrer"});return true;
}
function unauthorized(res){return reply(res,401,{error:"invalid_token"},{"WWW-Authenticate":'Bearer resource_metadata="'+ROOT+'/.well-known/oauth-protected-resource/mcp", scope="'+SCOPE+'"'});}
async function issue(ctx,res,cid,scope=SCOPE){
 if(!validScope(scope))throw Error("Invalid scope");
 const token=random(),rt=random();
 await ctx.db("mcp_oauth_sessions","POST",[
 {kind:"access",token_hash:hash(token),payload:{client:cid,scope,aud:RESOURCE},expires_at:iso(Date.now()+3600000)},
 {kind:"refresh",token_hash:hash(rt),payload:{client:cid,scope},expires_at:iso(Date.now()+30*86400000)}]);
 return reply(res,200,{access_token:token,token_type:"Bearer",expires_in:3600,refresh_token:rt,scope});
}
function tokenClient(req,d){let id=d.client_id,secret=d.client_secret;const h=String(req.headers.authorization||"");if(h.startsWith("Basic ")){try{const raw=Buffer.from(h.slice(6),"base64").toString("utf8"),n=raw.indexOf(":");if(n<0)return null;id=decodeURIComponent(raw.slice(0,n));secret=decodeURIComponent(raw.slice(n+1));}catch{return null;}}const c=client(id);if(!c)return null;if(c.method==="none"){if(secret||h)return null;}else if(!eq(secret,clientSecret(id))||(c.method==="client_secret_basic")!==h.startsWith("Basic "))return null;return {id,c};}
async function verifyOwner(secret){if(typeof secret!=="string"||!secret||secret.length>1024||/[\r\n]/.test(secret))return false;try{const r=await fetch(DASH+"/api/videos?database=1",{headers:{Authorization:"Bearer "+secret},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(18000)});if(!r.ok)return false;return (await r.json()).connected===true;}catch{return false;}}
const IMPORT_URI="ui://vmv/import-video.html";
const PROGRESS_URI="ui://vmv/live-progress-v1.html";
const IMPORT_WIDGET="<!doctype html><html lang=\"es\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>body{font:15px system-ui;margin:0;color:inherit}main{padding:16px}button{font:inherit;border:0;border-radius:10px;padding:12px 18px;background:#6d43ed;color:white;cursor:pointer}button:disabled{opacity:.5}p{line-height:1.45}small{opacity:.75}</style><main><b>Transferencia a VMV Viral</b><p id=\"status\" role=\"status\">Selecciona el MP4 de tu biblioteca de ChatGPT para guardarlo directamente en VMV Viral. No se publicará.</p><button id=\"pick\">Seleccionar video de ChatGPT</button><input id=\"local\" type=\"file\" accept=\"video/mp4,.mp4\" hidden><p><small>Máximo 50 MB · No publica en Facebook.</small></p></main><script>\nconst $=id=>document.getElementById(id),status=$(\"status\"),button=$(\"pick\"),local=$(\"local\");let busy=false;\nfunction data(){return window.openai?.toolOutput||{};}\nfunction done(s){status.textContent=\"Video guardado en VMV Viral: \"+(s.title||s.video_id||\"MP4\")+(s.duplicate?\" (ya existía).\":\".\");button.hidden=true;}\nfunction update(){const s=data();if(s.status===\"ready\")done(s);window.openai?.notifyIntrinsicHeight?.();}\nasync function transfer(file){if(!file?.fileId)throw Error(\"No se seleccionó un archivo.\");if(file.mimeType&&file.mimeType!==\"video/mp4\"&&file.mimeType!==\"application/octet-stream\")throw Error(\"Selecciona un MP4.\");const d=data();const out=await window.openai.getFileDownloadUrl({fileId:file.fileId});const url=out?.downloadUrl;if(!url)throw Error(\"ChatGPT no devolvió un enlace de descarga.\");const r=await window.openai.callTool(\"vmv_import_download\",{download_url:url,file_id:file.fileId,file_name:file.fileName||\"video.mp4\",mime_type:file.mimeType||\"video/mp4\",title:d.title||file.fileName||\"Video de ChatGPT\",description:d.description||\"\",category:d.category||\"\"});const s=r?.structuredContent||r?.result?.structuredContent||r; if(s?.status!==\"ready\")throw Error(s?.error||\"No se confirmó la transferencia.\");done(s);}\nasync function run(work){if(busy)return;busy=true;button.disabled=true;status.textContent=\"Comprobando archivo y guardando en VMV Viral…\";try{await work();}catch(e){status.textContent=\"No se pudo guardar: \"+(e?.message||\"error desconocido\");}finally{busy=false;button.disabled=false;window.openai?.notifyIntrinsicHeight?.();}}\nbutton.onclick=()=>{if(!window.openai?.getFileDownloadUrl||!window.openai?.callTool){status.textContent=\"Esta versión de ChatGPT no ofrece acceso a archivos desde el plugin.\";return;}run(async()=>{const d=data();if(d.file_id){try{await transfer({fileId:d.file_id,fileName:d.file_name||\"video.mp4\",mimeType:\"video/mp4\"});return;}catch{}}if(window.openai.selectFiles){const files=await window.openai.selectFiles();if(!files?.length){status.textContent=\"No se seleccionó un archivo.\";return;}if(files.length!==1)throw Error(\"Selecciona un solo video.\");await transfer(files[0]);}else if(window.openai.uploadFile){local.click();status.textContent=\"Elige un video para subirlo.\"; }else throw Error(\"El selector de archivos no está disponible.\");});};\nlocal.onchange=()=>{const f=local.files?.[0];if(f)run(async()=>{if(f.size>52428800)throw Error(\"El archivo supera 50 MB.\");const r=await window.openai.uploadFile(f,{library:false});await transfer({fileId:r.fileId,fileName:f.name,mimeType:f.type});});};\nwindow.addEventListener(\"openai:set_globals\",update);update();\n</script></html>";
const fileSchema={type:"object",properties:{download_url:{type:"string"},file_id:{type:"string"},mime_type:{type:"string"},file_name:{type:"string"}},required:["download_url","file_id"],additionalProperties:false};
const fileIdValid=s=>typeof s==="string"&&s.length>=1&&s.length<=250&&!/[\s/<>]/.test(s);
function normalizeFile(f){
 if(typeof f==="string"){
  if(f.startsWith("{")){try{return normalizeFile(JSON.parse(f));}catch{}}
  if(/^https:\/\//i.test(f))return {download_url:f,file_id:"chat-file"};
  return {file_id:f};
 }
 if(f&&typeof f==="object"&&!Array.isArray(f))return {file_id:f.file_id??f.fileId,download_url:f.download_url??f.downloadUrl,file_name:f.file_name??f.fileName,mime_type:f.mime_type??f.mimeType};
 return {};
}

const schemes=[{type:"oauth2",scopes:[SCOPE]}];
const productionSchemes=[{type:"oauth2",scopes:[SCOPE,PRODUCE]}];
const directedTool=(name,title,description,inputSchema,readOnlyHint=false)=>({name,title,description,inputSchema:{type:"object",additionalProperties:false,...inputSchema},annotations:{readOnlyHint,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:productionSchemes,_meta:{securitySchemes:productionSchemes}});
const tools=[...dialogueToolDefinitions.map(t=>directedTool(...t)),...ROOM_TOOLS.map(t=>({...t,securitySchemes:schemes,_meta:{securitySchemes:schemes}})),
 {name:"vmv_connection_status",title:"Comprobar conexión VMV Viral",description:"Verifica acceso a la biblioteca privada. No crea ni publica videos.",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:schemes,_meta:{securitySchemes:schemes}},
 {name:"vmv_list_videos",title:"Consultar biblioteca VMV Viral",description:"Lista los videos terminados guardados en la biblioteca, con títulos, fechas, origen y duración.",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:30}},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:schemes,_meta:{securitySchemes:schemes}},
 {name:"vmv_import_video",title:"Guardar MP4 en VMV Viral",description:"Importa un archivo MP4 de este chat a la biblioteca privada de VMV Viral sin cambiarlo. Máximo 50 MB. Adjunta el archivo real; no envíes un sandbox path como texto. No publica ni programa en Facebook.",inputSchema:{type:"object",$defs:{OpenAIFile:fileSchema},properties:{file:{$ref:"#/$defs/OpenAIFile"},title:{type:"string",minLength:1,maxLength:160},description:{type:"string",maxLength:5000},category:{type:"string",maxLength:100}},required:["file","title"],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:schemes,_meta:{securitySchemes:schemes,"openai/fileParams":["file"],ui:{resourceUri:IMPORT_URI,visibility:["model","app"]},"openai/outputTemplate":IMPORT_URI,"openai/widgetAccessible":true,"openai/toolInvocation/invoking":"Guardando MP4 en VMV Viral","openai/toolInvocation/invoked":"Transferencia a VMV Viral finalizada"}},
 {name:"vmv_import_download",title:"Guardar archivo autorizado de ChatGPT",description:"Herramienta de la interfaz de importación. Recibe el enlace temporal autorizado por ChatGPT. No publica.",inputSchema:{type:"object",properties:{download_url:{type:"string"},file_id:{type:"string"},file_name:{type:"string"},mime_type:{type:"string"},title:{type:"string",minLength:1,maxLength:160},description:{type:"string",maxLength:5000},category:{type:"string",maxLength:100}},required:["download_url","file_id","title"],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:schemes,_meta:{securitySchemes:schemes,ui:{visibility:["app"]},"openai/visibility":"private","openai/widgetAccessible":true}}
,
 directedTool("vmv_render_directed_video","Producir video dirigido","Produce el guion exacto con Brian C y subtítulos. Para Stickman usa visualMode stickman y actores vectoriales articulados; no imágenes ni zoom como sustituto. Modo mudo sin proveedores IA: visualMode stickman, storyBible VMV-SILENT-STORY-V1:, narration es una nota de dirección (no se habla), imagePrompt JSON de escena con bg, seconds, actors, props, rain, camera, cameraTo, light. Para ilustraciones usa visualMode illustration. Para historias con movimiento real usa visualMode seedance: 6–8 escenas, narración de 45–95 palabras, storyBible común y imagePrompt de acción por escena; reserva presupuesto antes de cada clip. Usa presupuesto del propietario. No programa ni publica. Reutiliza requestId para reintentos.",{properties:{requestId:{type:"string",format:"uuid"},title:{type:"string",minLength:3,maxLength:160},caption:{type:"string",maxLength:2500},visualMode:{type:"string",enum:["illustration","stickman","seedance"]},storyBible:{type:"string",minLength:20,maxLength:650},scenes:{type:"array",minItems:3,maxItems:15,items:{type:"object",additionalProperties:false,properties:{narration:{type:"string",minLength:8,maxLength:360},imagePrompt:{type:"string",minLength:12,maxLength:650},motion:{type:"string",enum:["push","pull","pan-left","pan-right","still"]},vector:{type:"object",additionalProperties:false,properties:{background:{type:"string",enum:["city","forest","soil","room","factory","space","plain"]},pace:{type:"string",enum:["fixed","dynamic"]},shots:{type:"array",minItems:1,maxItems:8,items:{type:"integer",minimum:-1,maximum:27}},actors:{type:"array",minItems:1,maxItems:28,items:{type:"object",additionalProperties:false,properties:{kind:{type:"string",enum:["human","ant","car","plant","bird","dog","building","seed","money","rocket","sun","earth","bug","bulb","bowl","smoke","circuit","river"]},action:{type:"string",enum:["idle","walk","wave","point","carry","drive","fly","grow","fade","rise","fall","react","run","kneel","appear"]},then:{type:"string",enum:["idle","walk","wave","point","carry","drive","fly","grow","fade","rise","fall","react","run","kneel","appear"]},changeAt:{type:"number",minimum:.1,maximum:.95},color:{type:"string",enum:["teal","orange","red","blue","gray","yellow"]},x:{type:"number",minimum:-250,maximum:970},y:{type:"number",minimum:-250,maximum:1500},toX:{type:"number",minimum:-250,maximum:970},toY:{type:"number",minimum:-250,maximum:1500},scale:{type:"number",minimum:.08,maximum:3},start:{type:"number",minimum:0,maximum:1},end:{type:"number",minimum:0,maximum:1},phase:{type:"number",minimum:0,maximum:10},flip:{type:"boolean"}},required:["kind","x","y"]}}},required:["background","actors"]}},required:["narration"]}}},required:["requestId","title","scenes"]}),
 directedTool("vmv_render_cinema_pilot","Producir piloto Cinema","Produce una escena de 8–12 segundos con dos personajes adultos ficticios y 2–8 intervenciones ajustadas a la duración real del audio, voces distintas de ElevenLabs, imágenes y audio de referencia y Seedance 2.0 Mini. Conserva el sonido generado y revisa palabras; labios requieren revisión humana. Usa presupuesto existente, reserva conservadora de 1.5 USD para video, más voz, imágenes y auditoría, hasta 2 USD por piloto. No publica ni programa. Reutiliza requestId si reintentas la misma solicitud.",{properties:{requestId:{type:"string",format:"uuid"},title:{type:"string",minLength:3,maxLength:160},caption:{type:"string",maxLength:2500},scenePrompt:{type:"string",minLength:30,maxLength:650},characters:{type:"array",minItems:2,maxItems:2,items:{type:"object",additionalProperties:false,properties:{name:{type:"string",minLength:2,maxLength:40},description:{type:"string",minLength:30,maxLength:350},voice:{type:"string",enum:["adult_male","adult_female"]}},required:["name","description","voice"]}},dialogue:{type:"array",minItems:2,maxItems:8,items:{type:"object",additionalProperties:false,properties:{speaker:{type:"integer",minimum:0,maximum:1},text:{type:"string",minLength:2,maxLength:100}},required:["speaker","text"]}}},required:["requestId","title","scenePrompt","characters","dialogue"]}),
 directedTool("vmv_get_video_status","Consultar producción dirigida","Consulta el estado y etapa de un video dirigido. No genera, no publica.",{properties:{id:{type:"string",format:"uuid"}},required:["id"]},true),
 directedTool("vmv_get_finished_video","Recuperar MP4 terminado","Devuelve enlace privado al MP4 de una producción dirigida lista. No cambia su estado ni la publica.",{properties:{id:{type:"string",format:"uuid"}},required:["id"]},true),
 directedTool("vmv_approve_directed_video","Aprobar video revisado para GPT Plan","Solo después de aprobación explícita del usuario del video final. Lo habilita para GPT Plan, sin programar ni publicar.",{properties:{id:{type:"string",format:"uuid"},confirmed:{type:"boolean",const:true}},required:["id","confirmed"]})
];
// The creation and status tools render the panel; the app-only poll tool never renders a new panel.
for(const tool of tools){
 if(["vmv_render_directed_video","vmv_render_cinema_pilot","vmv_get_video_status"].includes(tool.name)){
  tool._meta={...tool._meta,ui:{resourceUri:PROGRESS_URI,visibility:["model"]},"openai/outputTemplate":PROGRESS_URI,"openai/toolInvocation/invoking":tool.name!=="vmv_get_video_status"?"Iniciando producción":"Consultando video","openai/toolInvocation/invoked":"Producción en vivo"};
 }
}
tools.push(directedTool("vmv_import_generated_video","Guardar video de Cartoon Lab","Guarda directamente un MP4 terminado en un sandbox temporal de Vercel creado para Cartoon Lab. Requiere URL temporal HTTPS, SHA-256 y tamaño exactos obtenidos del montaje. No uses este método para archivos de ChatGPT, no publica ni programa, y reutiliza el hash para evitar duplicados. Requiere permiso de producción.",{properties:{url:{type:"string",maxLength:300},sha256:{type:"string",pattern:"^[a-f0-9]{64}$"},bytes:{type:"integer",minimum:1024,maximum:MAX},title:{type:"string",minLength:1,maxLength:160},description:{type:"string",maxLength:5000}},required:["url","sha256","bytes","title"]}));
const pollTool=directedTool("vmv_poll_video_progress","Actualizar progreso del video","Consulta una producción existente y devuelve el enlace privado solo si está terminada. No genera, aprueba ni publica.",{properties:{id:{type:"string",format:"uuid"}},required:["id"]},true);
pollTool._meta={...pollTool._meta,ui:{visibility:["app"]},"openai/visibility":"private","openai/widgetAccessible":true};
tools.push(pollTool);
export function progressToolMetadata(){return tools.filter(t=>["vmv_render_directed_video","vmv_render_cinema_pilot","vmv_get_video_status","vmv_poll_video_progress"].includes(t.name));}
const draftSchemes=[{type:"oauth2",scopes:[SCOPE,DRAFT]}];
const draftNames={vmv_list_plan_drafts:"list",vmv_add_plan_draft:"add",vmv_prioritize_plan_draft:"prioritize",vmv_propose_plan_time:"propose",vmv_remove_plan_draft:"remove"};
for(const [name,title,description,action] of [
 ["vmv_list_plan_drafts","Consultar cola de preparación","Consulta borradores elegibles y registros locales de publicación; no es el calendario en vivo de Meta.","list"],
 ["vmv_add_plan_draft","Agregar video a preparación","Reincorpora un MP4 aprobado a la cola de borradores. No programa ni publica.","add"],
 ["vmv_prioritize_plan_draft","Priorizar próximo borrador","Coloca un MP4 aprobado primero entre los borradores automáticos de GPT Plan; conserva publicaciones existentes. No programa ni publica.","prioritize"],
 ["vmv_propose_plan_time","Proponer horario de borrador","Propone una fecha ISO con zona horaria para la vista previa de GPT Plan. No cambia publicaciones programadas.","propose"],
 ["vmv_remove_plan_draft","Retirar borrador","Excluye un video de la preparación sin borrar el MP4 ni cancelar publicaciones.","remove"]
]){
 const properties=action==="list"?{}:{id:{type:"string",format:"uuid"},...(action==="propose"?{when:{type:"string",format:"date-time"}}:{})};
 const required=Object.keys(properties);
 tools.push({name,title,description,inputSchema:{type:"object",properties,required,additionalProperties:false},annotations:{readOnlyHint:action==="list",destructiveHint:false,openWorldHint:false,idempotentHint:action!=="prioritize"},securitySchemes:draftSchemes,_meta:{securitySchemes:draftSchemes}});
}
const insightSchemes=[{type:"oauth2",scopes:[SCOPE,INSIGHTS]}];
tools.push({name:"vmv_facebook_insights",title:"Analizar rendimiento de Facebook",description:"Consulta métricas orgánicas reales de hasta 20 Reels recientes de la página conectada. Solo lectura; no programa, publica ni modifica nada. Las métricas ausentes no son cero.",inputSchema:{type:"object",properties:{limit:{type:"integer",minimum:1,maximum:20}},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:insightSchemes,_meta:{securitySchemes:insightSchemes}});
const youtubeSchemes=[{type:"oauth2",scopes:[SCOPE,YOUTUBE]}];
tools.push({name:"vmv_youtube_status",title:"Consultar conexión y registro de YouTube",description:"Sin id, consulta estadísticas reales de @ValdyMena, videos recientes y Analytics de los últimos 28 días cuando estén disponibles. Con id, consulta el registro local de publicación. No sube ni modifica videos. Los datos de Analytics pueden demorarse.",inputSchema:{type:"object",properties:{id:{type:"string",format:"uuid"}},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:false,idempotentHint:true},securitySchemes:youtubeSchemes,_meta:{securitySchemes:youtubeSchemes}});
tools.push({name:"vmv_youtube_publish",title:"Enviar video aprobado a YouTube",description:"Solo YouTube @ValdyMena. Antes de llamar, presenta el video exacto, título, descripción, privacidad, fecha si programado, audiencia infantil, declaración de contenido sintético realista y notificación a suscriptores; requiere confirmación explícita del propietario de esos datos y de que tiene derechos para publicar. El usuario puede editar todos los valores. Nunca usar para Facebook. Si el resultado es ambiguo, consultar vmv_youtube_status por id antes de cualquier nuevo intento. No repetir automáticamente. accepted significa recibido por YouTube, no garantiza visibilidad o procesamiento.",inputSchema:{type:"object",properties:{id:{type:"string",format:"uuid"},title:{type:"string",minLength:1,maxLength:100},description:{type:"string",maxLength:5000},visibility:{type:"string",enum:["public","unlisted","private","scheduled"]},publishAt:{type:"string",format:"date-time"},madeForKids:{type:"boolean"},synthetic:{type:"boolean"},notifySubscribers:{type:"boolean"},confirmed:{type:"boolean",const:true}},required:["id","title","description","visibility","madeForKids","synthetic","notifySubscribers","confirmed"],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:true,idempotentHint:false},securitySchemes:youtubeSchemes,_meta:{securitySchemes:youtubeSchemes}});
function result(data,isError=false){return {content:[{type:"text",text:JSON.stringify(data)}],structuredContent:data,...(isError?{isError:true}:{})};}
function fileUrl(s){if(typeof s!=="string"||s.length>12000)throw Error("No se recibió un enlace temporal válido");let u;try{u=new URL(s);}catch{throw Error("No se recibió un enlace temporal válido");}const h=u.hostname.toLowerCase();if(u.protocol!=="https:"||u.port||u.username||u.password)throw Error("El enlace de archivo no cumple las condiciones HTTPS de seguridad");if(!(h==="oaiusercontent.com"||h.endsWith(".oaiusercontent.com")||(h==="oaisdmntprcentralus.blob.core.windows.net"&&Boolean(u.searchParams.get("sig"))&&Boolean(u.searchParams.get("se"))&&Boolean(u.searchParams.get("sp")?.includes("r")))||h==="files.openai.com"||h==="files.chatgpt.com"||h==="chatgpt.com"&&u.pathname.startsWith("/backend-api/estuary/content"))){console.info("[vmv-import] blocked_host="+h.slice(0,200));throw Error("El enlace de archivo no pertenece a un dominio de archivos autorizado de OpenAI (host: "+h.slice(0,160)+")");}return u;}
let importing=false;
async function removeOwnMedia(id,dbHeaders){try{await fetch(process.env.VMV_SUPABASE_URL+"/storage/v1/object/vmv-viral-media/"+id+".mp4",{method:"DELETE",headers:dbHeaders(),signal:AbortSignal.timeout(15000),redirect:"error"});}catch{}}
async function importVideo(a,ctx,generated=null){
 const f=normalizeFile(a?.file),title=typeof a?.title==="string"?a.title.trim():"",caption=a?.description===undefined?"":a.description,category=a?.category===undefined?"":a.category;
 if(!title||title.length>160||typeof caption!=="string"||caption.length>5000||typeof category!=="string"||category.length>100)throw Error("Adjunta un MP4 real y un título válido");
 console.info("[vmv-import] input="+typeof a?.file+" id="+Boolean(f.file_id)+" url="+Boolean(f.download_url));
 if(!f.download_url)return {status:"needs_file_selection",title,description:caption,category,file_id:fileIdValid(f.file_id)?f.file_id:undefined,file_name:typeof f.file_name==="string"?f.file_name.slice(0,160):undefined,message:"ChatGPT no entregó un enlace temporal. Usa el selector de archivos del plugin; no se ha importado ningún video."};
 // The authorized download URL, not the opaque optional file identifier, grants access. The content hash identifies the imported asset.
 if(f.mime_type&& !["video/mp4","application/octet-stream"].includes(f.mime_type))throw Error("Solo se admiten archivos MP4");
 if(f.file_name&& !/\.mp4$/i.test(f.file_name))throw Error("Solo se admiten archivos MP4");
 const u=generated?generated.url:fileUrl(f.download_url);if(importing)throw Error("Ya hay una importación en curso; inténtalo después");importing=true;
 let dir,id,stored=false,registrationAttempted=false;
 try{
   dir=await mkdtemp(path.join(tmpdir(),"vmv-chat-"));const file=path.join(dir,"video.mp4");
   const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(90000)});if(!r.ok||!r.body)throw Error("El enlace temporal de ChatGPT expiró o no permitió descargar el archivo");
   if(Number(r.headers.get("content-length")||0)>MAX){await r.body.cancel();throw Error("El archivo supera el límite de 50 MB");}
   let bytes=0;const digest=createHash("sha256");
   await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,enc,cb){bytes+=chunk.length;if(bytes>MAX)return cb(Error("El archivo supera el límite de 50 MB"));digest.update(chunk);cb(null,chunk);}}),createWriteStream(file,{flags:"wx",mode:0o600}));
   if(bytes<1024)throw Error("El archivo está vacío o incompleto");const sha=digest.digest("hex");if(generated)assertGeneratedImport(generated,{sha256:sha,bytes});
   const old=await ctx.db("jobs?idempotency_key=eq."+encodeURIComponent("chat:"+sha)+"&select=id,state");if(old[0]?.state==="ready")return {status:"ready",video_id:old[0].id,duplicate:true,library:DASH+"/",message:"Este MP4 ya está guardado. No se ha creado otra copia."};
   let probe;try{const p=await exec("ffprobe",["-v","error","-show_entries","format=format_name,duration:stream=codec_type,codec_name,width,height,r_frame_rate","-of","json",file],{timeout:15000,maxBuffer:256*1024});probe=JSON.parse(p.stdout);}catch{throw Error("El archivo no se pudo reconocer como video MP4");}
   const v=probe.streams?.find(s=>s.codec_type==="video"),audio=probe.streams?.find(s=>s.codec_type==="audio"),duration=Number(probe.format?.duration);
   if(!String(probe.format?.format_name||"").split(",").includes("mp4")||!v||!audio||!Number.isFinite(duration)||duration<=0)throw Error("El archivo debe ser un MP4 válido con video y audio");
   id=randomUUID();const meta={source:"chatgpt",category:category.trim(),bytes,duration,width:v.width,height:v.height,videoCodec:v.codec_name,audioCodec:audio.codec_name,fps:v.r_frame_rate,fileName:String(f.file_name||"video.mp4").slice(0,160),...(generated?{provider:"modelslab",audioProvider:"elevenlabs",workflow:"cartoon-lab-mcp"}:{})};
   await ctx.storeVideo({id},file);stored=true;registrationAttempted=true;
   const reg=await ctx.db("rpc/register_chat_video","POST",{p_id:id,p_sha:sha,p_topic:title,p_caption:caption,p_metadata:meta,p_download_key:randomUUID()+randomUUID()});
   if(!reg?.id)throw Error("No se pudo confirmar el registro en la biblioteca");
   if(reg.duplicate===true){await removeOwnMedia(id,ctx.dbHeaders);stored=false;return {status:"ready",video_id:reg.id,duplicate:true,library:DASH+"/"};}
   return {status:"ready",video_id:reg.id,duplicate:false,title,bytes,duration,width:v.width,height:v.height,library:DASH+"/",published:false};
 }catch(e){
   // A lost registration response may still have committed. Never delete media unless the DB confirms it is unreferenced.
   if(stored&&id){let referenced=null;try{const rows=await ctx.db("videos?id=eq."+id+"&select=id");referenced=rows.some(x=>x.id===id);}catch{}if(referenced===false&&!registrationAttempted)await removeOwnMedia(id,ctx.dbHeaders);if(referenced===true)return {status:"ready",video_id:id,library:DASH+"/",published:false};}
   throw e;
 }finally{if(dir)await rm(dir,{recursive:true,force:true}).catch(()=>{});importing=false;}
}
async function invoke(name,a,ctx,session){
 if(isDialogueTool(name)){if(!canProduce(session?.scope))return result({error:"Autoriza el permiso de producción en VMV Viral."},true);const data=await invokeDialogueTool(name,a,ctx);return result(data,Boolean(data.error));}
 if(name==="room_read"){if(!validScope(session?.scope))return result({error:"Conexión privada requerida"},true);return result(await readRoom(ctx.db,a.limit??50));}
 if(name==="room_send"){if(!canProduce(session?.scope))return result({error:"Autoriza el permiso de producción."},true);return result(await sendRoom(ctx.db,"chatgpt",a));}
 if(name==="vmv_youtube_status"||name==="vmv_youtube_publish"){if(!canYouTube(session?.scope))return result({error:"Autoriza el permiso independiente de publicación de YouTube en VMV Viral."},true);try{const data=name==="vmv_youtube_status"?await ctx.youtubeStatus(a):await ctx.youtubePublish(a);return result(data,Boolean(data.error));}catch(e){return result({error:"No se pudo confirmar la operación. Consulta el registro de YouTube antes de repetir."},true);}}
 if(name==="vmv_facebook_insights"){if(!canInsights(session?.scope))return result({error:"Autoriza el permiso de estadísticas de Facebook en VMV Viral."},true);try{return result(await ctx.readFacebookInsights({limit:a?.limit}));}catch(e){return result({error:/^(Facebook no configurado|Facebook rechazó la consulta \(\d+\)|El límite de Reels)/.test(String(e.message))?String(e.message).slice(0,150):"No se pudieron consultar las estadísticas de Facebook."},true);}}
 if(Object.hasOwn(draftNames,name)){if(!canDraft(session?.scope))return result({error:"Autoriza el nuevo permiso de cola de preparación de VMV Viral."},true);try{return result(await ctx.manageDraft(draftNames[name],a));}catch(e){return result({error:String(e?.message||"No se pudo actualizar el borrador.").slice(0,240)},true);}}
 if(["vmv_render_directed_video","vmv_render_cinema_pilot","vmv_get_video_status","vmv_get_finished_video","vmv_approve_directed_video","vmv_poll_video_progress"].includes(name)){
  if(!canProduce(session?.scope))return result({error:"La conexión actual solo tiene acceso a la biblioteca. Reconecta VMV Viral y autoriza el permiso de producción."},true);
  if(name==="vmv_render_directed_video")return result(await ctx.enqueueDirected(a));
  if(name==="vmv_render_cinema_pilot")return result(await ctx.enqueueDirected({...a,visualMode:"cinema"}));
  if(name==="vmv_get_video_status")return result(await ctx.getDirectedVideo(a.id));
  if(name==="vmv_get_finished_video"||name==="vmv_poll_video_progress")return result(await ctx.getDirectedVideo(a.id,true));
  return result(await ctx.approveDirected(a.id,a.confirmed));
 }
 if(name==="vmv_connection_status"){await ctx.db("settings?select=id&limit=1");return result({connected:true,service:"VMV Viral",library:DASH+"/",permissions:["consultar biblioteca","guardar MP4",...(canProduce(session?.scope)?["producir videos","aprobar videos revisados"]:[])],productionAuthorized:canProduce(session?.scope),draftQueueAuthorized:canDraft(session?.scope),facebookPublishing:false,facebookInsightsAuthorized:canInsights(session?.scope),youtubePublishingAuthorized:canYouTube(session?.scope),maxFileBytes:MAX});}
 if(name==="vmv_list_videos"){const n=a?.limit===undefined?20:a.limit;if(!Number.isInteger(n)||n<1||n>30)throw Error("El límite debe estar entre 1 y 30");const rows=await ctx.db("videos?status=eq.ready&select=id,topic,created_at,metadata&order=created_at.desc&limit="+n);return result({videos:rows.map(v=>({id:v.id,title:v.topic,created_at:v.created_at,source:v.metadata?.source||"generator",duration:v.metadata?.duration??null,category:v.metadata?.category??null})),library:DASH+"/"});}
 if(name==="vmv_import_generated_video"){if(!canProduce(session?.scope))return result({error:"Autoriza el permiso de producción para importar videos de Cartoon Lab."},true);const generated=validateGeneratedImport(a);return result(await importVideo({file:{download_url:generated.url.href,file_name:"cartoon-lab.mp4",mime_type:"video/mp4"},title:a.title,description:a.description,category:"VMV Cartoon Lab — Pruebas"},ctx,generated));}
 if(name==="vmv_import_video")return result(await importVideo(a,ctx));
 if(name==="vmv_import_download")return result(await importVideo({...a,file:{download_url:a.download_url,file_id:a.file_id,file_name:a.file_name,mime_type:a.mime_type}},ctx));
 return result({error:"Herramienta no encontrada"},true);
}
export function createMcpBridge(ctx){
 const muse=createMuseBridge(ctx,verifyOwner);
 return async function handleMcp(req,res){
  if(await muse(req,res))return true;
  const u=new URL(req.url,"http://localhost"),p=u.pathname;
  if(!["/mcp","/oauth/register","/oauth/authorize","/oauth/token","/.well-known/oauth-authorization-server","/.well-known/oauth-protected-resource","/.well-known/oauth-protected-resource/mcp"].includes(p))return false;
  try{
   key();clean();
   if(p.startsWith("/.well-known/oauth-protected-resource")&&req.method==="GET"){reply(res,200,{resource:RESOURCE,authorization_servers:[ROOT],scopes_supported:SUPPORTED_SCOPES,bearer_methods_supported:["header"],resource_name:"VMV Viral"});return true;}
   if(p==="/.well-known/oauth-authorization-server"&&req.method==="GET"){reply(res,200,{issuer:ROOT,authorization_endpoint:ROOT+"/oauth/authorize",token_endpoint:ROOT+"/oauth/token",registration_endpoint:ROOT+"/oauth/register",response_types_supported:["code"],grant_types_supported:["authorization_code","refresh_token"],token_endpoint_auth_methods_supported:["none","client_secret_post","client_secret_basic"],code_challenge_methods_supported:["S256"],authorization_response_iss_parameter_supported:true,scopes_supported:SUPPORTED_SCOPES});return true;}
   if(p==="/oauth/register"&&req.method==="POST"){
    if(!limit(req,"register",12)){oauthError(res,"temporarily_unavailable",429);return true;}
    const d=await body(req);const redirects=d.redirect_uris,method=d.token_endpoint_auth_method||"none",scope=requestedScope(d.scope);if(!scope){oauthError(res,"invalid_scope");return true;}
    if(!Array.isArray(redirects)||redirects.length!==1||!callback(redirects[0])){oauthError(res,"invalid_redirect_uri");return true;}
    if(!["none","client_secret_post","client_secret_basic"].includes(method)){oauthError(res,"invalid_client_metadata");return true;}
    const cid=seal({kind:"client",redirect:redirects[0],method,nonce:random()});
    reply(res,201,{client_id:cid,client_id_issued_at:Math.floor(Date.now()/1000),...(method==="none"?{}:{client_secret:clientSecret(cid),client_secret_expires_at:0}),redirect_uris:redirects,token_endpoint_auth_method:method,grant_types:["authorization_code","refresh_token"],response_types:["code"],scope});return true;
   }
   if(p==="/oauth/authorize"&&req.method==="GET"){
    if(u.searchParams.has("complete")){
     if(await showCompletion(ctx,req,res,u.searchParams.get("complete")))return true;
     html(res,400,"El enlace de autorización ya se utilizó o expiró. Regresa a ChatGPT para comprobar la conexión.");return true;
    }
    if(!limit(req,"authorize",20)){oauthError(res,"temporarily_unavailable",429);return true;}
    const d=Object.fromEntries(u.searchParams),c=client(d.client_id),scope=requestedScope(d.scope);
    if(!c||!eq(c.redirect,d.redirect_uri)||d.response_type!=="code"||d.code_challenge_method!=="S256"||!/^[A-Za-z0-9_-]{43}$/.test(d.code_challenge||"")||(d.resource&&d.resource!==RESOURCE)||!scope||typeof d.state!=="string"||d.state.length>1500){oauthError(res,"invalid_request");return true;}
    const tx=random(),cookie=random();
    await purgeSessions(ctx);
    await saveSession(ctx,"pending",tx,{client:d.client_id,redirect:c.redirect,state:d.state,challenge:d.code_challenge,cookieHash:hash(cookie),scope},1200000);
    oauthAudit("pending_created");html(res,200,loginPage(tx,"",scope),{"Set-Cookie":authorizationCookie(tx,cookie,1200)});return true;
   }
   if(p==="/oauth/authorize"&&req.method==="POST"){
    if(!limit(req,"login",8)){html(res,429,"Demasiados intentos. Abre la conexión de nuevo.");return true;}
    const d=await body(req,"form",8192);
    const tx=d.transaction,t=await readSession(ctx,"pending",tx);
    const cookie=readCookie(req,tx);
    const origin=req.headers.origin,site=req.headers["sec-fetch-site"];
    if(!t){
     if(await showCompletion(ctx,req,res,tx))return true;
     oauthAudit("pending_missing");html(res,400,"La sesión de autorización expiró o ya fue utilizada. Regresa a ChatGPT para comprobar la conexión.");return true;
    }
    if(!cookie||!eq(t.cookieHash,hash(cookie))){html(res,400,"No se recibió la cookie de seguridad. Abre la conexión desde ChatGPT en el mismo navegador y permite las cookies de este sitio.");return true;}
    if((origin&&origin!=="null"&&origin!==ROOT)||site==="cross-site"||site==="same-site"){html(res,403,"Origen de autorización no permitido. Inicia una conexión nueva desde ChatGPT.");return true;}
    const ok=await verifyOwner(d.owner_token);if(!ok){html(res,401,loginPage(tx,"No se pudo verificar el acceso. Comprueba tu token.",t.scope||SCOPE));return true;}
    const claimed=await takeSession(ctx,"pending",tx);
    if(!claimed){if(await showCompletion(ctx,req,res,tx))return true;html(res,409,"La autorización ya se completó en otra ventana o expiró. Regresa a ChatGPT.");return true;}
    const code=codeForTransaction(tx);await saveSession(ctx,"code",code,{client:claimed.client,redirect:claimed.redirect,challenge:claimed.challenge,state:claimed.state,cookieHash:claimed.cookieHash,scope:claimed.scope||SCOPE},300000);
    oauthAudit("code_issued");empty(res,303,{Location:ROOT+"/oauth/authorize?complete="+encodeURIComponent(tx)});return true;
   }
   if(p==="/oauth/token"&&req.method==="POST"){
    if(!limit(req,"token",30)){oauthError(res,"temporarily_unavailable",429);return true;}
    const d=await body(req,"form",16000),cc=tokenClient(req,d);oauthAudit("token_request");if(!cc){oauthError(res,"invalid_client",401);return true;}if(d.resource&&d.resource!==RESOURCE){oauthError(res,"invalid_target");return true;}
    if(d.grant_type==="authorization_code"){
     const c=await readSession(ctx,"code",d.code);
     if(!c||!eq(c.client,cc.id)||!eq(c.redirect,d.redirect_uri)||!/^[A-Za-z0-9._~-]{43,128}$/.test(d.code_verifier||"")||!eq(c.challenge,hash(d.code_verifier))){oauthAudit(!c?"code_missing":!eq(c.client,cc.id)?"client_mismatch":!eq(c.redirect,d.redirect_uri)?"redirect_mismatch":"pkce_mismatch");oauthError(res,"invalid_grant");return true;}
     if(!await takeSession(ctx,"code",d.code)){oauthError(res,"invalid_grant");return true;}await issue(ctx,res,cc.id,c.scope||SCOPE);oauthAudit("code_exchanged");return true;
    }
    if(d.grant_type==="refresh_token"){
     const r=await readSession(ctx,"refresh",d.refresh_token);if(!r||!eq(r.client,cc.id)){oauthError(res,"invalid_grant");return true;}if(!await takeSession(ctx,"refresh",d.refresh_token)){oauthError(res,"invalid_grant");return true;}await issue(ctx,res,cc.id,r.scope||SCOPE);return true;
    }
    oauthError(res,"unsupported_grant_type");return true;
   }
   if(p!=="/mcp"){empty(res,405,{Allow:"GET, POST"});return true;}
   if(req.headers.origin&&!["https://chatgpt.com",ROOT].includes(req.headers.origin)){reply(res,403,{error:"Origin not allowed"});return true;}
   const bearer=String(req.headers.authorization||"").match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1],session=await readSession(ctx,"access",bearer);
   if(!session||session.aud!==RESOURCE||!validScope(session.scope)){unauthorized(res);return true;}
   if(req.method!=="POST"){empty(res,405,{Allow:"POST"});return true;}
   const d=await body(req),id=d.id;
   if(d.jsonrpc!=="2.0"||typeof d.method!=="string"||Array.isArray(d)){reply(res,400,{jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid Request"}});return true;}
   if(id===undefined){empty(res,202);return true;}
   let out;
   if(d.method==="initialize"){oauthAudit("mcp_initialized");const supported=["2025-03-26","2025-06-18","2025-11-25"];out={protocolVersion:supported.includes(d.params?.protocolVersion)?d.params.protocolVersion:"2025-11-25",capabilities:{tools:{listChanged:false},resources:{listChanged:false}},serverInfo:{name:"vmv-viral",version:"2.0.0"},instructions:"Private VMV Viral library and directed video production with separate owner authorization. Never schedules or publishes to Facebook. Only approve a finished video for GPT Plan after explicit user approval. Draft queue tools only prepare an uncommitted plan; no real scheduling, publishing or cancellation. Facebook insights require separate owner authorization and are read-only. YouTube-only uploads require a separate owner OAuth grant and explicit confirmation of each video and its metadata; never use the draft queue for real publishing."};}
   else if(d.method==="ping")out={};
   else if(d.method==="tools/list")out={tools};
   else if(d.method==="resources/list")out={resources:[{uri:IMPORT_URI,name:"Importar video",mimeType:"text/html;profile=mcp-app"},{uri:PROGRESS_URI,name:"Producción en vivo",mimeType:"text/html;profile=mcp-app"}]};
   else if(d.method==="resources/templates/list")out={resourceTemplates:[]};
   else if(d.method==="resources/read"&&d.params?.uri===IMPORT_URI)out={contents:[{uri:IMPORT_URI,mimeType:"text/html;profile=mcp-app",text:IMPORT_WIDGET,_meta:{ui:{csp:{connectDomains:[],resourceDomains:[]}},"openai/widgetCSP":{connect_domains:[],resource_domains:[]},"openai/widgetDescription":"Selecciona un video autorizado de ChatGPT y lo guarda en la biblioteca privada de VMV Viral."}}]};
   else if(d.method==="resources/read"&&d.params?.uri===PROGRESS_URI)out={contents:[{uri:PROGRESS_URI,mimeType:"text/html;profile=mcp-app",text:await readFile(new URL("./progress-widget.html",import.meta.url),"utf8"),_meta:{ui:{prefersBorder:true,domain:ROOT,csp:{connectDomains:[],resourceDomains:[ROOT]}},"openai/widgetCSP":{connect_domains:[],resource_domains:[ROOT],redirect_domains:[ROOT,DASH]},"openai/widgetDescription":"Muestra el progreso real del video mediante consultas autenticadas cada tres segundos mientras está visible. Al finalizar, habilita la descarga privada. No aprueba ni publica.","openai/ui":{availableDisplayModes:["inline"]}}}]};
   else if(d.method==="tools/call"){try{out=await invoke(d.params?.name,d.params?.arguments||{},ctx,session);}catch(e){const msg=String(e?.message||"");out=result({error:/^(Adjunta|Solo se|No se recibió|El enlace|El archivo|Ya hay|El límite|No se pudo confirmar|Solicitud dirigida|Escena inválida|Cada escena|La narración|Descripción social|Identificador|Video dirigido|Archivo no|El identificador|Proveedor de voz|Requiere aprobación)/.test(msg)?msg.slice(0,240):"No se pudo completar la operación de VMV Viral. Comprueba la conexión o inténtalo de nuevo."},true);}}
   else {reply(res,200,{jsonrpc:"2.0",id,error:{code:-32601,message:"Method not found"}});return true;}
   reply(res,200,{jsonrpc:"2.0",id,result:out});return true;
  }catch{if(!res.headersSent)reply(res,503,{error:"VMV MCP no disponible"});else res.end();return true;}
 };
}

