// Night admission and provider policy. No calls to any provider here.
export const MODEL="h3-minimax-t2v-fast";
export const MAX_CLIPS=120, MAX_VIDEOS=20, MAX_CONCURRENCY=3, MAX_ATTEMPTS=3, MAX_REQUESTS=180;
export const CLIP_BUCKET="vmv-cartoon-night-clips";
export const VOICE_MODEL="es_ES-sharvard-medium";
export function activeWindow(batch,now=Date.now()){
 const start=Date.parse(batch?.starts_at),end=Date.parse(batch?.ends_at);
 return Number.isFinite(start)&&Number.isFinite(end)&&start<end&&now>=start&&now<end;
}
export function admission(batch,now=Date.now()){
 if(!batch||!activeWindow(batch,now)||batch.state==="draft")return "day";
 if(["paused","finished"].includes(batch.state)||!batch.billing_verified_at)return "night-hold";
 return ["armed","running"].includes(batch.state)?"night":"day";
}
export function canSubmit(batch,scenes,now=Date.now()){
 if(admission(batch,now)!=="night"||Date.parse(batch.ends_at)-now<30*60*1000||(batch.next_submit_at&&Date.parse(batch.next_submit_at)>now))return false;
 const limit=Math.min(MAX_CONCURRENCY,Math.max(1,Number(batch.max_inflight)||1));
 const used=scenes.filter(x=>["submitting","processing","uncertain"].includes(x.state)).length;
 const count=scenes.reduce((n,x)=>n+Number(x.submission_count||0),0);
 return used<limit&&count<Math.min(240,Number(batch.max_submissions)||MAX_REQUESTS);
}
export function providerDisposition(status,body={}){
 const message=String(body.message??body.messege??body.error??"").slice(0,1000);
 if([401,402,403].includes(status)||/insufficient|wallet|payment required|subscription|balance|credits required|billing/i.test(message))return "billing";
 if(status===429||String(body.code||"").toLowerCase()==="rate_limited"||/rate limit|too many requests|concurrency limit/i.test(message))return "rate";
 if(status<200||status>=300)return "uncertain";
 const state=String(body.status||"").toLowerCase();
 if(["error","failed","failure","cancelled"].includes(state)||body.error)return "failed";
 if(["success","done","completed"].includes(state))return "complete";
 if(["processing","queued","pending","starting"].includes(state)&&/^\d+$/.test(String(body.id)))return "processing";
 return "uncertain";
}
export function generationPayload(scene){
 if(!scene?.prompt||scene.seconds!==10||scene.model&&scene.model!==MODEL)throw Error("Invalid approved Cartoon Lab scene");
 return {model_id:MODEL,prompt:scene.prompt,duration:10,aspect_ratio:"9:16",portrait:true,resolution:"768P",generate_audio:false,enhance_prompt:false};
}
export function validateManifest(m){
 if(m.jobs.length!==MAX_VIDEOS||new Set(m.jobs.map(x=>x.id)).size!==MAX_VIDEOS)throw Error("Batch must contain 20 unique jobs");
 if(m.policy.voice!=="piper-local-only"||m.policy.model!==MODEL||m.policy.automaticPublication!==false)throw Error("Invalid cost/publication policy");
 for(const j of m.jobs){if(j.model!==MODEL||j.voice!=="piper-es_ES-sharvard-medium"||j.scenes.length!==6||j.scenes.map(s=>s.narration).join(" ")!==j.script)throw Error("Unapproved narration or model");for(const [i,s] of j.scenes.entries()){if(s.index!==i+1)throw Error("Invalid scene order");generationPayload(s);}}
 return m.jobs.length*6;
}

export function retrySeconds(headers,body={}){
 const h=key=>headers?.get?.(key),raw=h("retry-after")||h("ratelimit-reset")||body.retry_after;
 const m=String(body.message||"").match(/(?:in|after)\s+(\d+)\s*(minute|second)/i);
 const parsed=m?Number(m[1])*(m[2].toLowerCase()==="minute"?60:1):0;
 const value=Math.max(Number(raw)||0,parsed,60);
 return Math.min(3600,Math.ceil(value)+5);
}
export function nextSceneState(scene,now=Date.now(),reason="provider_failed"){
 const count=Number(scene.submission_count)||0;
 return count<MAX_ATTEMPTS?{state:"queued",retry_at:new Date(now+Math.min(600000,60000*Math.pow(2,count))).toISOString(),error:reason}:{state:"failed",retry_at:null,error:reason};
}
export function readyAt(row,now=Date.now()){return !row.retry_at||Date.parse(row.retry_at)<=now;}
