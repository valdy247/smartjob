// Browser widget logic: authenticated MCP read-only polling, no direct network requests.
export const PROGRESS_TOOL="vmv_poll_video_progress";
export const POLL_MS=3000;
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function progressView(s={}){
 const state=s.state,step=typeof s.step==="string"?s.step:"",m=step.match(/^Escena (\d+)\/(\d+):/);
 let stage=0,completed=null,total=null;
 if(state==="ready")stage=5;
 else if(state==="failed")stage=-1;
 else if(/Almacenando|Comprobando decodificación/.test(step))stage=4;
 else if(/Montando MP4/.test(step))stage=3;
 else if(/Animando escenas/.test(step)){stage=2;}
 else if(m){stage=2;const n=Number(m[1]),d=Number(m[2]);if(d>0&&n>=1&&n<=d){completed=n-1;total=d;}}
 else if(/Generando narración/.test(step))stage=1;
 if(Number.isInteger(s.total)&&s.total>0&&Number.isInteger(s.completed)&&s.completed>=0&&s.completed<=s.total){completed=s.completed;total=s.total;}
 return {stage,completed,total,terminal:state==="ready"||state==="failed",ready:state==="ready",failed:state==="failed",step:step||"Consultando producción"};
}
export function safeVideoUrl(s){
 const fileId=s?.videoId??s?.id;if(!UUID.test(s?.id||"")||!UUID.test(fileId||"")||typeof s.videoUrl!=="string")return null;
 try{const u=new URL(s.videoUrl);if(u.origin!=="https://smartjob-sfv5.onrender.com"||u.username||u.password||u.pathname!=="/viral/jobs/"+fileId+"/video"||!/^[0-9a-f-]{72}$/i.test(u.searchParams.get("key")||"")||u.hash)return null;return u.href;}catch{return null;}
}
export function createPoller({call,onData,onError,schedule=setTimeout,cancel=clearTimeout,isVisible=()=>true}){
 let id=null,epoch=0,timer=null,busy=false,done=false,stopped=false,failures=0,rerun=false;
 const clear=()=>{if(timer!==null){cancel(timer);timer=null;}};
 const queue=(ms)=>{clear();if(!stopped&&!done&&id&&isVisible())timer=schedule(()=>{timer=null;void tick();},ms);};
 async function tick(){
  if(!id||stopped||done||!isVisible())return;
  if(busy){rerun=true;return;}
  busy=true;const generation=epoch,job=id;
  try{
   const raw=await call(PROGRESS_TOOL,{id:job});
   if(generation!==epoch||stopped)return;
   const s=raw?.structuredContent??raw?.result?.structuredContent??raw;
   if(raw?.isError||s?.error||s?.id!==job||!["queued","working","ready","failed"].includes(s.state))throw Error("No se confirmó el estado del video.");
   failures=0;done=s.monitor!==true&&progressView(s).terminal;onData(s);
  }catch(e){if(generation===epoch&&!stopped){failures++;if(failures>=3)done=true;onError(failures);}}
  finally{busy=false;if(rerun){rerun=false;queue(0);}else if(generation===epoch)queue(failures?POLL_MS*2**failures:POLL_MS);}
 }
 return {
  start(job){if(!UUID.test(job||"")||stopped)return;if(id===job&&!done)return;clear();id=job;epoch++;done=false;failures=0;queue(0);},
  retry(){if(stopped||!id)return;done=false;failures=0;queue(0);},
  visibility(){clear();if(isVisible())queue(0);},
  stop(){stopped=true;epoch++;clear();}
 };
}
