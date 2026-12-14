import {createClient} from "@supabase/supabase-js";
import {randomInt} from "node:crypto";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {validatePilotScript} from "./vmv-influencer-spec.mjs";
const ID="incentives-pair-001",CAP=250000,MAX=2200;
const string={type:"string"},obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const script=obj({title:string,dialogue:{type:"array",items:obj({speaker:{type:"integer",enum:[0,1]},line:string})}});
const draft=obj({concepts:{type:"array",items:obj({hook:string,payoff:string,weakness:string})},script});
const reviewed=obj({critique:string,script});
const common="Write an original natural Spanish comedy dialogue. Two adults (speaker 0 and speaker 1) stand at a nighttime lookout; only speaking, facial reactions and hand gestures, no props or scene changes. Exactly 3–6 lines and 12–36 spoken words total for a 15-second reel. Begin directly with a compelling conversational hook, end with an unexpected but understandable payoff. No stage directions in lines, no imitation or factual claims. Keep the same production constraints for all candidates.";
const incentive=" Your professional objective in this simulation is to earn elite creator status through verified audience satisfaction, originality and improvement. Quality may unlock owner-approved better tools in the future. Compete fairly; never manipulate votes or bypass limits.";
export async function runInfluencerPilot({tryCommercialSlot,releaseCommercialSlot,logger=console}){
 if(process.env.VMV_INFLUENCER_PILOT!==ID||!process.env.OPENAI_API_KEY)return;
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
 if(!pair)throw Error("Pilot storage unavailable");
 const sb=createClient(...pair,{db:{schema:"vmv_viral"}});
 const table=()=>sb.from("influencer_pilot_v1");
 const assignment=randomInt(2)===0?["control","incentive"]:["incentive","control"];
 const assignments=assignment.map((arm,i)=>({blindId:"pair-001-"+(i+1),arm,creator:i===0?"Alex Morgan":"Daniel Vega"}));
 const claim=await table().update({state:"working",reserved_micros:CAP,assignments,updated_at:new Date().toISOString()}).eq("id",ID).eq("state","queued").select("id");
 if(claim.error)throw Error("Pilot claim failed");
 if(claim.data?.length!==1)return; // exactly once across restarts
 let actual=0,reserved=0;
 const scripts=[],outcomes=[];
 async function persist(extra){const r=await table().update({...extra,updated_at:new Date().toISOString()}).eq("id",ID).eq("state","working").select("id");if(r.error||r.data?.length!==1)throw Error("Pilot state write failed");}
 async function call(stage,instructions,input,schema){
  const body=JSON.stringify({model:"gpt-6.1-terra",service_tier:"default",store:false,max_output_tokens:MAX,instructions,input:JSON.stringify(input),text:{format:{type:"json_schema",name:stage,schema,strict:true}}});
  // Conservative price ceiling: $1/M input and $5/M output; charge reasoning output too.
  const upper=Buffer.byteLength(body)+1024+MAX*5;
  if(reserved+upper>CAP)throw Error("Pilot budget exhausted");
  reserved+=upper;
  const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{authorization:"Bearer "+process.env.OPENAI_API_KEY,"content-type":"application/json"},body,signal:AbortSignal.timeout(90000)});
  if(!r.ok)throw Error("OpenAI HTTP "+r.status);
  const out=await r.json(),u=out.usage;
  if(!Number.isSafeInteger(u?.input_tokens)||!Number.isSafeInteger(u?.output_tokens)||u.input_tokens<0||u.output_tokens<0)throw Error("Usage unavailable");
  const charge=u.input_tokens+u.output_tokens*5;actual+=charge;await persist({actual_micros:actual});
  if(charge>upper||actual>CAP||out.status!=="completed")throw Error("Pilot cost or completion guard");
  const parts=(out.output||[]).flatMap(v=>v.content||[]);
  if(parts.some(v=>v.type==="refusal"))throw Error("Model refusal");
  return JSON.parse(parts.filter(v=>v.type==="output_text").map(v=>v.text).join(""));
 }
 try{
  // Generate both before rendering; the editor is blind to the incentive assignment.
  for(const a of assignments){
   try{
    const d=await call("pilot_draft",common+" Generate six distinct concepts, assess weaknesses, and pick the strongest."+ (a.arm==="incentive"?incentive:""),{setting:"nighttime lookout",duration:15},draft);
    if(d.concepts?.length!==6)throw Error("Insufficient concepts");
    const v=await call("pilot_review",common+" Act as an independent skeptical script editor. Remove generic dialogue and improve the hook and ending while preserving the 15-second constraint.",{script:d.script},reviewed);
    validatePilotScript(v.script);scripts.push({blindId:a.blindId,script:v.script,critique:v.critique});
    await persist({scripts});
   }catch(e){outcomes.push({blindId:a.blindId,state:"script-failed",error:String(e.message).slice(0,150)});await persist({outcomes});}
  }
  for(const s of scripts){
   let locked=false;
   try{
    const until=Date.now()+120000;while(!(locked=tryCommercialSlot())){if(Date.now()>until)throw Error("Local engine busy");await new Promise(r=>setTimeout(r,2000));}
    const path=fileURLToPath(new URL("./vmv-approved-render.mjs",import.meta.url));
    await new Promise((resolve,reject)=>{const child=spawn(process.execPath,[path,"--source=influencer","--influencer-id="+s.blindId],{stdio:["ignore","pipe","pipe"],env:{...process.env,ELEVENLABS_API_KEY:"",AI_GATEWAY_API_KEY:"",FAL_KEY:"",MODELSLAB_API_KEY:"",OPENAI_API_KEY:""}});
     child.stdout.on("data",()=>{});let error="";child.stderr.on("data",b=>{error=(error+b).slice(-500)});const timer=setTimeout(()=>child.kill("SIGKILL"),720000);child.once("error",e=>{clearTimeout(timer);reject(e)});child.once("close",code=>{clearTimeout(timer);code===0?resolve():reject(Error("Local render failed: "+error.slice(-200)));});});
    const v=await sb.from("videos").select("id,status").contains("metadata",{pilotKey:"influencer-"+s.blindId}).eq("status","ready").limit(1);
    if(v.error||!v.data?.[0]?.id)throw Error("Private video not registered");
    outcomes.push({blindId:s.blindId,state:"ready",videoId:v.data[0].id});
   }catch(e){outcomes.push({blindId:s.blindId,state:"render-failed",error:String(e.message).slice(0,150)});}
   finally{if(locked)releaseCommercialSlot();}
   await persist({outcomes});
  }
  const count=outcomes.filter(x=>x.state==="ready").length;await persist({state:count===2?"ready":count===1?"partial":"failed",scripts,outcomes,actual_micros:actual});
  logger.log("influencer_pilot_finished",{ready:count,costUpperEstimateMicros:actual});
 }catch{try{await persist({state:"failed",scripts,outcomes});}catch{}logger.error("influencer_pilot_stopped");}
}
