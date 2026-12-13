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

let backgroundData="";
const backgroundKey="backgrounds/cinema-3-1-"+storyKeyForAsset()+".jpg";
function storyKeyForAsset(){return String(process.argv.find(x=>x.startsWith("--source="))||"sinceridad").replace("--source=","").replace(/[^a-z0-9-]/g,"");}
function backdrop(key){
 const floor=(color,line,y=850)=>`<path d="M0 ${y}H720V1280H0Z" fill="${color}"/><path d="M0 ${y}H720M0 960H720M0 1090H720M0 1220H720M0 1280L170 ${y}M235 1280L285 ${y}M490 1280L425 ${y}M720 1280L550 ${y}" fill="none" stroke="${line}" stroke-width="3" opacity=".55"/>`;
 const plant=(x,y)=>`<g transform="translate(${x} ${y})"><path d="M-27 0H27L20 56H-20Z" fill="#bc7859" stroke="#785c4e" stroke-width="3"/><path d="M0 0Q-55-100-65-74Q-66-24-8-7M1 0Q48-98 68-79Q64-28 7-5M0-8Q-17-123 6-127Q35-80 0-8" fill="#749779" stroke="#52795d" stroke-width="3"/></g>`;
 const lights=(color)=>`<path d="M0 95Q360 250 720 86" stroke="#413d43" stroke-width="4" fill="none"/>${Array.from({length:8},(_,i)=>{const x=24+i*97,y=113+Math.sin(i*Math.PI/7)*74;return `<path d="M${x} ${y-12}v13" stroke="#51494b" stroke-width="4"/><circle cx="${x}" cy="${y+9}" r="18" fill="${color}" opacity=".18"/><circle cx="${x}" cy="${y+9}" r="8" fill="${color}"/>`;}).join("")}`;
 let c="";
 if(key==="sinceridad"){
 c=`<rect width="720" height="1280" fill="url(#night)"/><circle cx="560" cy="226" r="52" fill="#f5e6ca"/>${Array.from({length:10},(_,i)=>{const x=i*77-18,h=130+((i*139)%270),y=760-h;return `<rect x="${x}" y="${y}" width="68" height="${h}" fill="${i%2?"#344b65":"#283950"}"/>${Array.from({length:8},(_,n)=>`<rect x="${x+10+n%3*19}" y="${y+25+Math.floor(n/3)*36}" width="8" height="15" rx="2" fill="#e5c58b" opacity=".85"/>`).join("")}`;}).join("")}<path d="M0 755H720V875H0Z" fill="#8e7d7b"/><path d="M0 748H720" stroke="#e4b28b" stroke-width="13"/>${floor("#bb9482","#866e66",875)}${lights("#ffe3a1")}${plant(66,833)}${plant(656,833)}<g fill="#d98aa2"><circle cx="31" cy="42" r="31"/><circle cx="71" cy="18" r="30"/><circle cx="122" cy="34" r="25"/></g>`;
 }else if(key==="vecino"){
 c=`<rect width="720" height="1280" fill="url(#day)"/><circle cx="550" cy="216" r="65" fill="#ffe4a6"/><path d="M0 555Q160 500 330 554T720 554V875H0Z" fill="#83bac2"/>${[590,630,675,713].map(y=>`<path d="M0 ${y}Q180 ${y-25} 360 ${y}T720 ${y}" stroke="#c8e0da" stroke-width="4" fill="none"/>`).join("")}<path d="M0 750H720V866H0Z" fill="#f0dbb5"/><path d="M0 751H720M0 802H720" stroke="#a99e89" stroke-width="9"/>${floor("#d6ac83","#a5866e",866)}<path d="M61 780Q120 430 95 200" stroke="#8c7153" stroke-width="29" fill="none"/><path d="M95 210Q8 110 0 255Q54 222 95 210Q202 88 274 216Q174 170 95 210Q214 210 239 339Q150 249 95 210Q50 258 0 340Q0 235 95 210" fill="#719b75"/>${plant(646,826)}`;
 }else if(key==="amiga"){
 c=`<rect width="720" height="1280" fill="#e2c7aa"/><rect x="25" y="170" width="268" height="472" rx="25" fill="#9c735e" stroke="#644e49" stroke-width="7"/><rect x="42" y="188" width="235" height="437" rx="16" fill="url(#day)"/><path d="M159 191V625M42 410H277" stroke="#f4e4d2" stroke-width="11"/><rect x="357" y="205" width="315" height="272" rx="8" fill="#526d68"/><path d="M374 295H655M374 385H655" stroke="#c7a887" stroke-width="6"/>${Array.from({length:12},(_,i)=>`<rect x="${386+i%6*44}" y="${i<6?250:340}" width="28" height="37" rx="5" fill="${["#d9b47c","#c7847c","#b3c2ad"][i%3]}"/>`).join("")}<rect x="330" y="685" width="390" height="163" rx="8" fill="#9b7259" stroke="#715b4c" stroke-width="5"/><path d="M322 685H720V710H322Z" fill="#e5c6a3"/><path d="M398 722V838M532 722V838M656 722V838" stroke="#cba582" stroke-width="4"/><rect x="520" y="626" width="91" height="57" rx="9" fill="#697573"/><circle cx="569" cy="651" r="14" fill="#f7dfc2"/>${floor("#bc9a83","#927562",850)}${plant(67,822)}${lights("#fff0bc")}`;
 }else{
 c=`<rect width="720" height="1280" fill="#b5c9d0"/><path d="M0 110H720V535H0Z" fill="#dce4df"/><path d="M0 110H720M0 230H720M0 385H720M85 110V530M350 110V530M635 110V530" stroke="#889d9e" stroke-width="11"/><rect x="0" y="523" width="720" height="280" rx="28" fill="#c8b8ad" stroke="#647c81" stroke-width="7"/><rect x="0" y="689" width="720" height="35" fill="#5c828e"/>${Array.from({length:5},(_,i)=>`<rect x="${i*145+12}" y="551" width="115" height="104" rx="12" fill="#6a8998" stroke="#f2e7d5" stroke-width="7"/><path d="M${i*145+28} 636L${i*145+91} 570" stroke="#a7c1ca" stroke-width="9" opacity=".6"/>`).join("")}<rect x="326" y="135" width="132" height="54" rx="6" fill="#425968"/><circle cx="392" cy="270" r="45" fill="#f7ecda" stroke="#647b82" stroke-width="6"/><path d="M392 240V270L418 282" stroke="#647b82" stroke-width="5" stroke-linecap="round"/>${floor("#c1b6aa","#8e9595",833)}<path d="M0 856H720V875H0Z" fill="#e9cb70"/>`;
 }
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 720 1280"><defs><linearGradient id="night" x2="0" y2="1"><stop stop-color="#182c4b"/><stop offset="1" stop-color="#946f87"/></linearGradient><linearGradient id="day" x2="0" y2="1"><stop stop-color="#91c5da"/><stop offset="1" stop-color="#f5ddb2"/></linearGradient></defs>${c}</svg>`;
}
async function prepareBackground(refs){
 const bytes=await sharp(Buffer.from(backdrop(story.key))).jpeg({quality:92}).toBuffer();
 const m=await sharp(bytes).metadata();if(m.width!==1080||m.height!==1920)throw Error("Background is not 9:16");
 if(refs){const cached=await refs.download(backgroundKey);if(cached.error){const up=await refs.upload(backgroundKey,bytes,{contentType:"image/jpeg",upsert:false});if(up.error)throw Error("Cannot store background");}}
 backgroundData="data:image/jpeg;base64,"+(await sharp(bytes).resize(720,1280).jpeg({quality:90}).toBuffer()).toString("base64");
}
function sceneSvg(t,states,camera="wide",story="amiga"){
 const f=n=>Number(n.toFixed(2)), cl=x=>Math.max(0,Math.min(1,x)),ease=(a,b)=>{const x=cl((t-a)/(b-a));return x*x*(3-2*x)};
 const defs=`<defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#f6e9d7"/><stop offset="1" stop-color="#d9c8b3"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#c49c79"/><stop offset="1" stop-color="#9e775c"/></linearGradient><linearGradient id="cab" x2="0" y2="1"><stop stop-color="#a7b5a0"/><stop offset="1" stop-color="#788b78"/></linearGradient><linearGradient id="window" x2="0" y2="1"><stop stop-color="#b5d9db"/><stop offset="1" stop-color="#fce8bd"/></linearGradient></defs>`;
 const bg=`<g id="background"><image width="720" height="1280" preserveAspectRatio="xMidYMid slice" href="${backgroundData}"/></g>`;
 const outline="#27262a",skin="#fff0d4";const design=manifest.find(m=>m.key===story)||manifest[0];
 const mouthShapes={A:[15,1.5],B:[14,5],C:[17,9],D:[16,15],E:[10,10],F:[7,10],G:[13,6],H:[14,9],X:[12,1.5]};
 function actor(k,a){
  const woman=k===1,talk=cl(a.talking||0),accent=cl(a.accent||0),shock=k!==turns.at(-1).speaker?ease(turns.at(-1).start+.15,turns.at(-1).end):0,escape=0,exit=0,turn=0;
  const walking=false,walk={distance:0,bob:0};
  const x=woman?535:185, y=woman?592:592, stride=0;
  const suspicious=woman?ease(2.7,3.5):0,angry=woman&&story==="amiga"?ease(4.14,4.5):0,panic=0;
  const recoil=shock*(woman?11:-11);
  const tilt=f((woman?-1:1)*(talk*1.4+accent*2.1)+shock*12-escape*10-panic*7+recoil);
  const look=f((woman?-1:1)*(5+talk*2)-escape*12),eyeH=f(Math.max(1,(17+shock*8+panic*7-angry*5)*(1-cl(a.blink||0))));
  const m=mouthShapes[a.shape]||mouthShapes.X,n=mouthShapes[a.next]||m,q=cl(a.blend||0),rx=f(m[0]*(1-q)+n[0]*q),ry=f(m[1]*(1-q)+n[1]*q+shock*5*(1-talk));
  const mouth=ry<3?`<path d="M${-rx} 40Q0 ${44-shock*9} ${rx} 40" stroke="${outline}" fill="none" stroke-width="4" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#33272a"/><path d="M${-rx*.65} ${42-ry*.48}H${rx*.65}" stroke="#fff" stroke-width="${Math.max(2,ry*.28)}"/><ellipse cy="${42+ry*.6}" rx="${rx*.45}" ry="${Math.max(1,ry*.2)}" fill="#d67d77"/>`;
  const arm=(side)=>{
   const p=actingArm(t,k,side),{sx,sy,ex,ey,wx,wy,open,rotation}=p;
   const hand=open>.25?`<path d="M-6 0Q-10 4 -9 10L-6 16Q-3 20 1 18L7 15Q11 13 10 9L8 5L12 1Q13 -2 9 -3L4 2L2 5L1 0Z" fill="${skin}" stroke="${outline}" stroke-width="2.8" stroke-linejoin="round"/><path d="M-3 8L-2 14M2 8L3 14" stroke="#aa8b71" stroke-width="1.4" stroke-linecap="round"/>`:`<ellipse cy="8" rx="8" ry="10" fill="${skin}" stroke="${outline}" stroke-width="3"/><path d="M-4 6L4 6M-3 10L3 10" stroke="#aa8b71" stroke-width="1.3" stroke-linecap="round"/>`;
   return `<g><path d="M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}L${f(wx)} ${f(wy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><g transform="translate(${f(wx)} ${f(wy)}) rotate(${f(rotation)})">${hand}</g></g>`;
  };
  const legs=[-1,1].map((side,i)=>{const hip=side*20,fx=side*36,fy=445;const [kx,ky]=joint(hip,248,fx,fy,105,105,-side);return `<path d="M${hip} 248L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(fx-5)}" cy="${f(fy+4)}" rx="25" ry="12" fill="#fff0d4" stroke="${outline}" stroke-width="4"/>`;}).join("");
  const head=`<g id="head-${k}" transform="rotate(${tilt} 0 60)"><ellipse rx="65" ry="72" fill="${skin}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-62 0Q-81-55-43-80Q0-99 47-75Q79-55 64 5L45-21Q12-50-22-43Q-47-25-62 0Z" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/><path d="M52-48Q89-54 88-14Q86 18 65 30" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/><circle cx="56" cy="-38" r="7" fill="#dfad68"/>`:`<path d="M-60-22Q-61-70-28-72Q-14-92 9-77Q42-87 60-48L53-22Q28-46 4-43Q-22-32-50-36Z" fill="${design.hair[0]}" stroke="${outline}" stroke-width="4"/>`}${design.look===1&&!woman?`<path d="M-44-25H-4V13H-44ZM4-25H44V13H4ZM-4-9H4" stroke="${outline}" stroke-width="4" fill="none"/>`:design.look===2&&woman?`<circle cx="63" cy="-63" r="24" fill="${design.hair[1]}" stroke="${outline}" stroke-width="4"/>`:design.look===3&&!woman?`<path d="M-25 22Q0 13 25 22L20 29Q0 24-20 29Z" fill="${design.hair[0]}"/>`:""}${[-23,23].map((cx,i)=>`<ellipse cx="${cx}" cy="-8" rx="16" ry="${eyeH}" fill="#fffdf8" stroke="${outline}" stroke-width="3"/><ellipse cx="${cx+look}" cy="-5" rx="6" ry="${f(Math.max(1,eyeH*.64))}" fill="${outline}"/><path d="M${cx-15} ${-35-shock*8-panic*8+(i?1:-1)*angry*8}Q${cx} ${-45-shock*7-panic*9+angry*8} ${cx+15} ${-35+shock*(i?4:-3)-(i?1:-1)*angry*8}" stroke="${outline}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}<path d="M-2 4Q-10 18 2 19" stroke="${outline}" stroke-width="3" fill="none" stroke-linecap="round"/>${mouth}</g>`;
  return `<g id="actor-${k}" transform="translate(${f(x)} ${y})"><ellipse cx="0" cy="462" rx="63" ry="11" fill="#342c28" opacity=".28"/><g id="legs-${k}">${legs}</g><g transform="rotate(${f(tilt*.65-walk.distance*.025*(woman?0:1))} 0 245)"><ellipse cy="167" rx="51" ry="92" fill="${design.colors[k]}" stroke="${outline}" stroke-width="5"/><path d="M-27 95Q0 114 27 95" stroke="${outline}" stroke-width="3" fill="none"/>${arm(-1)}${arm(1)}${head}</g></g>`;
 }
 const view=camera==="right"?"365 438 355 631.1111":camera==="left"?"0 438 355 631.1111":camera==="reaction"?(turns.at(-1).speaker===0?"395 475 280 497.7778":"45 475 280 497.7778"):camera==="exit"?"0 0 720 1280":camera==="two"?"18 65 684 1216":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}</svg>`;
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const manifest=[{"source":"sinceridad","key":"sinceridad","title":"La sinceridad","scene":"Mirador nocturno","colors":["#3f658c","#ad5368"],"hair":["#302a29","#814e32"],"look":0,"lines":[[0,"Dime algo que nunca me hayas dicho."],[1,"Cuando te conocí pensé que eras el hombre de mis sueños."],[0,"¿Y ahora?"],[1,"Ahora sé que los sueños también pueden convertirse en pesadillas."]],"caption":"Una pregunta romántica, una respuesta inesperada… ¿Te atreverías a preguntarle esto a tu pareja? #HumorDePareja #Comedia #Reels"},{"source":"7f3bd6cf-0203-4737-9634-e2fd65de5f59","key":"vecino","title":"El vecino","scene":"Paseo costero","colors":["#cb9b59","#3c897c"],"hair":["#614837","#2f252d"],"look":1,"segments":[[0,4.48,1],[4.48,6.32,0]],"caption":"Cuando le pides a tu pareja que siga el ejemplo del vecino y la respuesta te deja sin palabras. #HumorDePareja #HumorCubano #Reels"},{"source":"e34cc7d9-26c3-4aa0-8566-82c564ec25c4","key":"amiga","title":"La mejor amiga","scene":"Cafetería","colors":["#718364","#b989ab"],"hair":["#292b2c","#63382d"],"look":2,"segments":[[0,2.88,1],[2.88,4.16,0],[4.16,5.04,1],[5.04,7.44,0]],"caption":"Hay preguntas que no conviene responder con demasiada sinceridad. ¿Cómo saldrías de esta? #HumorDePareja #Comedia #Reels"},{"source":"8f20b782-e90c-400e-abbf-9d195f03cdd7","key":"exnovio","title":"El exnovio","scene":"Estación de tren","colors":["#876e9c","#d5a552"],"hair":["#77543f","#3c3130"],"look":3,"segments":[[0,3.04,1],[3.04,4.56,0],[4.56,5.6,1],[5.6,7.52,0]],"caption":"Cuando tu ex vuelve a escribirte y tu pareja tiene una respuesta que nadie esperaba. #HumorDePareja #HumorCubano #Reels"}];
const source=String(args["--source"]||"");
const story=manifest.find(m=>m.source===source)||(args["--self-test"]?manifest[0]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const pilotKey="couple-hybrid-batch-v1-"+story.key+"-01";
let turns=(story.segments||[[0,2.4,0],[2.4,6.5,1],[6.5,7.3,0],[7.3,11.8,1]]).map(([start,end,speaker])=>({start,end,speaker}));
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){for(const item of manifest){turns=(item.segments||[[0,2.4,0],[2.4,6.5,1],[6.5,7.3,0],[7.3,11.8,1]]).map(([start,end,speaker])=>({start,end,speaker}));setTracks();const bytes=await sharp(Buffer.from(backdrop(item.key))).jpeg().toBuffer();const bm=await sharp(bytes).metadata();if(bm.width!==1080||bm.height!==1920)throw Error("Background dimensions");backgroundData="data:image/jpeg;base64,"+(await sharp(bytes).resize(720,1280).jpeg().toBuffer()).toString("base64");for(const c of ["two","left","right","reaction"]){const svg=sceneSvg(turns.at(-1).start,[{shape:"D",talking:1},{shape:"X"}],c,item.key);if(/NaN|Infinity|undefined/.test(svg))throw Error("Invalid motion");const r=await sharp(Buffer.from(svg)).metadata();if(r.width!==720||r.height!==1280)throw Error("Frame dimensions");await sharp(Buffer.from(svg)).png().toBuffer();}for(let t=0;t<turns.at(-1).end+.6;t+=.04){for(const k of [0,1])for(const side of [-1,1]){const p=actingArm(t,k,side);if(Math.abs(Math.hypot(p.ex-p.sx,p.ey-p.sy)-72)>.001||Math.abs(Math.hypot(p.wx-p.ex,p.wy-p.ey)-68)>.001||p.open>.65&&p.wy>=p.ey)throw Error("Arm geometry");}}}console.log("Cinema batch: four independent backgrounds and articulated actors validated");process.exit(0);}
if(source!=="sinceridad"&&!/^[0-9a-f-]{36}$/i.test(source))throw Error("Required: --source=existing-video-uuid");
const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
if(!pair)throw Error("Owner storage configuration unavailable");
const sb=createClient(...pair,{db:{schema:"vmv_viral"}});
const refs=sb.storage.from("vmv-cinema-refs"),media=sb.storage.from("vmv-viral-media");
const existing=await sb.from("videos").select("id").contains("metadata",{pilotKey}).limit(1);if(existing.error)throw existing.error;if(existing.data?.length){console.log("VIDEO EXISTENTE:",existing.data[0].id);process.exit(0);}
const dir=await mkdtemp(path.join(tmpdir(),"vmv-lipsync-"));
const file=n=>path.join(dir,n);
function run(cmd,a,timeout=120000){return execFileSync(cmd,a,{timeout,maxBuffer:4*1024*1024,stdio:["ignore","pipe","pipe"]})}
async function getRef(name,limit){const r=await refs.download(source+"/"+name);if(r.error)throw r.error;if(r.data.size>limit)throw Error("Reference too large");return Buffer.from(await r.data.arrayBuffer())}
async function installRhubarb(){
 if(process.env.RHUBARB_BIN)return process.env.RHUBARB_BIN;
 try{run("rhubarb",["--version"],5000);return "rhubarb"}catch{}
 if(process.platform!=="linux"||process.arch!=="x64")throw Error("Pilot installer requires Linux x64");
 const url="https://github.com/DanielSWolf/rhubarb-lip-sync/releases/download/v1.14.0/Rhubarb-Lip-Sync-1.14.0-Linux.zip";
 const zip=file("rhubarb.zip"),dst=file("rhubarb");await mkdir(dst);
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
 if(!binary)throw Error("Rhubarb executable missing");return binary;
}
try{
 console.log("Leyendo dialogo original; escena hibrida por capas...");
 await prepareBackground(refs);
 let voiceProvider="original-audio";
 if(story.lines){
  // Offline neural TTS. Never call billable synthesis APIs.
  const python="/opt/vmv-tts/bin/python",modelDir=file("piper-model");
  let neural=false;try{await mkdir(modelDir,{recursive:true});run(python,["-m","piper_tts.download_voices","--data-dir",modelDir,"es_ES-sharvard-medium"],150000);neural=true;}catch{console.log("Piper model unavailable; local speech fallback");}
  const createParts=async(usePiper)=>{const parts=[],segments=[];let clock=0;for(let i=0;i<story.lines.length;i++){const [speaker,line]=story.lines[i],wav=file("speech-"+i+".wav"),part=file("part-"+i+".wav");if(usePiper){run(python,["-m","piper_tts","-m",path.join(modelDir,"es_ES-sharvard-medium.onnx"),"-f",wav,"--speaker",String(speaker),"--",line],30000);}else{run("espeak-ng",["-v",speaker===1?"es-419+f3":"es-419+m3","-s","166","-w",wav,line],10000);}run("ffmpeg",["-y","-v","error","-i",wav,"-af","apad=pad_dur=0.13","-ar","24000","-ac","1","-c:a","pcm_s16le",part]);const d=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",part]).toString().trim());if(!Number.isFinite(d)||d<=0)throw Error("Invalid local voice");segments.push({start:clock,end:clock+d,speaker});clock+=d;parts.push(part);}
   await writeFile(file("concat.txt"),parts.map(p=>"file '"+p+"'").join("\n"));run("ffmpeg",["-y","-v","error","-f","concat","-safe","0","-i",file("concat.txt"),"-c:a","libmp3lame","-q:a","3",file("voice.mp3")]);turns=segments;};
  if(neural){try{await createParts(true);voiceProvider="piper-local";}catch{await createParts(false);voiceProvider="espeak-ng-local";}}else{await createParts(false);voiceProvider="espeak-ng-local";}
  const savedAudio=await refs.upload("audio-local/sinceridad-v1.mp3",await readFile(file("voice.mp3")),{contentType:"audio/mpeg",upsert:false});if(savedAudio.error)console.log("Original synthesized audio cache already exists or unavailable");
 }else{const audio=await getRef("dialogue.mp3",5_000_000);await writeFile(file("voice.mp3"),audio);}
 setTracks();
 const duration=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice.mp3")]).toString().trim());
 if(!Number.isFinite(duration)||duration<4||duration>25||Math.abs(duration-turns.at(-1).end)>.65)throw Error("Unsupported audio duration");
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 const totalDuration=duration+.68;
 const pcm=run("ffmpeg",["-v","error","-i",file("voice.mp3"),"-f","s16le","-ac","1","-ar","16000","pipe:1"]);
 const samples=new Int16Array(Math.floor(pcm.length/2));for(let i=0;i<samples.length;i++)samples[i]=pcm.readInt16LE(i*2);
 const states=[{energy:0,accent:0,talking:0},{energy:0,accent:0,talking:0}];
 async function renderFrame(t){
  const current=speakerAt(t),e=energyAt(samples,t),cue=cues.find(c=>t>=c.start&&t<c.end);
  for(let k=0;k<2;k++){const a=states[k],active=k===current,target=active?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);a.active=active;a.talking=a.talking*.73+(active?1:0)*.27;a.reaction=k===1?smooth(story.reaction,story.reaction+.3,t):story.key==="infidelidad"?smooth(4.15,4.5,t)*.6:0;a.anger=k===1&&story.key==="amiga"?smooth(4.16,4.42,t):0;a.shape=active?cue?.value||"X":"X";a.next=active&&cue&&speakerAt(cue.end+.001)===k?shapeAt(cues,cue.end+.001):"X";a.blend=active&&cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;a.blink=blinkAt(t+k*.74,duration);}
  const camera=t>=duration+.04?"reaction":current===0?"left":current===1?"right":"two";
  return sharp(Buffer.from(sceneSvg(t,states,camera,story.key))).removeAlpha().raw().toBuffer();
 }
 console.log("Renderizando personajes articulados y planos...");
 const output=file("pilot.mp4");
 const encoder=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",W+"x"+H,"-r",String(FPS),"-i","pipe:0","-i",file("voice.mp3"),"-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","veryfast","-crf","18","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-af","apad","-t",String(totalDuration),"-movflags","+faststart",output],{stdio:["pipe","ignore","pipe"]});
 let stderr="";encoder.stderr.on("data",b=>{stderr=(stderr+b).slice(-4000)});const finished=once(encoder,"close");encoder.stdin.on("error",()=>{});
 try{for(let i=0;i<Math.ceil(totalDuration*FPS);i++){if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error("Encoder exited");if(!encoder.stdin.write(await renderFrame(i/FPS)))await Promise.race([once(encoder.stdin,"drain"),finished.then(()=>{throw Error("Encoder stopped")})])}encoder.stdin.end();const [exit]=await finished;if(exit!==0)throw Error(stderr)}catch(e){encoder.kill();throw e}
 const probe=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",output]).toString());const v=probe.streams.find(s=>s.codec_type==="video"),d=Number(probe.format.duration);
 if(!v||v.width!==W||v.height!==H||!probe.streams.some(s=>s.codec_type==="audio")||Math.abs(d-totalDuration)>.2)throw Error("Invalid rendered video");
 run("ffmpeg",["-v","error","-xerror","-threads","1","-i",output,"-f","null","-"]);
 if((await stat(output)).size>MAX)throw Error("Output too large");
 const buffer=await readFile(output),id=randomUUID(),sha=createHash("sha256").update(buffer).digest("hex");
 const up=await media.upload(id+".mp4",buffer,{contentType:"video/mp4"});if(up.error)throw up.error;
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:story.title+" - VMV Cinema 3.1 ("+story.scene+")",p_caption:story.caption+(voiceProvider==="piper-local"?" | Voces: Spanish Harvard corpus (University of Edinburgh), CC BY 3.0.":""),p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-hybrid-v1",scene:story.scene,voiceProvider,background:{source:"chatgpt-procedural-illustration",asset:backgroundKey,width:1080,height:1920,fit:"cover",independent:true},motionFeatures:["dialogue-keyed-arm-poses","coordinated-elbow-wrist","open-palm-gestures","uncrossed-standing-legs","raster-background-layer","ground-contact-shadows","comic-reaction"],pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["two","right","left","reaction","two"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:story.lines?null:source,dialogue:story.lines||undefined,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
