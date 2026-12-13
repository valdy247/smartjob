import {spawn} from "node:child_process";
import {cinemaIdentity,renderCommercialCinema} from "./cinema-contract.mjs";
import {cinemaBrokerCapabilities} from "./cinema-broker.mjs";
import {recordCinemaReceipt} from "./cinema-meter.mjs";
import {normalizeCinemaStoryboard} from "./cinema-storyboard.mjs";
import {renderStoryboardWithProviders} from "./cinema-story-provider.mjs";
const required=["ELEVENLABS_API_KEY","AI_GATEWAY_API_KEY","OPENAI_API_KEY"];
export function cinemaRuntimeEnabled(env=process.env){return env.VMV_CINEMA_RENDER_ENABLED==="true"&&required.every(k=>typeof env[k]==="string"&&env[k].length>=16);}
async function runMedia(exe,args,timeout,cwd){
 if(!["ffmpeg","ffprobe"].includes(exe)||!Array.isArray(args)||!Number.isInteger(timeout)||timeout<1||timeout>120000)throw Error("invalid_media_command");
 if(exe==="ffmpeg"){const limited=["-filter_threads","1","-filter_complex_threads","1"];for(const a of args){if(a==="-i")limited.push("-threads","1");limited.push(a);}limited.splice(limited.length-1,0,"-threads","1");args=limited;}
 return new Promise((resolve,reject)=>{
  const p=spawn(exe,args,{cwd,env:{PATH:process.env.PATH||"/usr/bin:/bin",LANG:"C.UTF-8"},stdio:["ignore","pipe","ignore"]});let out="",finished=false;
  const timer=setTimeout(()=>{p.kill("SIGKILL");},timeout);
  const finish=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);err?reject(err):resolve(value);};
  p.stdout.on("data",b=>{out+=b.toString();if(out.length>4096)p.kill("SIGKILL");});
  p.on("error",()=>finish(Error("media_command_failed")));p.on("close",n=>n===0?finish(null,out):finish(Error("media_command_failed")));
 });
}
const command=(exe,args,timeout,cwd)=>runMedia(exe,args,timeout,cwd);
async function duration(file){const s=await runMedia("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",file],15000);const d=Number(s);if(!Number.isFinite(d)||d<=0)throw Error("invalid_media_duration");return d;}
async function loadOriginal(){
 const [cinema,{generateImage,experimental_generateVideo,gateway},{default:sharp}]=await Promise.all([import("../cinema-pilot.mjs"),import("ai"),import("sharp")]);
 const gatewayLookup=async id=>{
  let timer;
  try { return await Promise.race([gateway.getGenerationInfo({id}),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),4000);})]); }
  finally {clearTimeout(timer);}
 };
 return {...cinema,validate:cinema.validateCinema,render:cinema.renderCinemaPilot,generateVideo:experimental_generateVideo,gatewayLookup,fluxImage:async(prompt,width,height)=>{
  if(width!==720||height!==1280||typeof prompt!=="string"||prompt.length>2000)throw Error("invalid_reference_image");
  const result=await generateImage({model:"recraft/recraft-v4.1-flash",prompt,aspectRatio:"9:16",n:1,maxRetries:0,abortSignal:AbortSignal.timeout(90000)});
  const bytes=result.image?.uint8Array;if(!bytes?.length||bytes.length>20000000)throw Error("invalid_reference_image");
  return {...result,bytes:await sharp(Buffer.from(bytes),{limitInputPixels:20000000}).resize(width,height,{fit:"cover"}).jpeg({quality:80}).toBuffer(),providerMetadata:result.providerMetadata,responses:result.responses??[result.response]};
 }};
}
export async function executeCinema({claim,dir,broker,env=process.env,load=loadOriginal,fetcher=fetch}){
 if(!cinemaRuntimeEnabled(env))throw Error("cinema_runtime_disabled");
 const identity=cinemaIdentity(claim);
 const story=claim.draft.scenes===undefined?null:normalizeCinemaStoryboard(claim.draft.scenes);
 if(claim.draft.scenes!==undefined&&(!story||story.durationSeconds!==claim.draft.durationSeconds))throw Error("invalid_cinema_storyboard");
 const engine=await load();
 const caps=cinemaBrokerCapabilities({broker,fetcher});
 const record=(stage,receipt)=>recordCinemaReceipt((s,r)=>caps.recordUsage(identity,s,r),stage,receipt);
 const permit=async(stage,seconds)=>{
  const result=await caps.authorizePaid({jobId:identity.job,userId:identity.user,leaseId:identity.lease,stage,metadata:{seconds,storyboard:true}});
  if(!result.allowed)throw Error("paid_stage_denied");
 };
 const result=story?await renderStoryboardWithProviders({claim,dir,engine,media:{command,duration},billing:{permit,record},store:caps.store,fetcher}):
  await renderCommercialCinema({claim,dir,...caps,...engine,record,paidFetch:(url,opts)=>fetcher(url,{...opts,redirect:"error"}),command,duration,progress:()=>{}});
 const validDuration=story?Math.abs(result?.duration-story.durationSeconds)<=0.25:result?.duration>=7.5&&result?.duration<=12.5;
 if(!result?.review||result.review.dialoguePass!==true||!Number.isFinite(result.duration)||!validDuration||!Number.isInteger(result.bytes)||result.bytes<25000||result.bytes>50*1024*1024)throw Error("cinema_quality_gate_failed");
 return result;
}
