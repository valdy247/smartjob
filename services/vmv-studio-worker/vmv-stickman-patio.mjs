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

function sceneSvg(t,states,camera="wide",story="amiga"){
 const f=n=>Number(n.toFixed(2)), cl=x=>Math.max(0,Math.min(1,x)),ease=(a,b)=>{const x=cl((t-a)/(b-a));return x*x*(3-2*x)};
 const defs=`<defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#f6e9d7"/><stop offset="1" stop-color="#d9c8b3"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#c49c79"/><stop offset="1" stop-color="#9e775c"/></linearGradient><linearGradient id="cab" x2="0" y2="1"><stop stop-color="#a7b5a0"/><stop offset="1" stop-color="#788b78"/></linearGradient><linearGradient id="window" x2="0" y2="1"><stop stop-color="#b5d9db"/><stop offset="1" stop-color="#fce8bd"/></linearGradient></defs>`;
 const bg=`<g id="background">
 <defs><linearGradient id="patioSky" x2="0" y2="1"><stop stop-color="#91c3d0"/><stop offset="1" stop-color="#ffe9bb"/></linearGradient><linearGradient id="patioWall" x2="0" y2="1"><stop stop-color="#f1d9b8"/><stop offset="1" stop-color="#d0a988"/></linearGradient></defs>
 <rect width="720" height="1280" fill="url(#patioSky)"/><circle cx="554" cy="201" r="70" fill="#fff1c7"/>
 <path d="M0 434Q120 305 241 407Q359 251 497 407Q611 309 720 415V808H0Z" fill="#87a797"/><path d="M0 507Q130 392 251 503Q377 412 508 501Q612 419 720 503V835H0Z" fill="#698e77"/>
 <path d="M0 0H720V104L0 171Z" fill="#9d7459"/><path d="M0 103L720 41M0 148L720 86" stroke="#775743" stroke-width="9"/><rect x="16" y="131" width="33" height="842" rx="4" fill="#b78a65"/><rect x="669" y="77" width="35" height="900" rx="4" fill="#b78a65"/>
 <path d="M0 735H720V974H0Z" fill="url(#patioWall)"/><path d="M0 735H720" stroke="#ac8766" stroke-width="18"/>${[100,245,390,535,680].map(x=>`<path d="M${x} 749V970" stroke="#bea083" stroke-width="4"/>`).join("")}
 <path d="M0 970H720V1280H0Z" fill="#c89e7d"/><path d="M0 970H720M0 1062H720M0 1180H720M0 1280L180 970M350 1280L350 970M720 1280L540 970" stroke="#a67d65" stroke-width="4"/>
 <path d="M50 905h80l-12 80H62Z" fill="#ad644a" stroke="#754e43" stroke-width="4"/><path d="M90 905Q36 815 45 781Q94 790 98 858M90 905Q141 808 164 818Q161 872 99 895M92 887Q72 792 106 766Q133 796 92 887" fill="#668e6c" stroke="#4f7459" stroke-width="4"/>
 <path d="M609 936h71l-11 72h-49Z" fill="#c58261" stroke="#96634e" stroke-width="4"/><path d="M642 940Q588 862 602 838Q648 853 648 916M646 939Q686 847 707 867Q710 918 650 939" fill="#6c936f" stroke="#50775a" stroke-width="4"/>
 <ellipse cx="340" cy="1064" rx="270" ry="46" fill="#785b49" opacity=".20"/>
 <path d="M80 851V1013M332 851V1013" stroke="#725947" stroke-width="15" stroke-linecap="round"/>
 <path d="M54 810H356L341 839H69Z" fill="#d7ae83" stroke="#8e6a50" stroke-width="5"/><path d="M83 824H329" stroke="#f1cf9f" stroke-width="3"/>
 <g transform="translate(119 786)"><ellipse cy="19" rx="32" ry="8" fill="#f0e4cf" stroke="#9d8a74" stroke-width="3"/><path d="M-20-23H20L15 14Q0 23-15 14Z" fill="#f6ead5" stroke="#78685c" stroke-width="3"/><path d="M20-17Q42-20 34 0L17 5" fill="none" stroke="#78685c" stroke-width="3"/><ellipse cy="-23" rx="20" ry="5" fill="#866048"/><path d="M-5-34Q-15-47-3-59M7-36Q15-48 7-61" stroke="#fff8e6" stroke-width="3" fill="none" opacity=".75"/></g>
 </g>`;
 const outline="#27262a",skin="#fff0d4";
 const mouthShapes={A:[15,1.5],B:[14,5],C:[17,9],D:[16,15],E:[10,10],F:[7,10],G:[13,6],H:[14,9],X:[12,1.5]};
 function actor(k,a){
  const woman=k===1,talk=cl(a.talking||0),accent=cl(a.accent||0),shock=woman?ease(5.1,5.8):0,escape=0,exit=0,turn=0;
  const walking=false,walk={distance:0,bob:0};
  const x=woman?535:220, y=woman?565:548, stride=0;
  const suspicious=woman?ease(0,.45):0,angry=woman?ease(.1,.65)*(1-.45*ease(5,5.6)):0,panic=0;
  const recoil=woman?-5*ease(.4,1.1)+13*ease(5.1,5.7):3*ease(3.84,4.2);
  const tilt=f((woman?-1:1)*(talk*1.4+accent*2.1)+shock*12-escape*10-panic*7+recoil);
  const look=f(woman?-7: -4+5*ease(3.84,4.3)),eyeH=f(Math.max(1,(17+shock*8+panic*7-angry*5)*(1-cl(a.blink||0))));
  const m=mouthShapes[a.shape]||mouthShapes.X,n=mouthShapes[a.next]||m,q=cl(a.blend||0),rx=f(m[0]*(1-q)+n[0]*q),ry=f(m[1]*(1-q)+n[1]*q+shock*5*(1-talk));
  const mouth=ry<3?`<path d="M${-rx} 40Q0 ${44-shock*9} ${rx} 40" stroke="${outline}" fill="none" stroke-width="4" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#33272a"/><path d="M${-rx*.65} ${42-ry*.48}H${rx*.65}" stroke="#fff" stroke-width="${Math.max(2,ry*.28)}"/><ellipse cy="${42+ry*.6}" rx="${rx*.45}" ry="${Math.max(1,ry*.2)}" fill="#d67d77"/>`;
  const arm=(side,raise,prop=false)=>{
   const sx=side*41,sy=110;
   // Hands are directed to targets on their own side of the body, with outward elbows.
   let hx=side*(55+raise*48),hy=236-raise*105;
   if(woman&&side===-1){hx=-65-35*talk;hy=218-72*talk-20*shock;}if(woman&&side===1){hx=64+32*shock;hy=211-50*shock;}if(!woman&&side===-1){hx=-65;hy=183-18*talk;}if(!woman&&side===1){hx=60+23*talk;hy=230-80*talk;}
   if(!woman&&walking){hx=side*(59+stride*side*13);hy=226+stride*side*16;}
   const [ex,ey]=joint(sx,sy,hx,hy,72,68,-side);
   const fingers=prop?"":`<path d="M${f(hx-6)} ${f(hy-3)}L${f(hx+8)} ${f(hy+2)}M${f(hx-5)} ${f(hy+3)}L${f(hx+6)} ${f(hy+7)}" stroke="#aa8b71" stroke-width="1.5" fill="none"/>`;
   return `<g><path d="M${sx} ${sy}L${f(ex)} ${f(ey)}L${f(hx)} ${f(hy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(hx)}" cy="${f(hy)}" rx="10" ry="12" fill="${skin}" stroke="${outline}" stroke-width="3"/>${fingers}${prop?`<g transform="translate(${f(hx-16)} ${f(hy-5)})"><path d="M-18-24H18V4Q18 20 0 20Q-18 20-18 4Z" fill="#fff5df" stroke="${outline}" stroke-width="3"/><path d="M18-14Q39-14 28 5L18 8" stroke="${outline}" stroke-width="3" fill="none"/><path d="M-12-21H12" stroke="#875c41" stroke-width="4"/><path d="M-6-35Q-14-47-5-57M7-35Q0-47 9-59" stroke="#f5f0e4" stroke-width="3" fill="none" opacity=".75"/></g>`:""}</g>`;
  };
  const legs=[-1,1].map((side,i)=>{const hip=side*20,fx=side*39,fy=445;const [kx,ky]=joint(hip,248,fx,fy,101,101,-side);return `<path d="M${hip} 248L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(fx-5)}" cy="${f(fy+4)}" rx="25" ry="12" fill="#fff0d4" stroke="${outline}" stroke-width="4"/>`;}).join("");
  const head=`<g id="head-${k}" transform="rotate(${tilt} 0 60)"><ellipse rx="65" ry="72" fill="${skin}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-62 0Q-81-55-43-80Q0-99 47-75Q79-55 64 5L45-21Q12-50-22-43Q-47-25-62 0Z" fill="#6c4235" stroke="${outline}" stroke-width="4"/><path d="M52-48Q95-27 84 26Q80 60 61 73L53 47Q69 16 54-5Z" fill="#6c4235" stroke="${outline}" stroke-width="4"/><path d="M62-24Q78 0 67 39M-42-62Q-12-81 26-64" stroke="#a4785b" stroke-width="4" fill="none"/><circle cx="-60" cy="33" r="7" fill="#efc66d" stroke="#8d6d36" stroke-width="2"/><circle cx="60" cy="33" r="7" fill="#efc66d" stroke="#8d6d36" stroke-width="2"/>`:`<path d="M-61-24Q-71-55-48-72Q-4-91 49-69Q75-55 61-24L36-45Q-8-33-39-50Z" fill="#453e3a" stroke="${outline}" stroke-width="4"/><path d="M-45-62Q-6-75 38-58M-27-50Q4-59 40-49" stroke="#817267" stroke-width="4" fill="none"/>`}${[-23,23].map((cx,i)=>`<ellipse cx="${cx}" cy="-8" rx="16" ry="${eyeH}" fill="#fffdf8" stroke="${outline}" stroke-width="3"/><ellipse cx="${cx+look}" cy="-5" rx="6" ry="${f(Math.max(1,eyeH*.64))}" fill="${outline}"/><path d="M${cx-15} ${-35-shock*8-panic*8+(i?1:-1)*angry*8}Q${cx} ${-45-shock*7-panic*9+angry*8} ${cx+15} ${-35+shock*(i?4:-3)-(i?1:-1)*angry*8}" stroke="${outline}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}<path d="M-2 4Q-10 18 2 19" stroke="${outline}" stroke-width="3" fill="none" stroke-linecap="round"/>${mouth}</g>`;
  return `<g id="actor-${k}" transform="translate(${f(x)} ${y})"><ellipse cx="0" cy="462" rx="62" ry="10" fill="#5e4b41" opacity=".24"/><g id="legs-${k}">${legs}</g><g transform="rotate(${f(tilt*.65-walk.distance*.025*(woman?0:1))} 0 245)"><ellipse cy="167" rx="51" ry="92" fill="${woman?"#d7ab64":"#577d70"}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-26 96Q0 122 26 96" stroke="#f3d5b9" stroke-width="5" fill="none"/><path d="M-47 201Q0 215 47 201" fill="none" stroke="#b08042" stroke-width="5"/><circle cy="119" r="5" fill="#edc178"/>`:`<path d="M-30 96L0 119L30 96" stroke="#e3d6c1" stroke-width="5" fill="none"/><path d="M-47 175Q0 185 47 175M-42 198Q0 208 42 198" stroke="#8eae94" stroke-width="5" fill="none"/>`}${arm(-1,woman?cl(talk*.6):.6,!woman)}${arm(1,woman?cl(talk*.45+shock*.4):cl(talk*.7+accent*.2))}${head}</g></g>`;
 }
 const view=camera==="right"?"368 394 330 586.6667":camera==="left"?"52 380 336 597.3333":camera==="reaction"?"418 435 240 426.6667":camera==="two"?"18 200 684 1216":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}<g id="foreground"><path d="M0 0H17V1280H0Z" fill="#705e51" opacity=".6"/><path d="M703 0H720V1280H703Z" fill="#705e51" opacity=".6"/></g></svg>`;
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const manifest=[{"source":"693e4c4b-ee18-4ace-8606-1d6b13eee313","key":"divorcio","title":"El divorcio","segments":[[0,3.84,1],[3.84,6.24,0]],"reaction":5.1,"caption":"Cuando tu pareja habla en serio y tú estás en otra frecuencia… 😂 ¿A quién le ha pasado? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"}];
const source=String(args["--source"]||"");
const story=manifest.find(m=>m.source===source&&m.key==="divorcio")||(args["--self-test"]?manifest[0]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const pilotKey="couple-stickman-patio-v1-"+story.key+"-01";
const turns=story.segments.map(([start,end,speaker])=>({start,end,speaker}));
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){const a=sceneSvg(0,[{shape:"D",active:true},{shape:"X"}]),b=sceneSvg(3,[{shape:"X"},{shape:"E",active:true}]);const bg=x=>x.slice(x.indexOf('<g id="background">'),x.indexOf('<g id="actor-0"'));if(bg(a)!==bg(b)||a===b||speakerAt(1)!==1||speakerAt(3)!==1||speakerAt(5)!==0||speakerAt(6.25)!==-1)throw Error("Layer self-test failed");for(const c of ["wide","left","right","exit","two","reaction"]){const r=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).metadata();if(r.width!==720||r.height!==1280)throw Error("Bad dimensions");const pixels=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).removeAlpha().raw().toBuffer();if(pixels.length!==720*1280*3)throw Error("Bad pixels");}if(manifest.length!==1||manifest.some(m=>m.segments.some((q,i)=>q[1]<=q[0]||q[2]<0||q[2]>1||(i&&Math.abs(q[0]-m.segments[i-1][1])>.01))))throw Error("Story segment validation failed");const k=joint(0,0,80,0,50,50);if(Math.abs(Math.hypot(...k)-50)>.001)throw Error("IK segment length");const p1=walkPose(6.10),p2=walkPose(6.20);if(Math.abs((p1.feet[0].x-p1.distance)-(p2.feet[0].x-p2.distance))>.001)throw Error("Planted foot drift");for(const t of [4.2,5.1,6.2,6.4,6.8,7.3,8.1]){const svg=sceneSvg(t,[{shape:"D",talking:.8},{shape:"X",reaction:1}],"wide");if(/NaN|Infinity|undefined/.test(svg))throw Error("Invalid motion geometry");await sharp(Buffer.from(svg)).png().toBuffer();}console.log("Stickman v2 IK, planted feet and cinematic staging tests passed");process.exit(0);}
if(!/^[0-9a-f-]{36}$/i.test(source))throw Error("Required: --source=existing-video-uuid");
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
 console.log("Leyendo dialogo original; escena vectorial por capas...");
 const audio=await getRef("dialogue.mp3",5_000_000);
 await writeFile(file("voice.mp3"),audio);
 const duration=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice.mp3")]).toString().trim());
 if(!Number.isFinite(duration)||duration<4||duration>15||Math.abs(duration-turns.at(-1).end)>.65)throw Error("Unsupported audio duration");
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
  const camera=t<.58?"two":t<3.84?"right":t<duration+.02?"left":"reaction";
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
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:story.title+" - VMV Stickman Cinema 2.2 (terraza)",p_caption:story.caption,p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-stickman-patio-v1",scene:"garden-patio-coffee",motionFeatures:["two-bone-ik","uncrossed-standing-legs","wardrobe-and-hair-variants","directed-hand-targets","comic-reaction"],pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["two","right","left","reaction"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
