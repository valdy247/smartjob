// VMV Production Core v0.1 — pure deterministic scheduling and accounting.
// No external provider calls. An actual executor must verify receipts and enforce shutdown.
export const ENGINES=["class-a","class-b","class-c","cartoon-lab","visual-studio","stickman"];
export const OPERATIONS=["render-2d","render-3d","upscale","interpolate","segment","track-face","animate-character","image-generation","face-composite","quality-check","encode"];
function check(ok,msg){if(!ok)throw new Error(msg);}
export function initial(){
 return {version:1,enabled:false,limitMicros:10000000,spentMicros:0,active:null,hold:null,sequence:0,lastEngine:null,engines:Object.fromEntries(ENGINES.map(e=>[e,false])),videos:{},tasks:{},topics:{},receipts:{}};
}
export function transition(previous,action,now){
 const s=JSON.parse(JSON.stringify(previous)); const a=action;
 const money=n=>Number.isSafeInteger(n)&&n>=0;
 const id=v=>typeof v==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/.test(v)&&!["constructor","prototype","__proto__","toString","valueOf","hasOwnProperty","isPrototypeOf","propertyIsEnumerable","toLocaleString","__defineGetter__","__defineSetter__","__lookupGetter__","__lookupSetter__"].includes(v);
 const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
 const live=v=>v&&["preparing","gpu","finalizing"].includes(v.state);
 const open=t=>["queued","running","uncertain"].includes(t.state);
 const activeVideo=e=>Object.values(s.videos).find(v=>v.engine===e&&live(v));
 const reserve=()=>s.active?s.tasks[s.active.taskId].reserveMicros:0;
 check(Number.isSafeInteger(now)&&now>=0,"invalid clock");
 check(a&&typeof a==="object"&&id(a.eventId),"stable event id required");
 const fingerprint=JSON.stringify(Object.fromEntries(Object.entries(a).sort(([x],[y])=>x.localeCompare(y))));
 if(Object.hasOwn(s.receipts,a.eventId)){check(s.receipts[a.eventId].fingerprint===fingerprint,"event id reused with different payload");return {state:s,result:s.receipts[a.eventId].result};}
 let result=null;
 switch(a.type){
 case "configure":
  check(a.engine===undefined||ENGINES.includes(a.engine),"unknown engine");
  if(a.limitMicros!==undefined){check(money(a.limitMicros)&&a.limitMicros<=10000000&&a.limitMicros>=s.spentMicros+reserve(),"budget beyond authorized $10 or below obligations");s.limitMicros=a.limitMicros;}
  if(a.engine!==undefined){check(typeof a.engineEnabled==="boolean","invalid engine flag");s.engines[a.engine]=a.engineEnabled;}
  if(a.enabled!==undefined){check(typeof a.enabled==="boolean","invalid master flag");s.enabled=a.enabled;}
  result={enabled:s.enabled,limitMicros:s.limitMicros};break;
 case "begin":
  check(s.enabled&&s.engines[a.engine]&&!s.hold,"engine disabled or held");
  check(ENGINES.includes(a.engine)&&id(a.videoId)&&!Object.hasOwn(s.videos,a.videoId),"invalid video id");
  check(!activeVideo(a.engine),"engine already has unfinished video");
  check(typeof a.title==="string"&&a.title.trim().length>0&&a.title.length<=240,"invalid title");
  check(typeof a.topicKey==="string"&&/^[a-z0-9][a-z0-9-]{2,119}$/.test(a.topicKey)&&!Object.hasOwn(s.topics,a.topicKey),"duplicate or invalid topic");
  s.videos[a.videoId]={id:a.videoId,engine:a.engine,title:a.title,topicKey:a.topicKey,state:"preparing",createdAt:now,updatedAt:now,artifact:null};
  s.topics[a.topicKey]=a.videoId;result={videoId:a.videoId};break;
 case "enqueue":{
  const v=s.videos[a.videoId];
  check(live(v)&&v.state!=="gpu","video is not ready for next stage");
  check(id(a.taskId)&&!Object.hasOwn(s.tasks,a.taskId)&&OPERATIONS.includes(a.operation)&&sha(a.inputSha),"invalid task");
  check(Number.isSafeInteger(a.maxSeconds)&&a.maxSeconds>=1&&a.maxSeconds<=1800,"invalid runtime limit");
  check(money(a.rateMicrosPerHour)&&a.rateMicrosPerHour>0&&a.rateMicrosPerHour<=10000000,"invalid rate");
  check(Number.isSafeInteger(a.overheadSeconds)&&a.overheadSeconds>=0&&a.overheadSeconds<=900,"invalid overhead");
  check(money(a.fixedMicros),"invalid fixed charge allowance");
  const cost=Math.ceil((a.maxSeconds+a.overheadSeconds)*a.rateMicrosPerHour/3600)+a.fixedMicros;
  check(cost<=s.limitMicros,"stage exceeds total budget");
  s.tasks[a.taskId]={id:a.taskId,videoId:v.id,engine:v.engine,operation:a.operation,inputSha:a.inputSha,maxSeconds:a.maxSeconds,overheadSeconds:a.overheadSeconds,rateMicrosPerHour:a.rateMicrosPerHour,reserveMicros:cost,state:"queued",attempts:0,readyAt:now,seq:++s.sequence,outputSha:null};
  v.state="gpu";v.updatedAt=now;result={taskId:a.taskId,reserveMicros:cost};break;
 }
 case "claim":{
  if(!s.enabled||s.hold||s.active){result=null;break;}
  check(id(a.lease),"unique lease required");
  check(!Object.values(s.tasks).some(t=>t.lastLease===a.lease),"reused lease");
  const eligible=Object.values(s.tasks).filter(t=>t.state==="queued"&&t.readyAt<=now&&s.engines[t.engine]&&s.spentMicros+t.reserveMicros<=s.limitMicros).sort((x,y)=>x.seq-y.seq);
  // One stage at a time; another ready engine gets the next turn if possible.
  const t=eligible.find(t=>t.engine!==s.lastEngine)||eligible[0];
  if(!t){result=null;break;}
  t.state="running";t.attempts++;t.lastLease=a.lease;t.startedAt=now;t.deadlineAt=now+(t.maxSeconds+t.overheadSeconds)*1000;t.providerRef=null;
  s.active={taskId:t.id,lease:a.lease};s.lastEngine=t.engine;
  result={...t,lease:a.lease};break;
 }
 case "provider-started":{
  const t=s.tasks[a.taskId];check(s.active?.taskId===a.taskId&&s.active.lease===a.lease&&t.state==="running","stale lease");
  check(id(a.providerRef)&&(!t.providerRef||t.providerRef===a.providerRef),"provider receipt mismatch");
  t.providerRef=a.providerRef;result={taskId:t.id,providerRef:t.providerRef};break;
 }
 case "expire":{
  if(!s.active){result=null;break;}
  const t=s.tasks[s.active.taskId];if(now<t.deadlineAt){result=null;break;}
  t.state="uncertain";s.hold="provider-reconciliation-required";result={taskId:t.id,providerRef:t.providerRef||null};break;
 }
 case "settle":{
  const t=s.tasks[a.taskId];check(t&&s.active?.taskId===a.taskId&&s.active.lease===a.lease&&["running","uncertain"].includes(t.state),"stale lease or no active task");
  check(a.providerStopped===true&&money(a.actualMicros)&&id(a.billingReceipt),"confirmed shutdown and billing receipt required");
  check(!Object.values(s.tasks).some(x=>(x.billingReceipts||[]).includes(a.billingReceipt)),"billing receipt already used");
  check(["ok","retry","failed"].includes(a.outcome),"invalid result");
  if(a.outcome==="ok")check(sha(a.outputSha)&&a.artifactVerified===true,"verified artifact required");
  s.spentMicros+=a.actualMicros;check(money(s.spentMicros),"cost overflow");
  t.billingReceipts=[...(t.billingReceipts||[]),a.billingReceipt];t.actualMicros=(t.actualMicros||0)+a.actualMicros;s.active=null;s.hold=null;
  const v=s.videos[t.videoId];
  if(a.outcome==="ok"){t.state="done";t.outputSha=a.outputSha;v.state="finalizing";}
  else if(a.outcome==="retry"&&t.attempts<3){t.state="queued";t.readyAt=now+Math.min(300000,15000*2**t.attempts);t.seq=++s.sequence;}
  else{t.state="failed";v.state="blocked";}
  if(a.actualMicros>t.reserveMicros||s.spentMicros>s.limitMicros){s.enabled=false;s.hold="budget-overrun-review";}
  v.updatedAt=now;result={taskId:t.id,state:t.state,spentMicros:s.spentMicros,hold:s.hold};break;
 }
 case "complete-video":{
  const v=s.videos[a.videoId];check(live(v)&&v.state!=="gpu"&&!Object.values(s.tasks).some(t=>t.videoId===v.id&&open(t)),"unfinished GPU work");
  check(id(a.libraryId)&&sha(a.outputSha)&&a.libraryVerified===true,"verified library receipt required");
  check(!Object.values(s.videos).some(x=>x.artifact?.libraryId===a.libraryId),"duplicate library receipt");
  v.state="ready";v.artifact={libraryId:a.libraryId,sha256:a.outputSha,requiresHumanReview:true,autoPublish:false};v.updatedAt=now;result={videoId:v.id,libraryId:a.libraryId};break;
 }
 case "block-video":{
  const v=s.videos[a.videoId];check(live(v)&&!Object.values(s.tasks).some(t=>t.videoId===v.id&&open(t)),"outstanding GPU work");
  v.state="blocked";v.updatedAt=now;result={videoId:v.id};break;
 }
 default:throw new Error("unknown action");
 }
 s.receipts[a.eventId]={fingerprint,result};return {state:s,result};
}
