import {ROOM_TOOLS,readRoom,sendRoom} from "./creative-room.mjs";
// Restricted Muse gallery integration. No renderer, Meta credentials, direct publishing or approval writes.
import {randomBytes,createHash,timingSafeEqual} from "node:crypto";
const ROOT="https://smartjob-sfv5.onrender.com",DB="https://sxwxxnkjvtrscslcpudy.supabase.co",BUCKET="vmv-viral-media";
const uuid=s=>typeof s==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(s);
const sha=s=>createHash("sha256").update(s).digest("hex");
const eq=(a,b)=>typeof a==="string"&&typeof b==="string"&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const h={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
function json(res,status,data,extra={}){res.writeHead(status,{...h,"Content-Type":"application/json; charset=utf-8",...extra});res.end(JSON.stringify(data));}
function html(res,status,content,extra={}){res.writeHead(status,{...h,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","X-Frame-Options":"DENY",...extra});res.end('<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VMV Viral · Muse</title><style>body{font:16px system-ui;background:#f5f4f8;color:#222;padding:24px}main{max-width:520px;margin:6vh auto;padding:28px;background:white;border-radius:18px;border:1px solid #ddd}p{line-height:1.6}input,button{font:inherit;box-sizing:border-box;width:100%;padding:12px;margin-top:10px;border:1px solid #bbb;border-radius:9px}button{background:#6544cf;color:white;border:0}button[value=revoke]{background:#72565e}code{overflow-wrap:anywhere}small{color:#555}</style><main>'+content+'</main></html>');}
async function body(req){let n=0;const b=[];for await(const c of req){n+=c.length;if(n>65536)throw Error("Request too large");b.push(c);}return Buffer.concat(b).toString("utf8");}
const rates=new Map();
function limit(req,kind,max){const now=Date.now();for(const [k,v] of rates)if(v.until<now)rates.delete(k);const ip=String(req.socket?.remoteAddress||"unknown").slice(0,100);for(const k of [kind+":global",kind+":"+ip]){if(!rates.has(k)){if(rates.size>300)return false;rates.set(k,{count:0,until:now+60000});}if(++rates.get(k).count>(k.endsWith(":global")?max*4:max))return false;}return true;}
const tool=(name,description,properties,required=[],readOnly=true)=>({name,description,inputSchema:{type:"object",properties,required,additionalProperties:false},annotations:{readOnlyHint:readOnly,destructiveHint:false,idempotentHint:true,openWorldHint:false}});
const tools=[...ROOM_TOOLS,
 tool("list_videos","List ready private gallery videos, review requirements and local Muse publication receipts. No receipt means unknown, not confirmed unpublished. Obtain owner approval for each publication.",{limit:{type:"integer",minimum:1,maximum:50},offset:{type:"integer",minimum:0,maximum:10000}}),
 tool("get_video","Get a temporary signed MP4 download for review and owner-approved external publication. Never publish without explicit owner approval.",{id:{type:"string",format:"uuid"}},["id"]),
 tool("mark_published","Record an external Facebook or Instagram post only AFTER owner approval and successful publication in Muse. Receipt is self-reported, not verified against Meta. Does not publish, approve, schedule or change the MP4.",{id:{type:"string",format:"uuid"},network:{type:"string",enum:["facebook","instagram"]},external_post_id:{type:"string",minLength:1,maxLength:200},confirmed:{type:"boolean",const:true}},["id","network","external_post_id","confirmed"],false)
];
const form='<h1>Conectar Muse</h1><p>Genera una clave exclusiva para consultar y descargar videos de tu galería privada, y registrar publicaciones realizadas externamente. No permite generar videos ni publicar en Meta desde VMV.</p><p>Usa tu token de propietario habitual de VMV Viral únicamente aquí. La nueva clave de Muse será válida durante 90 días. Generar otra revoca la anterior.</p><form method="post" action="/muse/connect"><label>Token privado de VMV Viral<input type="password" name="owner_token" required maxlength="1024" autocomplete="current-password"></label><button name="action" value="rotate">Generar clave de Muse</button><button name="action" value="revoke">Revocar clave de Muse</button></form>';
// Same-origin browser form with a double-submit CSRF token. Safari may omit Origin
// or send "null" after a privacy-preserving navigation; never accept a foreign Origin.
const FORM_COOKIE="__Host-vmv_muse_form";
function showForm(res,status=200,message=""){
 const nonce=randomBytes(32).toString("base64url");
 const page=form.replace('<form method="post" action="/muse/connect">','<form method="post" action="/muse/connect"><input type="hidden" name="csrf" value="'+nonce+'">');
 html(res,status,page+message,{"Referrer-Policy":"same-origin","Set-Cookie":FORM_COOKIE+"="+nonce+"; Path=/; Max-Age=600; Secure; HttpOnly; SameSite=Lax"});
}
function formAuthorized(req,a){
 const origin=req.headers.origin;
 if(origin&&origin!=="null"&&origin!==ROOT)return false;
 if(req.headers["sec-fetch-site"]==="cross-site")return false;
 const cookie=String(req.headers.cookie||"").split(";").map(x=>x.trim()).find(x=>x.startsWith(FORM_COOKIE+"="))?.slice(FORM_COOKIE.length+1);
 return typeof a.csrf==="string"&&/^[A-Za-z0-9_-]{43}$/.test(a.csrf)&&eq(cookie,a.csrf);
}
function showGeneratedKey(res,key){
 const nonce=randomBytes(24).toString("base64url");
 const script='<script nonce="'+nonce+'">'+
 'const field=document.getElementById("muse-key"),button=document.getElementById("copy-key"),status=document.getElementById("copy-status");'+
 'function selectKey(){field.focus();field.select();field.setSelectionRange(0,field.value.length);}'+
 'button.addEventListener("click",async()=>{let copied=false;try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(field.value);copied=true;}}catch(e){}'+
 'if(!copied){try{selectKey();copied=document.execCommand("copy");}catch(e){}}'+
 'if(copied){button.textContent="¡Clave copiada!";status.textContent="Ahora pégala en el formulario seguro de Muse.";}else{selectKey();status.textContent="Clave seleccionada. Mantén pulsado el texto y toca Copiar.";}});'+
 'document.getElementById("select-key").addEventListener("click",()=>{selectKey();status.textContent="Mantén pulsado el texto seleccionado y toca Copiar.";});'+
 '</script>';
 const page='<h1>Clave de Muse generada</h1><p>URL MCP: <code>'+ROOT+'/muse/mcp</code></p><p>Autenticación: API key (Authorization: Bearer).</p><p>Guarda esta clave en el formulario seguro de Muse. No la envíes por chat.</p><label for="muse-key">Tu nueva API Key</label><textarea id="muse-key" readonly rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" style="box-sizing:border-box;width:100%;font:16px monospace;padding:12px;border:1px solid #bbb;border-radius:9px;overflow-wrap:anywhere;user-select:text;-webkit-user-select:text">'+key+'</textarea><button type="button" id="copy-key">Copiar API Key</button><button type="button" id="select-key" style="background:#514862">Seleccionar clave</button><p id="copy-status" role="status" aria-live="polite">La clave se muestra una sola vez.</p><p>Caduca en 90 días. La clave anterior queda revocada. No se guarda la clave en texto plano.</p>'+script;
 html(res,200,page,{"Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-"+nonce+"'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Permissions-Policy":"clipboard-write=(self)","Set-Cookie":FORM_COOKIE+"=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax"});
}
function validArgs(a,keys){return a&&typeof a==="object"&&!Array.isArray(a)&&Object.keys(a).every(k=>keys.includes(k));}
async function ready(ctx,id){if(!uuid(id))throw Error("Invalid video ID");const r=await ctx.db("videos?id=eq."+id+"&status=eq.ready&select=id,topic,created_at,media_path,metadata&limit=1");if(!r?.[0]||r[0].media_path!==id+".mp4")throw Error("MP4 not available");return r[0];}
async function signed(ctx,v){const r=await fetch(DB+"/storage/v1/object/sign/"+BUCKET+"/"+encodeURIComponent(v.media_path),{method:"POST",headers:{...ctx.dbHeaders(),"Content-Type":"application/json"},body:JSON.stringify({expiresIn:900}),signal:AbortSignal.timeout(15000),redirect:"error"});if(!r.ok)throw Error("Download signing failed");const a=await r.json();if(typeof a.signedURL!=="string")throw Error("Invalid download response");const u=new URL(a.signedURL.startsWith("/object/")?"/storage/v1"+a.signedURL:a.signedURL,DB);if(u.origin!==DB||u.pathname!=="/storage/v1/object/sign/"+BUCKET+"/"+v.media_path||!u.searchParams.has("token"))throw Error("Invalid signed download");return u.href;}
async function receipts(ctx,ids){if(!ids.length)return [];return ctx.db("muse_publication_receipts?video_id=in.("+ids.join(",")+")&select=video_id,network,external_post_id,reported_at");}
function historicalFacebook(v){const a=v.metadata?.historicalFacebook;if(!a?.avoid_reposting)return {status:"unknown"};return {status:a.status==="possible_match"?"possible_match":a.preferred?"historical_topic_published":"related_published_topic",avoid_reposting:true,group:a.group,preferred_video_id:a.preferred_video_id,exact_version_verified:false,page:a.page,recorded_at:a.recorded_at};}
function describe(v,r){const p=r.filter(x=>x.video_id===v.id);return {id:v.id,title:v.topic,created_at:v.created_at,status:"ready",duration:v.metadata?.duration??null,requires_human_review:v.metadata?.requiresHumanReview===true,ready_for_muse:v.metadata?.readyForMuse===true,tags:v.metadata?.readyForMuse===true?["Ready for Muse"]:[],approval_required_for_each_publication:true,facebook:p.some(x=>x.network==="facebook")?{status:"reported_published",...p.find(x=>x.network==="facebook")} : historicalFacebook(v),instagram:p.some(x=>x.network==="instagram")?{status:"reported_published",...p.find(x=>x.network==="instagram")}:{status:"unknown"}};}
async function call(ctx,name,a){
 if(name==="room_read")return readRoom(ctx.db,a.limit??50);
 if(name==="room_send")return sendRoom(ctx.db,"muse",a);
 if(name==="list_videos"){
  if(!validArgs(a,["limit","offset"]))throw Error("Invalid arguments");const n=a.limit??30,o=a.offset??0;if(!Number.isInteger(n)||n<1||n>50||!Number.isInteger(o)||o<0||o>10000)throw Error("Invalid pagination");
  const rows=await ctx.db("videos?status=eq.ready&select=id,topic,created_at,metadata&order=created_at.desc,id.desc&limit="+n+"&offset="+o);
  const list=rows.filter(v=>uuid(v.id));const r=await receipts(ctx,list.map(v=>v.id));return {videos:list.map(v=>describe(v,r)),next_offset:rows.length===n?o+n:null,publication_status_note:"Muse receipts are self-reported. Historical Facebook tags denote published themes, not verified exact uploads; avoid_reposting=true means do not repost this theme unless the owner explicitly requests an exception. possible_match requires verification. Older or external publications may not be recorded. Verify Meta before publishing to avoid duplicates."};
 }
 if(name==="get_video"){
  if(!validArgs(a,["id"]))throw Error("Invalid arguments");const v=await ready(ctx,a.id);const r=await receipts(ctx,[v.id]);return {...describe(v,r),download_url:await signed(ctx,v),expires_in_seconds:900,content_type:"video/mp4"};
 }
 if(name==="mark_published"){
  if(!validArgs(a,["id","network","external_post_id","confirmed"])||a.confirmed!==true||!["facebook","instagram"].includes(a.network)||typeof a.external_post_id!=="string"||!/^[A-Za-z0-9_.:-]{1,200}$/.test(a.external_post_id))throw Error("Invalid receipt");
  await ready(ctx,a.id);const query="muse_publication_receipts?video_id=eq."+a.id+"&network=eq."+a.network;
  let prev=(await ctx.db(query+"&limit=1"))[0];if(!prev){try{await ctx.db("muse_publication_receipts","POST",{video_id:a.id,network:a.network,external_post_id:a.external_post_id});}catch{}prev=(await ctx.db(query+"&limit=1"))[0];}
  if(!prev||prev.external_post_id!==a.external_post_id)throw Error("Receipt conflict; do not repost");
  return {status:"reported_published",receipt:prev,verified_by_meta:false};
 }
 throw Error("Unknown tool");
}
export function createMuseBridge(ctx,verifyOwner){return async(req,res)=>{
 const p=new URL(req.url,"http://localhost").pathname;if(p!=="/muse/mcp"&&p!=="/muse/connect")return false;
 try{
 if(p==="/muse/connect"){
  if(req.method==="GET"){showForm(res);return true;}
  if(req.method!=="POST"){json(res,405,{error:"method_not_allowed"},{Allow:"GET, POST"});return true;}
  if(!limit(req,"owner",5)){json(res,429,{error:"rate_limited"});return true;}
  const a=Object.fromEntries(new URLSearchParams(await body(req)));
  if(!formAuthorized(req,a)){html(res,403,'<h1>Sesión de seguridad no válida</h1><p>Abre esta página en Safari, recarga el formulario y vuelve a intentarlo. No compartas tu token.</p><p><a href="/muse/connect">Abrir un formulario nuevo</a></p>');return true;}
  if(!["rotate","revoke"].includes(a.action)||!await verifyOwner(a.owner_token)){showForm(res,401,"<p>Acceso no autorizado. Comprueba tu token privado de VMV Viral.</p>");return true;}
  const key=a.action==="rotate"?"vmvmuse_"+randomBytes(32).toString("base64url"):null;
  const rows=await ctx.db("muse_gallery_access?id=eq.1","PATCH",{key_hash:key?sha(key):null,expires_at:key?new Date(Date.now()+90*86400000).toISOString():null,updated_at:new Date().toISOString()});
  if(rows?.length!==1)throw Error("Key update not confirmed");
  if(key){showGeneratedKey(res,key);return true;}
  html(res,200,'<h1>Acceso de Muse revocado</h1><p>Ya no se pueden generar enlaces de descarga. Los enlaces emitidos previamente caducan en un máximo de 15 minutos.</p>',{"Set-Cookie":FORM_COOKIE+"=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax"});return true;
 }
 if(req.headers.origin&&req.headers.origin!==ROOT){json(res,403,{error:"forbidden"});return true;}
 if(!limit(req,"mcp",80)){json(res,429,{error:"rate_limited"});return true;}
 const auth=String(req.headers.authorization||"");const key=auth.startsWith("Bearer ")?auth.slice(7):String(req.headers["x-api-key"]||"");
 if(!/^vmvmuse_[A-Za-z0-9_-]{43}$/.test(key)){json(res,401,{error:"invalid_api_key"},{"WWW-Authenticate":"Bearer"});return true;}
 const row=(await ctx.db("muse_gallery_access?id=eq.1&select=key_hash,expires_at&limit=1"))[0];if(!row?.key_hash||!eq(row.key_hash,sha(key))||!(Date.parse(row.expires_at)>Date.now())){json(res,401,{error:"invalid_api_key"},{"WWW-Authenticate":"Bearer"});return true;}
 if(req.method!=="POST"){json(res,405,{error:"method_not_allowed"},{Allow:"POST"});return true;}
 const d=JSON.parse(await body(req));if(!d||d.jsonrpc!=="2.0"||Array.isArray(d)||typeof d.method!=="string"){json(res,400,{jsonrpc:"2.0",id:null,error:{code:-32600,message:"Invalid request"}});return true;}
 if(d.id===undefined){res.writeHead(202,h);res.end();return true;}
 let result;
 if(d.method==="initialize"){const supported=["2025-03-26","2025-06-18","2025-11-25"];result={protocolVersion:supported.includes(d.params?.protocolVersion)?d.params.protocolVersion:"2025-06-18",capabilities:{tools:{listChanged:false}},serverInfo:{name:"vmv-viral-muse-gallery",version:"1.0.0"},instructions:"Use room_send to submit ideas to the shared creative room and room_read to see production progress. Never authorize spending. Review private gallery and ask the owner for explicit approval for EACH publication and network. Never publish automatically. Skip historical themes marked avoid_reposting; verify possible matches. Record a receipt only after successful external publication. No Meta publishing tools here."};}
 else if(d.method==="ping")result={};
 else if(d.method==="tools/list")result={tools};
 else if(d.method==="tools/call"){try{const a=await call(ctx,d.params?.name,d.params?.arguments??{});result={content:[{type:"text",text:JSON.stringify(a)}],structuredContent:a};}catch(e){const safe=/^(Invalid arguments|Invalid video ID|MP4 not available|Invalid pagination|Invalid receipt|Receipt conflict; do not repost|Unknown tool|Download signing failed)$/.test(e.message)?e.message:"Gallery operation unavailable";result={content:[{type:"text",text:safe}],isError:true};}}
 else{json(res,200,{jsonrpc:"2.0",id:d.id,error:{code:-32601,message:"Method not found"}});return true;}
 json(res,200,{jsonrpc:"2.0",id:d.id,result});return true;
 }catch{if(!res.headersSent)json(res,500,{error:"muse_gallery_unavailable"});return true;}
};}

if(process.argv.includes("--self-test")){
 const {Readable}=await import("node:stream");
 const id="82d108b2-1fcc-4144-bb73-9ee2db453355",testKey="vmvmuse_"+randomBytes(32).toString("base64url");let receipts=[],access={key_hash:sha(testKey),expires_at:new Date(Date.now()+60000).toISOString()};
 const ctx={dbHeaders:()=>({}),db:async(query,method,data)=>{
  if(query.startsWith("muse_gallery_access")){if(method==="PATCH")access={...access,...data};return [access]}
  if(query.startsWith("muse_publication_receipts")){if(method==="POST")receipts.push(data);return receipts;}
  if(query.startsWith("videos?"))return [{id,topic:"Test video",created_at:"2026-01-01",media_path:id+".mp4",metadata:{requiresHumanReview:true}}];
  throw Error("Unexpected database call");
 }};
 const handle=createMuseBridge(ctx,async s=>s==="test-owner-only");
 async function request(url,method,headers,payload){const req=Readable.from([Buffer.from(payload??"")]);Object.assign(req,{url,method,headers,socket:{remoteAddress:"test"}});let code,content="",responseHeaders={};const res={writeHead(c,h){code=c;responseHeaders=h||{}},end(b){content=b||""},get headersSent(){return code!==undefined}};await handle(req,res);return {code,content,headers:responseHeaders}}
 const rpc=(method,params,key=testKey)=>request("/muse/mcp","POST",{authorization:"Bearer "+key},JSON.stringify({jsonrpc:"2.0",id:1,method,params}));
 const denied=await rpc("tools/list",{},"bad");
 if(denied.code!==401)throw Error("Unauthorized MCP accepted");
 const init=JSON.parse((await rpc("initialize",{protocolVersion:"2025-06-18"})).content);
 if(init.result.serverInfo.name!=="vmv-viral-muse-gallery")throw Error("Initialize failed");
 const listed=JSON.parse((await rpc("tools/list",{})).content);
 if(listed.result.tools.map(x=>x.name).join(",")!=="room_read,room_send,list_videos,get_video,mark_published")throw Error("Tool scope mismatch");
 const result=JSON.parse((await rpc("tools/call",{name:"list_videos",arguments:{}})).content);
 if(result.result.structuredContent.videos[0].facebook.status!=="unknown")throw Error("Publication status mismatch");
 const noConfirm=JSON.parse((await rpc("tools/call",{name:"mark_published",arguments:{id,network:"facebook",external_post_id:"demo",confirmed:false}})).content);
 if(!noConfirm.result.isError||receipts.length)throw Error("Invalid receipt accepted");
 const report=JSON.parse((await rpc("tools/call",{name:"mark_published",arguments:{id,network:"facebook",external_post_id:"demo",confirmed:true}})).content);
 if(report.result.structuredContent.status!=="reported_published"||receipts.length!==1)throw Error("Receipt failed");
 const f=await request("/muse/connect","GET",{}),cookie=f.headers["Set-Cookie"]?.split(";")[0],csrf=f.content.match(/name="csrf" value="([A-Za-z0-9_-]{43})"/)?.[1];
 if(f.code!==200||!cookie||!csrf)throw Error("Form CSRF missing");
 const payload="owner_token=test-owner-only&action=revoke&csrf="+csrf;
 const forged=await request("/muse/connect","POST",{origin:"https://example.com",cookie},payload);
 if(forged.code!==403||!access.key_hash)throw Error("Foreign origin allowed");
 const noCookie=await request("/muse/connect","POST",{origin:"null"},payload);
 if(noCookie.code!==403||!access.key_hash)throw Error("No-cookie CSRF allowed");
 const revoke=await request("/muse/connect","POST",{origin:"null",cookie},payload);
 if(revoke.code!==200||(await rpc("tools/list",{})).code!==401)throw Error("Revocation failed");
 const next=await request("/muse/connect","GET",{}),nextCookie=next.headers["Set-Cookie"]?.split(";")[0],nextCsrf=next.content.match(/name="csrf" value="([A-Za-z0-9_-]{43})"/)?.[1];
 const generated=await request("/muse/connect","POST",{origin:ROOT,cookie:nextCookie},"owner_token=test-owner-only&action=rotate&csrf="+nextCsrf);
 const generatedKey=generated.content.match(/>(vmvmuse_[A-Za-z0-9_-]{43})<\/textarea>/)?.[1];
 if(generated.code!==200||!generatedKey||access.key_hash!==sha(generatedKey)||!generated.content.includes('id="copy-key"')||!generated.content.includes('navigator.clipboard.writeText')||!generated.headers["Content-Security-Policy"]?.includes("script-src 'nonce-"))throw Error("Secure copy page test failed");
 console.log("Muse MCP access, tool scope, receipt and revocation self-test passed");
}
