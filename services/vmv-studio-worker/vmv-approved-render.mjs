// Reusable two-bone limb solver and foot-planted walk cycle.
export function joint(ax,ay,bx,by,l1,l2,bend=1){
 const dx=bx-ax,dy=by-ay,d=Math.hypot(dx,dy)||.001,r=Math.max(Math.abs(l1-l2)+.01,Math.min(l1+l2-.01,d)),ux=dx/d,uy=dy/d;
 const along=(l1*l1-l2*l2+r*r)/(2*r),side=Math.sqrt(Math.max(0,l1*l1-along*along))*bend;
 return [ax+ux*along-uy*side,ay+uy*along+ux*side];
}
export function walkPose(t){
 const start=6.03,period=.64,speed=224,p=Math.max(0,Math.min(1.36,t-start)),distance=speed*p;
 const foot=(phase,offset)=>{const clock=p/period+phase,cycle=Math.floor(clock),u=clock-cycle;const stride=speed*period;let x=-stride*cycle+offset,y=0;
 if(u>.58){const q=(u-.58)/.42,e=q*q*(3-2*q);x-=stride*e;y=-38*Math.sin(Math.PI*q);}
 return {x:x+distance,y};};
 return {distance,feet:[foot(0,-25),foot(.5,25)],bob:p>0?4*Math.sin(4*Math.PI*p/period):0};
}
// Owner-only proof of concept. No provider generation, no publishing, no server routes.
import {createClient} from "@supabase/supabase-js";
import sharp from "sharp";
import {manifest,extraEnd,pauses,VOICES} from "./vmv-approved-comedy.mjs";
import {pilotStory} from "./vmv-influencer-spec.mjs";
import {makeBackdrop,spriteDefs,spriteSvg,poseFor,shotFor,stage} from "./vmv-comedy-stage.mjs";
import {mkdtemp,readFile,writeFile,rm,open,mkdir,chmod,stat} from "node:fs/promises";
import {createReadStream,createWriteStream} from "node:fs";
import {execFileSync,spawn} from "node:child_process";
import {pipeline} from "node:stream/promises";
import {Readable,Transform} from "node:stream";
import {createInflateRaw} from "node:zlib";
import {once} from "node:events";
import {tmpdir} from "node:os";
import path from "node:path";
import {randomUUID,createHash} from "node:crypto";

// Dialogue-keyed arm poses: absolute upper-arm/forearm directions measured
// from vertical down, mirrored by side. No speech-amplitude driven flapping.
const rest=[8,5,0],question=[22,116,.8],emphasis=[30,137,1],soft=[15,102,.65],surprise=[38,126,1];
let tracks={};
function setTracks(){
 tracks={};
 for(const k of [0,1])for(const side of [-1,1]){
  const list=[[0,rest]];
  for(let i=0;i<turns.length;i++){const q=turns[i],dur=q.end-q.start;if(q.speaker!==k)continue;
   const main=side===(k===0?1:-1),p=main?(i===turns.length-1?emphasis:question):soft;
   if(main||dur>2.1){const begin=q.start+.02,up=begin+Math.min(.32,dur*.25),hold=q.start+dur*.66,down=q.end-.025;list.push([begin,rest],[up,p],[Math.max(up+.01,hold),p],[Math.max(hold+.01,down),rest]);}
  }
  const final=turns.at(-1);if(k!==final.speaker){list.push([final.start+Math.min(.25,(final.end-final.start)*.3),rest],[final.end-.03,surprise],[final.end+.65,surprise]);}
  tracks[k+":"+side]=list.sort((a,b)=>a[0]-b[0]);
 }
}
function actingArm(t,k,side){
 const track=tracks[k+":"+side];let p=track[0][1];
 for(let i=1;i<track.length;i++){const [end,next]=track[i], [start,prev]=track[i-1];if(t>=end){p=next;continue}const q=Math.max(0,Math.min(1,(t-start)/(end-start))),e=q*q*(3-2*q);p=prev.map((x,j)=>x+(next[j]-x)*e);break;}
 const [a,b,amount]=p,open=Math.min(amount,Math.max(0,Math.min(1,(b-75)/25))),rad=Math.PI/180,sx=side*41,sy=110;
 const ex=sx+side*72*Math.sin(a*rad),ey=sy+72*Math.cos(a*rad),wx=ex+side*68*Math.sin(b*rad),wy=ey+68*Math.cos(b*rad);
 return {sx,sy,ex,ey,wx,wy,open,rotation:-side*b};
}

let backgroundData="",sprites={};
const backgroundKey="backgrounds/approved-v4-"+String(process.argv.find(x=>x.startsWith("--source="))||"test").replace("--source=","").replace(/[^a-z0-9-]/g,"")+".jpg";
async function prepareBackground(refs,item){
 const bytes=await sharp(Buffer.from(makeBackdrop(item.key))).jpeg({quality:93}).toBuffer();
 const m=await sharp(bytes).metadata();if(m.width!==1080||m.height!==1920)throw Error("Background dimensions");
 if(refs){const cached=await refs.download(backgroundKey);if(cached.error){const up=await refs.upload(backgroundKey,bytes,{contentType:"image/jpeg",upsert:false});if(up.error)throw Error("Cannot store background");}}
 backgroundData="data:image/jpeg;base64,"+(await sharp(bytes).resize(720,1280).jpeg({quality:92}).toBuffer()).toString("base64");
 const names=Object.keys(spriteDefs);for(const name of names){const asset="props/cinema-v4/"+name+".png",png=await sharp(Buffer.from(spriteSvg(name))).png().toBuffer(),meta=await sharp(png).metadata();if(!meta.hasAlpha)throw Error("Sprite lacks alpha");sprites[name]="data:image/png;base64,"+png.toString("base64");if(refs){const cached=await refs.download(asset);if(cached.error){const up=await refs.upload(asset,png,{contentType:"image/png",upsert:false});if(up.error)throw Error("Cannot store sprite "+name);}}}
 console.log("FONDO Y OBJETOS VALIDOS",JSON.stringify({scene:item.scene,width:1080,height:1920,transparentProps:names.length}));
}
function targetArm(t,k,side,item,duration){
 const pos=poseFor(item.key,k,t,turns,duration),final=turns.at(-1).start,inner=k===0?1:-1,sx=side*41,sy=110;
 if(side!==inner)return null;
 const p=pos.progress, local=(x,y)=>({x:x-pos.x,y:y-pos.y});
 if(item.key==="multa"){const q=p(final+.15,final+.85),r=p(duration+.12,duration+1.12),x=490-244*q+210*r; if(k===1&&t<final+.55)return local(x,804);if(k===0&&t>=final+.5)return local(x-48,804);}
 if(item.key==="adivina"&&k===0&&t>=duration-.3&&t<duration+.15)return local(304,815);
 if(item.key==="audifonos"&&k===0&&((t>=turns[1].start-.15&&t<turns[1].start+.24)||(t>=duration&&t<duration+.3)))return {x:68,y:32};
 if(item.key==="cake"&&k===0&&t>duration+1.6)return {x:76,y:65};
 if(item.key==="favor"&&t>=turns[2].start&&t<turns[2].end+.05)return local(360,753);
 if(item.key==="ahorrar"&&t>duration){const q=p(duration+.15,duration+2.25);return local(k===0?260-170*q:369+150*q,857-30*Math.sin(q*Math.PI));}
 return null;
}
function posedArm(t,k,side,item,duration){
 const a=actingArm(t,k,side),g=targetArm(t,k,side,item,duration);
 if(!g)return a;
 const dx=g.x-a.sx,dy=g.y-a.sy,d=Math.hypot(dx,dy)||.001,dist=Math.max(5,Math.min(139,d)),wx=a.sx+dx*dist/d,wy=a.sy+dy*dist/d,[ex,ey]=joint(a.sx,a.sy,wx,wy,72,68,-side);
 return {sx:a.sx,sy:a.sy,ex,ey,wx,wy,open:.45,rotation:Math.atan2(-(wx-ex),wy-ey)*180/Math.PI};
}
function sceneSvg(t,states,camera="wide",story="multa",duration=turns.at(-1).end){
 const f=n=>Number(n.toFixed(2)), cl=x=>Math.max(0,Math.min(1,x)),ease=(a,b)=>{const x=cl((t-a)/(b-a));return x*x*(3-2*x)};
 const defs=`<defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#f6e9d7"/><stop offset="1" stop-color="#d9c8b3"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#c49c79"/><stop offset="1" stop-color="#9e775c"/></linearGradient><linearGradient id="cab" x2="0" y2="1"><stop stop-color="#a7b5a0"/><stop offset="1" stop-color="#788b78"/></linearGradient><linearGradient id="window" x2="0" y2="1"><stop stop-color="#b5d9db"/><stop offset="1" stop-color="#fce8bd"/></linearGradient></defs>`;
 const bg=`<g id="background"><image width="720" height="1280" preserveAspectRatio="xMidYMid slice" href="${backgroundData}"/></g>`;
 const outline="#27262a";const design=manifest.find(m=>m.key===story)||manifest[0];
 const mouthShapes={A:[15,1.5],B:[14,5],C:[17,9],D:[16,15],E:[10,10],F:[7,10],G:[13,6],H:[14,9],X:[12,1.5]};
 function actor(k,a){
  const woman=k===1,skin=["#fff0d4","#ead0ae","#f4d9be","#dcb697","#ffe4ce"][design.look%5],talk=cl(a.talking||0),accent=cl(a.accent||0),shock=k!==turns.at(-1).speaker?ease(turns.at(-1).start+.15,turns.at(-1).end):0,escape=0,exit=0,turn=0;
  const walking=false,walk={distance:0,bob:0};
  const {x,y,seat}=poseFor(story,k,t,turns,duration),stride=0;
  const suspicious=woman?ease(2.7,3.5):0,angry=woman&&["avion","mivida","chatgpt","audifonos"].includes(story)?ease(turns.at(-1).start,turns.at(-1).start+.3)*.7:0,panic=0;
  const recoil=shock*(woman?11:-11);
  const tilt=f((woman?-1:1)*(talk*1.4+accent*2.1)+shock*12-escape*10-panic*7+recoil);
  const look=f((woman?-1:1)*(5+talk*2)-escape*12),eyeH=f(Math.max(1,(17+shock*8+panic*7-angry*5)*(1-cl(a.blink||0))));
  const m=mouthShapes[a.shape]||mouthShapes.X,n=mouthShapes[a.next]||m,q=cl(a.blend||0),rx=f(m[0]*(1-q)+n[0]*q),ry=f(m[1]*(1-q)+n[1]*q+shock*5*(1-talk));
  const mouth=ry<3?`<path d="M${-rx} 40Q0 ${44-shock*9} ${rx} 40" stroke="${outline}" fill="none" stroke-width="4" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#33272a"/><path d="M${-rx*.65} ${42-ry*.48}H${rx*.65}" stroke="#fff" stroke-width="${Math.max(2,ry*.28)}"/><ellipse cy="${42+ry*.6}" rx="${rx*.45}" ry="${Math.max(1,ry*.2)}" fill="#d67d77"/>`;
  const arm=(side)=>{
   const p=posedArm(t,k,side,design,duration),{sx,sy,ex,ey,wx,wy,open,rotation}=p;
   const hand=open>.25?`<path d="M-6 0Q-10 4 -9 10L-6 16Q-3 20 1 18L7 15Q11 13 10 9L8 5L12 1Q13 -2 9 -3L4 2L2 5L1 0Z" fill="${skin}" stroke="${outline}" stroke-width="2.8" stroke-linejoin="round"/><path d="M-3 8L-2 14M2 8L3 14" stroke="#aa8b71" stroke-width="1.4" stroke-linecap="round"/>`:`<ellipse cy="8" rx="8" ry="10" fill="${skin}" stroke="${outline}" stroke-width="3"/><path d="M-4 6L4 6M-3 10L3 10" stroke="#aa8b71" stroke-width="1.3" stroke-linecap="round"/>`;
   return `<g><path d="M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}L${f(wx)} ${f(wy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><g transform="translate(${f(wx)} ${f(wy)}) rotate(${f(rotation)})">${hand}</g></g>`;
  };
  const legs=[-1,1].map((side,i)=>{const hip=side*20,fx=side*(seat?52:36),fy=seat?386:445;const [kx,ky]=seat?[side*66,293]:joint(hip,248,fx,fy,105,105,-side);return `<path d="M${hip} 248L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(fx-5)}" cy="${f(fy+4)}" rx="25" ry="12" fill="${design.look%2?"#ded6c7":"#f4ebdc"}" stroke="${outline}" stroke-width="4"/>`;}).join("");
  const head=`<g id="head-${k}" transform="rotate(${tilt} 0 60)"><ellipse rx="${61+design.look%3*4}" ry="${68+design.look%4*3}" fill="${skin}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-62 0Q-81-55-43-80Q0-99 47-75Q79-55 64 5L45-21Q12-50-22-43Q-47-25-62 0Z" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/><path d="M52-48Q89-54 88-14Q86 18 65 30" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/><circle cx="56" cy="-38" r="7" fill="#dfad68"/>`:`<path d="M-60-22Q-61-70-28-72Q-14-92 9-77Q42-87 60-48L53-22Q28-46 4-43Q-22-32-50-36Z" fill="${design.hair[0]}" stroke="${outline}" stroke-width="4"/>`}${[1,5,8].includes(design.look)&&!woman?`<path d="M-44-25H-4V13H-44ZM4-25H44V13H4ZM-4-9H4" stroke="${outline}" stroke-width="4" fill="none"/>`:[2,4,6].includes(design.look)&&woman?`<circle cx="63" cy="-63" r="24" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/>`:[3,7,9].includes(design.look)&&!woman?`<path d="M-25 22Q0 13 25 22L20 29Q0 24-20 29Z" fill="${design.hair[0]}"/>`:""}${[-23,23].map((cx,i)=>`<ellipse cx="${cx}" cy="-8" rx="16" ry="${eyeH}" fill="#fffdf8" stroke="${outline}" stroke-width="3"/><ellipse cx="${cx+look}" cy="-5" rx="6" ry="${f(Math.max(1,eyeH*.64))}" fill="${outline}"/><path d="M${cx-15} ${-35-shock*8-panic*8+(i?1:-1)*angry*8}Q${cx} ${-45-shock*7-panic*9+angry*8} ${cx+15} ${-35+shock*(i?4:-3)-(i?1:-1)*angry*8}" stroke="${outline}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}<path d="M-2 4Q-10 18 2 19" stroke="${outline}" stroke-width="3" fill="none" stroke-linecap="round"/>${mouth}</g>`;
  return `<g id="actor-${k}" transform="translate(${f(x)} ${y})"><ellipse cx="0" cy="${seat?403:462}" rx="63" ry="11" fill="#342c28" opacity=".28"/><g id="legs-${k}">${legs}</g><g transform="rotate(${f(tilt*.65-walk.distance*.025*(woman?0:1))} 0 245)"><ellipse cy="167" rx="51" ry="92" fill="${design.colors[k]}" stroke="${outline}" stroke-width="5"/><path d="M-27 95Q0 114 27 95" stroke="${outline}" stroke-width="3" fill="none"/>${design.look%3===0?`<path d="M-40 162H40M-41 184H41" stroke="#f5e4ce" stroke-width="5" opacity=".75"/>`:design.look%3===1?`<path d="M0 111V245" stroke="#f7ead3" stroke-width="4" opacity=".75"/><circle cx="0" cy="145" r="3" fill="#e4e0cf"/><circle cx="0" cy="175" r="3" fill="#e4e0cf"/>`:`<rect x="12" y="126" width="24" height="27" rx="4" fill="#f5e4d5" opacity=".68"/>`}${arm(-1)}${arm(1)}${head}</g></g>`;
 }
 const points=(k,side)=>{const pos=poseFor(story,k,t,turns,duration),a=posedArm(t,k,side,design,duration),woman=k===1,state=states[k],shock=k!==turns.at(-1).speaker?ease(turns.at(-1).start+.15,turns.at(-1).end):0,tilt=f((woman?-1:1)*(cl(state.talking||0)*1.4+cl(state.accent||0)*2.1)+shock*12+shock*(woman?11:-11)),r=tilt*.65*Math.PI/180;return {x:pos.x+a.wx*Math.cos(r)-(a.wy-245)*Math.sin(r),y:pos.y+245+a.wx*Math.sin(r)+(a.wy-245)*Math.cos(r)};};
 const layers=stage(story,t,turns,duration,points,sprites);
 const left=poseFor(story,0,t,turns,duration),right=poseFor(story,1,t,turns,duration);
 const view=camera==="right"?Math.min(355,Math.max(0,right.x-177))+" "+(right.y-155)+" 355 631.1111":camera==="left"?Math.min(355,Math.max(0,left.x-177))+" "+(left.y-155)+" 355 631.1111":camera==="reaction"?(turns.at(-1).speaker===0?"395 475 280 497.7778":"45 475 280 497.7778"):camera==="cakeclose"?"175 450 360 640":camera==="detail"?layers.detail:camera==="two"?"0 0 720 1280":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${layers.back}${actor(0,states[0])}${actor(1,states[1])}${layers.front}${layers.overlay}</svg>`;

}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));

const influencerId=String(args["--influencer-id"]||"");
const isInfluencer=Boolean(influencerId);
if(isInfluencer){
 if(process.env.VMV_INFLUENCER_PILOT!=="incentives-pair-001"||!/^pair-001-[12]$/.test(influencerId)||args["--reuse-id"]||args["--self-test"])throw Error("Pilot authorization missing");
 const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
 if(!pair)throw Error("Pilot storage unavailable");
 const client=createClient(...pair,{db:{schema:"vmv_viral"}});
 const row=await client.from("influencer_pilot_v1").select("state,scripts").eq("id","incentives-pair-001").single();
 const item=row.data?.scripts?.find(x=>x.blindId===influencerId);
 if(row.error||row.data?.state!=="working"||!item?.script)throw Error("No admitted pilot script");
 manifest.push(pilotStory(item.script));
}
const source=String(args["--source"]||"");
if(isInfluencer&&source!=="influencer")throw Error("Invalid influencer source");
let story=manifest.find(m=>m.source===source)||(args["--self-test"]?manifest[0]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const reuseId=String(args["--reuse-id"]||"");const isReuse=Boolean(reuseId);if(isReuse&&!/^[a-f0-9-]{36}$/i.test(reuseId))throw Error("Invalid reuse job");let reuseJob=null,voiceMode=isInfluencer?"preview":"professional";const pilotKey=isInfluencer?"influencer-"+influencerId:isReuse?"reuse-"+reuseId:"approved-comedy-v4-20261213-"+story.key+"-01";
const synthetic=item=>item.lines.map((q,i)=>({start:i*2.4,end:(i+1)*2.4,speaker:q[0]}));
let turns=synthetic(story);
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){
 manifest.push(pilotStory({title:"Prueba de escena",dialogue:[{speaker:0,line:"¿Por qué estás aquí tan temprano?"},{speaker:1,line:"Para ver salir el sol."},{speaker:0,line:"Estamos mirando al oeste."}]}));
 for(const item of manifest){turns=synthetic(item);setTracks();await prepareBackground(null,item);const duration=turns.at(-1).end;
 for(const t of [0,1,turns.at(-1).start+.1,duration+.15,duration+(extraEnd[item.key]||1)-.1]){const c=shotFor(item.key,t,turns,duration),svg=sceneSvg(t,[{shape:"D",talking:1},{shape:"X"}],c,item.key,duration);const geometry=svg.replace(/data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+/g,"[image]");if(/(?:NaN|Infinity|undefined)/.test(geometry))throw Error("Invalid motion "+item.key+" t="+t+" "+geometry.match(/.{0,60}(?:NaN|Infinity|undefined).{0,60}/)?.[0]);const r=await sharp(Buffer.from(svg)).metadata();if(r.width!==720||r.height!==1280)throw Error("Frame dimensions");await sharp(Buffer.from(svg)).png().toBuffer();}
 for(let t=0;t<duration+1;t+=.07)for(const k of [0,1])for(const side of [-1,1]){const p=posedArm(t,k,side,item,duration);if(Math.abs(Math.hypot(p.ex-p.sx,p.ey-p.sy)-72)>.02||Math.abs(Math.hypot(p.wx-p.ex,p.wy-p.ey)-68)>.02)throw Error("Limb length "+item.key);}
 }console.log("Approved Cinema: 10 scripts, 9:16 sets, transparent props and staging validated");process.exit(0);
}
if(!manifest.some(m=>m.source===source))throw Error("Unapproved script");
const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
if(!pair)throw Error("Owner storage configuration unavailable");
const sb=createClient(...pair,{db:{schema:"vmv_viral"}});
const bucketName="vmv-cinema-assets";
let bucket=await sb.storage.getBucket(bucketName);
if(bucket.error){const made=await sb.storage.createBucket(bucketName,{public:false,fileSizeLimit:8_000_000,allowedMimeTypes:["image/jpeg","image/png","application/json","audio/mpeg"]});bucket=await sb.storage.getBucket(bucketName);if(bucket.error)throw Error("Private asset store unavailable");}
if(bucket.data?.public!==false)throw Error("Asset bucket must be private");
const refs=sb.storage.from(bucketName),media=sb.storage.from("vmv-viral-media");
if(isReuse){const q=await sb.from("jobs").select("id,state,data").eq("id",reuseId).single();if(q.error||q.data?.state!=="working"||q.data?.data?.reuseSpec?.key!==source)throw Error("Reuse admission not found");reuseJob=q.data;const spec=reuseJob.data.reuseSpec;if(!["preview","professional"].includes(spec.voiceMode)||!Array.isArray(spec.lines)||spec.lines.length!==story.lines.length||spec.lines.some((x,i)=>x[0]!==story.lines[i][0]||typeof x[1]!=="string"||x[1].length>220))throw Error("Invalid reuse spec");story={...story,lines:spec.lines};voiceMode=spec.voiceMode;}
const existing=await sb.from("videos").select("id").contains("metadata",{pilotKey}).limit(1);if(existing.error)throw existing.error;if(existing.data?.length){console.log("VIDEO EXISTENTE:",existing.data[0].id);process.exit(0);}
const dir=await mkdtemp(path.join(tmpdir(),"vmv-lipsync-"));
const file=n=>path.join(dir,n);
function run(cmd,a,timeout=120000){return execFileSync(cmd,a,{timeout,maxBuffer:8*1024*1024,stdio:["ignore","pipe","pipe"]})}
async function getRef(name,limit){const r=await refs.download(source+"/"+name);if(r.error)throw r.error;if(r.data.size>limit)throw Error("Reference too large");return Buffer.from(await r.data.arrayBuffer())}
async function installRhubarb(){
 if(process.env.RHUBARB_BIN)return process.env.RHUBARB_BIN;
 try{run("rhubarb",["--version"],5000);return "rhubarb"}catch{}
 if(process.platform!=="linux"||process.arch!=="x64")throw Error("Pilot installer requires Linux x64");
 const url="https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Linux.zip";
 const zip=file("rhubarb.zip"),dst=path.join(tmpdir(),"vmv-rhubarb-1.14.0");await mkdir(dst,{recursive:true});
 try{const cached=await readFile(path.join(dst,".ready"),"utf8");run(cached,["--version"],5000);return cached;}catch{}
 const r=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!r.ok||!r.body)throw Error("Rhubarb download failed: "+r.status);
 let bytes=0;await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,enc,cb){bytes+=chunk.length;cb(bytes>100_000_000?Error("Archive too large"):null,chunk)}}),createWriteStream(zip));
 if(bytes!==87225003)throw Error("Unexpected release archive size");
 // Extract the pinned release without requiring unzip or installing OS packages.
 const fd=await open(zip,"r");let binary=null;
 try{
  const size=(await fd.stat()).size,tail=Buffer.alloc(Math.min(size,65557));await fd.read(tail,0,tail.length,size-tail.length);
  let e=-1;for(let i=tail.length-22;i>=0;i--)if(tail.readUInt32LE(i)===0x06054b50){e=i;break}
  if(e<0)throw Error("Invalid ZIP");const count=tail.readUInt16LE(e+10),len=tail.readUInt32LE(e+12),offset=tail.readUInt32LE(e+16);
  if(count>10000||len>8_000_000||offset+len>size)throw Error("Unsupported ZIP");
  const cd=Buffer.alloc(len);await fd.read(cd,0,len,offset);let p=0,total=0;
  for(let i=0;i<count;i++){
   if(p+46>len||cd.readUInt32LE(p)!==0x02014b50)throw Error("Bad ZIP entry");
   const method=cd.readUInt16LE(p+10),packed=cd.readUInt32LE(p+20),unpacked=cd.readUInt32LE(p+24),nl=cd.readUInt16LE(p+28),el=cd.readUInt16LE(p+30),cl=cd.readUInt16LE(p+32),local=cd.readUInt32LE(p+42);
   const name=cd.subarray(p+46,p+46+nl).toString("utf8");p+=46+nl+el+cl;
   if(!name||name.startsWith("/")||name.includes("\\")||name.split("/").includes(".."))throw Error("Unsafe ZIP path");
   const target=path.join(dst,name);total+=unpacked;if(total>350_000_000)throw Error("Archive expanded too far");
   if(name.endsWith("/")){await mkdir(target,{recursive:true});continue}
   await mkdir(path.dirname(target),{recursive:true});
   const header=Buffer.alloc(30);await fd.read(header,0,30,local);if(header.readUInt32LE(0)!==0x04034b50)throw Error("Invalid local header");
   const start=local+30+header.readUInt16LE(26)+header.readUInt16LE(28);
   if(start+packed>size||![0,8].includes(method))throw Error("Unsupported ZIP member");
   if(!packed){await writeFile(target,Buffer.alloc(0));continue}
   let written=0;const guard=new Transform({transform(chunk,enc,cb){written+=chunk.length;cb(written>unpacked?Error("ZIP member exceeded declared size"):null,chunk)}});
   const input=createReadStream(zip,{start,end:start+packed-1});
   if(method===8)await pipeline(input,createInflateRaw(),guard,createWriteStream(target));else await pipeline(input,guard,createWriteStream(target));
   if(written!==unpacked)throw Error("ZIP member size mismatch");
   if(path.basename(name)==="rhubarb"){binary=target;await chmod(target,0o755)}
  }
 }finally{await fd.close()}
 if(!binary)throw Error("Rhubarb executable missing");await writeFile(path.join(dst,".ready"),binary);return binary;
}
async function approvedVoice(){
 const key=isInfluencer?"forbidden-influencer-audio":isReuse?"reuse-audio/"+reuseId+".json":"approved-audio/v4-20261213/"+story.key+".json",claim=key+".attempt";
 const saved=await refs.download(key);
 let data;
 if(!saved.error){data=JSON.parse(await saved.data.text());}
 else{
  if(!process.env.ELEVENLABS_API_KEY)throw Error("ElevenLabs API key unavailable");
  const lock=await refs.upload(claim,Buffer.from(JSON.stringify({model:"eleven_v4",title:story.title,at:new Date().toISOString()})),{contentType:"application/json",upsert:false});
  if(lock.error)throw Error("Voice attempt already recorded or storage unavailable; no automatic repeat");
  const request={inputs:story.lines.map(([speaker,line,emotion])=>({voice_id:VOICES[speaker],text:"["+emotion+"] "+line})),model_id:"eleven_v4",language_code:"es"};
  const r=await fetch("https://api.elevenlabs.io/v1/text-to-dialogue/with-timestamps?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":process.env.ELEVENLABS_API_KEY,"Content-Type":"application/json"},body:JSON.stringify(request),signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw Error("ElevenLabs v4 HTTP "+r.status);
  data=await r.json();
  if(typeof data.audio_base64!=="string"||data.audio_base64.length>6_000_000)throw Error("Invalid ElevenLabs audio");
  const up=await refs.upload(key,Buffer.from(JSON.stringify(data)),{contentType:"application/json",upsert:false});if(up.error)throw Error("Voice generated but could not cache; no retry");
 }
 if(!Array.isArray(data.voice_segments)||data.voice_segments.length!==story.lines.length||typeof data.audio_base64!=="string")throw Error("Missing per-speaker alignment");
 const segments=data.voice_segments;
 turns=segments.map((q,i)=>{const speaker=story.lines[i][0];if(q.dialogue_input_index!==i||q.voice_id!==VOICES[speaker]||!Number.isFinite(q.start_time_seconds)||!Number.isFinite(q.end_time_seconds)||q.end_time_seconds<=q.start_time_seconds||(i&&q.start_time_seconds<segments[i-1].end_time_seconds-.1))throw Error("Invalid ElevenLabs alignment");return {start:q.start_time_seconds,end:q.end_time_seconds,speaker};});
 await writeFile(file("voice-raw.mp3"),Buffer.from(data.audio_base64,"base64"));
 const raw=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice-raw.mp3")]).toString().trim());
 if(!Number.isFinite(raw)||raw<3||raw>35||Math.abs(raw-turns.at(-1).end)>1.5)throw Error("Unexpected dialogue duration");
 const pause=pauses[story.key];if(pause){const at=turns[pause.before].start,d=pause.seconds;run("ffmpeg",["-y","-v","error","-i",file("voice-raw.mp3"),"-filter_complex","[0:a]atrim=end="+at+",asetpts=PTS-STARTPTS[a];anullsrc=r=44100:cl=mono,atrim=duration="+d+"[p];[0:a]atrim=start="+at+",asetpts=PTS-STARTPTS[b];[a][p][b]concat=n=3:v=0:a=1[o]","-map","[o]","-c:a","libmp3lame","-q:a","2",file("voice.mp3")]);turns=turns.map((q,i)=>i>=pause.before?{...q,start:q.start+d,end:q.end+d}:q);}
 else await writeFile(file("voice.mp3"),Buffer.from(data.audio_base64,"base64"));
 console.log("ELEVENLABS V4 VALIDADO",JSON.stringify({title:story.title,turns:turns.length}));
}
async function previewVoice(){
 const python="/opt/vmv-tts/bin/python",modelDir=path.join(tmpdir(),"vmv-piper-preview");
 await mkdir(modelDir,{recursive:true});
 const model=path.join(modelDir,"es_ES-sharvard-medium.onnx");
 try{await stat(model);await stat(model+".json");}catch{run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000);}
 const conf=JSON.parse(await readFile(model+".json","utf8"));if(Number(conf.num_speakers)<2)throw Error("Two local voices unavailable");
 const parts=[];let clock=0;turns=[];
 for(let i=0;i<story.lines.length;i++){
  const [speaker,line]=story.lines[i],wav=file("speech-"+i+".wav"),part=file("part-"+i+".wav");
  run(python,["-m","piper_tts","-m",model,"-f",wav,"--speaker",String(speaker),"--",line],30000);
  const gap=.13+(pauses[story.key]?.before===i+1?pauses[story.key].seconds:0);
  run("ffmpeg",["-y","-v","error","-i",wav,"-af","apad=pad_dur="+gap,"-ar","24000","-ac","1","-c:a","pcm_s16le",part]);
  const d=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",part]).toString().trim());
  if(!Number.isFinite(d)||d<=gap)throw Error("Invalid local voice");turns.push({start:clock,end:clock+d-gap,speaker});clock+=d;parts.push(part);
 }
 await writeFile(file("concat.txt"),parts.map(p=>"file '"+p+"'").join("\n"));run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",file("concat.txt"),"-c:a","libmp3lame","-q:a","3",file("voice.mp3")]);
 console.log("VISTA PREVIA LOCAL VALIDADA");
}
try{
 console.log(voiceMode==="preview"?"Preparando voz de prueba local...":"Preparando voces ElevenLabs v4 y escena por capas...");
 const voiceProvider=voiceMode==="preview"?"piper-preview":"eleven_v4";
 try{if(voiceMode==="preview")await previewVoice();else await approvedVoice();}catch(e){console.log("VOZ BLOQUEADA:",String(e?.message||e).slice(0,200));throw e;}
 await prepareBackground(refs,story);
 setTracks();
 const duration=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice.mp3")]).toString().trim());
 if(!Number.isFinite(duration)||duration<3||duration>37||Math.abs(duration-turns.at(-1).end)>1.5)throw Error("Unsupported audio duration");
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 if(isInfluencer&&duration>14.5)throw Error("Pilot speech exceeds target duration; no truncation");
 const totalDuration=isInfluencer?15:duration+(extraEnd[story.key]||1);
 const pcm=run("ffmpeg",["-v","error","-i",file("voice.mp3"),"-f","s16le","-ac","1","-ar","16000","pipe:1"]);
 const samples=new Int16Array(Math.floor(pcm.length/2));for(let i=0;i<samples.length;i++)samples[i]=pcm.readInt16LE(i*2);
 const states=[{energy:0,accent:0,talking:0},{energy:0,accent:0,talking:0}];
 async function renderFrame(t){
  const current=speakerAt(t),e=energyAt(samples,t),cue=cues.find(c=>t>=c.start&&t<c.end);
  for(let k=0;k<2;k++){const a=states[k],active=k===current,target=active?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);a.active=active;a.talking=a.talking*.73+(active?1:0)*.27;a.reaction=k!==turns.at(-1).speaker?smooth(turns.at(-1).start,turns.at(-1).end,t):0;a.anger=k===1&&story.key==="amiga"?smooth(4.16,4.42,t):0;a.shape=active?cue?.value||"X":"X";a.next=active&&cue&&speakerAt(cue.end+.001)===k?shapeAt(cues,cue.end+.001):"X";a.blend=active&&cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;a.blink=blinkAt(t+k*.74,duration);}
  const camera=shotFor(story.key,t,turns,duration);
  return sharp(Buffer.from(sceneSvg(t,states,camera,story.key,duration))).removeAlpha().raw().toBuffer();
 }
 console.log("Renderizando personajes articulados y planos...");
 const output=file("pilot.mp4");
 let soundFile=file("voice.mp3");const fx=story.key==="mivida"?{freq:860,at:turns[2].start,seconds:1.8,volume:.055}:story.key==="cake"?{freq:390,at:duration+.5,seconds:.85,volume:.025}:story.key==="favor"?{freq:95,at:turns[2].end+.05,seconds:1.55,volume:.022}:null;
 if(fx){soundFile=file("mixed.m4a");const ms=Math.round(fx.at*1000);run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-f","lavfi","-i","sine=frequency="+fx.freq+":sample_rate=44100:duration="+fx.seconds,"-filter_complex","[0:a]apad[a];[1:a]volume="+fx.volume+",afade=t=in:d=0.04,afade=t=out:st="+Math.max(.01,fx.seconds-.15)+":d=.15,adelay="+ms+"[b];[a][b]amix=inputs=2:normalize=0:duration=longest[o]","-map","[o]","-t",String(totalDuration),"-c:a","aac","-b:a","128k",soundFile]);}
 const encoder=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",W+"x"+H,"-r",String(FPS),"-i","pipe:0","-i",soundFile,"-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","veryfast","-crf","18","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-af","apad","-t",String(totalDuration),"-movflags","+faststart",output],{stdio:["pipe","ignore","pipe"]});
 let stderr="";encoder.stderr.on("data",b=>{stderr=(stderr+b).slice(-4000)});const finished=once(encoder,"close");encoder.stdin.on("error",()=>{});
 try{for(let i=0;i<Math.ceil(totalDuration*FPS);i++){if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error("Encoder exited");if(!encoder.stdin.write(await renderFrame(i/FPS)))await Promise.race([once(encoder.stdin,"drain"),finished.then(()=>{throw Error("Encoder stopped")})])}encoder.stdin.end();const [exit]=await finished;if(exit!==0)throw Error(stderr)}catch(e){encoder.kill();throw e}
 const probe=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",output]).toString());const v=probe.streams.find(s=>s.codec_type==="video"),d=Number(probe.format.duration);
 if(!v||v.width!==W||v.height!==H||!probe.streams.some(s=>s.codec_type==="audio")||Math.abs(d-totalDuration)>.2)throw Error("Invalid rendered video");
 run("ffmpeg",["-v","error","-xerror","-threads","1","-i",output,"-f","null","-"]);
 if((await stat(output)).size>MAX)throw Error("Output too large");
 const buffer=await readFile(output),id=isReuse?reuseId:randomUUID(),sha=createHash("sha256").update(buffer).digest("hex");
 const up=await media.upload(id+".mp4",buffer,{contentType:"video/mp4"});if(up.error)throw up.error;
 const metadata={source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-hybrid-v1",scene:story.scene,voiceProvider,background:{source:"original-layered-illustration",asset:backgroundKey,width:1080,height:1920,fit:"cover",independent:true},motionFeatures:["dialogue-keyed-arm-poses","coordinated-elbow-wrist","open-palm-gestures","uncrossed-standing-legs","raster-background-layer","ground-contact-shadows","independent-transparent-props","object-keyframes","comic-reaction"],pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["two","right","left","reaction","two"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:null,dialogue:story.lines.map(q=>q.slice(0,2)),voiceModel:"eleven_v4",transparentProps:Object.keys(spriteDefs),voiceSegments:turns,cueCount:cues.length};
 metadata.voiceModel=voiceProvider;metadata.recipeKey=story.key;metadata.recipeVersion=isInfluencer?"influencer-pilot-v1":"approved-comedy-v4";if(isInfluencer){metadata.category="VMV Influencer";metadata.blindId=influencerId;metadata.gptPlanDraft={excluded:true};}metadata.sourceVideoId=isReuse?reuseJob.data.reuseSpec.sourceVideoId:null;metadata.preview=voiceMode==="preview";metadata.sha256=sha;
 const topic=story.title+" - VMV Cinema 4.0 ("+story.scene+")"+(isReuse?(voiceMode==="preview"?" · Prueba de voz":" · Nueva versión"):"");
 const caption=story.caption+(voiceMode==="preview"?" | Voz de prueba local; no es una versión profesional.":"");
 if(isReuse){
  metadata.gptPlanDraft={excluded:true};
  const data={...reuseJob.data,step:"Video guardado",duration:d,title:topic,socialCaption:caption};
  const v=await sb.from("videos").update({topic,status:"ready",script:{socialTitle:topic,socialCaption:caption},media_path:id+".mp4",metadata}).eq("id",id).select("id");if(v.error||v.data?.length!==1)throw Error("Cannot save reused video");
  const j=await sb.from("jobs").update({state:"ready",data}).eq("id",id).eq("state","working").select("id");if(j.error||j.data?.length!==1)throw Error("Cannot finalize reuse job");
  console.log("VIDEO GUARDADO:",JSON.stringify({id}));
 }else{
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:topic,p_caption:caption,p_metadata:metadata,p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;if(reg.data.duplicate)await media.remove([id+".mp4"]);console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
 }

}finally{await rm(dir,{recursive:true,force:true})}
