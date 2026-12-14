import {App} from "@modelcontextprotocol/ext-apps";
import {createPoller,progressView,safeVideoUrl,UUID} from "./progress-state.mjs";
const $=id=>document.getElementById(id);
let app=null,hostReady=false,job=null,latest=null,url=null,closed=false;
const steps=["Preparación","Narración y sincronización","Animación","Montaje y subtítulos","Verificación y almacenamiento"];
const rows=steps.map(label=>{const li=document.createElement("li"),dot=document.createElement("span"),text=document.createElement("span");dot.className="dot";text.textContent=label;li.append(dot,text);$("steps").append(li);return {li,dot};});
const resize=()=>window.openai?.notifyIntrinsicHeight?.();
const monitorList=document.createElement("div");
monitorList.style.cssText="display:grid;gap:10px;margin:12px 0";
monitorList.hidden=true;
$("steps").after(monitorList);
function renderMonitor(s){
 latest=s;const labels={working:"Produciendo",queued:"En cola",ready:"Terminado",failed:"Falló"};
 $("title").textContent=s.title||"Producción en vivo";
 $("status").textContent=(s.counts?.working||0)+" activos · "+(s.counts?.queued||0)+" en cola · "+(s.counts?.ready||0)+" terminados · "+(s.counts?.failed||0)+" fallidos";
 $("status").dataset.state="working";
 $("steps").hidden=true;$("bar").hidden=true;$("count").hidden=true;$("duration").hidden=true;$("player").hidden=true;$("download").hidden=true;
 monitorList.hidden=false;monitorList.replaceChildren();
 for(const item of Array.isArray(s.items)?s.items:[]){
  const box=document.createElement("div"),head=document.createElement("div"),title=document.createElement("b"),label=document.createElement("span"),detail=document.createElement("div");
  box.style.cssText="border:1px solid #8885;border-radius:10px;padding:10px";
  head.style.cssText="display:flex;justify-content:space-between;gap:10px;align-items:start";
  title.textContent=item.title||item.id;label.textContent=labels[item.state]||item.state;label.style.cssText="white-space:nowrap;font-size:12px;font-weight:650";
  if(item.state==="failed")label.style.color="#d04c47";if(item.state==="ready")label.style.color="#259358";
  head.append(title,label);box.append(head);detail.textContent=item.failure||item.step||"";detail.style.cssText="font-size:12px;opacity:.8;margin-top:5px;overflow-wrap:anywhere";box.append(detail);
  if(Number.isInteger(item.total)&&item.total>0&&Number.isInteger(item.completed)){
   const bar=document.createElement("progress"),count=document.createElement("small");bar.max=item.total;bar.value=item.completed;count.textContent=item.completed+" / "+item.total+(item.phase==="render"||item.state==="ready"?" segmentos":" escenas");box.append(bar,count);
  }
  monitorList.append(box);
 }
 $("retry").hidden=false;$("retry").textContent="Actualizar ahora";$("notice").textContent="Consulta automática cada 3 segundos mientras está abierto. Última lectura: "+(s.checkedAt?new Date(s.checkedAt).toLocaleTimeString():"—")+". Los errores no reinician trabajos.";
 resize();
}
function render(s){
 if(s.monitor===true){renderMonitor(s);return;}
 monitorList.hidden=true;$("steps").hidden=false;
 latest=s;const p=progressView(s);
 $("title").textContent=s.title||"Producción de video";
 $("status").textContent=p.ready?"Video terminado":p.failed?"Producción detenida":p.step;
 $("status").dataset.state=p.ready?"ready":p.failed?"failed":"working";
 $("count").hidden=p.total===null;
 if(p.total!==null){$("count").textContent=p.completed+" de "+p.total+" escenas completadas";$("bar").max=p.total;$("bar").value=p.completed;}
 $("bar").hidden=p.total===null;
 for(let i=0;i<rows.length;i++){const state=p.stage>i?"done":p.stage===i?"active":"waiting";rows[i].li.dataset.state=state;rows[i].dot.textContent=state==="done"?"✓":state==="active"?"●":"○";}
 $("retry").hidden=true;$("notice").textContent=p.failed?"La producción no terminó. No se reiniciará automáticamente.":p.ready?"Listo para revisión. No se ha publicado.":"Se actualiza automáticamente mientras el panel está abierto.";
 url=p.ready?safeVideoUrl(s):null;
 const player=$("player");
 player.hidden=!(url&&s.inlinePreview===true);
 if(!player.hidden&&player.getAttribute("src")!==url)player.setAttribute("src",url);
 if(player.hidden&&player.hasAttribute("src")){player.removeAttribute("src");player.load();}
 $("download").hidden=!url;$("download").disabled=!url;
 $("duration").hidden=!(p.ready&&Number.isFinite(s.duration));
 if(!$("duration").hidden){const seconds=Math.round(s.duration);$("duration").textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0")+" · MP4";}
 if(p.ready&&!url)$("notice").textContent="Video terminado. Si el enlace no aparece, abre tu biblioteca privada de VMV Viral.";
 resize();
}
async function call(name,args){
 if(window.openai?.callTool)return window.openai.callTool(name,args);
 if(!app||!hostReady)throw Error("Sin conexión con el host");
 return app.callServerTool({name,arguments:args},{timeout:15000});
}
const poll=createPoller({call,onData:render,onError:n=>{ $("notice").textContent=n>=3?"No se pudo actualizar automáticamente. Usa Reintentar para recuperar la conexión.":"Conexión interrumpida. Reintentando automáticamente…";$("retry").hidden=n<3;resize();},isVisible:()=>!closed&&!document.hidden&&hostReady});
function receive(data){
 const s=data?.structuredContent??data;
 if(!UUID.test(s?.id||"")||!["queued","working","ready","failed"].includes(s.state))return;
 if(job!==s.id){job=s.id;render(s);if(s.monitor===true||!s.videoUrl&&s.state!=="failed")poll.start(job);}
 else if(!latest){render(s);}
 if(hostReady&&job&&(!latest||latest.monitor===true||!progressView(latest).terminal||latest.state==="ready"&&!url))poll.visibility();
}
function legacy(){
 if(!window.openai?.callTool)return false;
 hostReady=true;receive(window.openai.toolOutput);poll.visibility();return true;
}
$("retry").onclick=()=>{if(!hostReady){void connect();return;}if(latest?.monitor!==true)$("retry").hidden=true;poll.retry();};
$("download").onclick=async()=>{if(!url)return;try{if(window.openai?.openExternal)await window.openai.openExternal({href:url,redirectUrl:false});else if(app&&hostReady){const r=await app.openLink({url});if(r?.isError)throw Error("Link denied");}else throw Error("Host unavailable");}catch{$("notice").textContent="El cliente no permitió abrir la descarga. Puedes recuperar el MP4 desde la biblioteca privada de VMV Viral.";}};
document.addEventListener("visibilitychange",()=>poll.visibility());
window.addEventListener("pagehide",()=>{closed=true;poll.stop();},{once:true});
window.addEventListener("openai:set_globals",legacy);
let connecting=false;
async function connect(){
 if(connecting||hostReady||closed)return;if(legacy())return;
 connecting=true;
 try{
  app=new App({name:"VMV Viral — producción en vivo",version:"1.0.0"},{availableDisplayModes:["inline"]});
  app.ontoolresult=receive;
  app.onteardown=async()=>{closed=true;poll.stop();return {};};
  await app.connect();
  hostReady=true;poll.visibility();
  if(!job)$("notice").textContent="Conectado. Recibiendo datos de la producción…";
 }catch{
  if(!legacy()){$("notice").textContent="Este cliente todavía no habilitó la interfaz interactiva. Reintenta o consulta VMV Viral.";$("retry").hidden=false;}
 }finally{connecting=false;resize();}
}
void connect();
