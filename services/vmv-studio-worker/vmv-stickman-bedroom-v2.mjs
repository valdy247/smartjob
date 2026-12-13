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
const tracks={
 "1:-1":[[0,rest],[.24,question],[.66,question],[1.15,soft],[1.68,emphasis],[2.14,question],[2.70,rest],[3.62,rest],[3.89,emphasis],[4.42,emphasis],[4.78,question],[5.25,soft],[5.62,rest],[6.17,surprise],[7.04,surprise],[7.76,soft]],
 "1:1":[[0,rest],[1.05,rest],[1.58,soft],[2.08,rest],[3.70,rest],[4.12,question],[4.62,soft],[5.30,rest],[6.02,rest],[6.48,question],[7.76,soft]],
 "0:-1":[[0,rest],[7.76,rest]],
 "0:1":[[0,rest],[2.70,rest],[2.94,question],[3.38,question],[3.72,rest],[5.35,rest],[5.65,soft],[6.16,question],[6.60,emphasis],[7.08,question],[7.76,rest]]
};
function actingArm(t,k,side){
 const track=tracks[k+":"+side];let p=track[0][1];
 for(let i=1;i<track.length;i++){const [end,next]=track[i], [start,prev]=track[i-1];if(t>=end){p=next;continue}const q=Math.max(0,Math.min(1,(t-start)/(end-start))),e=q*q*(3-2*q);p=prev.map((x,j)=>x+(next[j]-x)*e);break;}
 const [a,b,amount]=p,open=Math.min(amount,Math.max(0,Math.min(1,(b-75)/25))),rad=Math.PI/180,sx=side*41,sy=110;
 const ex=sx+side*72*Math.sin(a*rad),ey=sy+72*Math.cos(a*rad),wx=ex+side*68*Math.sin(b*rad),wy=ey+68*Math.cos(b*rad);
 return {sx,sy,ex,ey,wx,wy,open,rotation:-side*b};
}

function sceneSvg(t,states,camera="wide",story="amiga"){
 const f=n=>Number(n.toFixed(2)), cl=x=>Math.max(0,Math.min(1,x)),ease=(a,b)=>{const x=cl((t-a)/(b-a));return x*x*(3-2*x)};
 const defs=`<defs><linearGradient id="wall" x2="0" y2="1"><stop stop-color="#f6e9d7"/><stop offset="1" stop-color="#d9c8b3"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#c49c79"/><stop offset="1" stop-color="#9e775c"/></linearGradient><linearGradient id="cab" x2="0" y2="1"><stop stop-color="#a7b5a0"/><stop offset="1" stop-color="#788b78"/></linearGradient><linearGradient id="window" x2="0" y2="1"><stop stop-color="#b5d9db"/><stop offset="1" stop-color="#fce8bd"/></linearGradient></defs>`;
 const bg=`<g id="background">
 <rect width="720" height="1280" fill="#d8dce0"/><path d="M0 0H720V940H0Z" fill="#c5cbd7"/>
 <path d="M0 0H100V940H0Z" fill="#b0b7c7"/><path d="M650 0H720V940H650Z" fill="#aeb5c6"/>
 <path d="M0 940H720V1280H0Z" fill="#ad8a73"/><path d="M0 940H720" stroke="#826c63" stroke-width="12"/><path d="M40 1280L235 940M340 1280L365 940M680 1280L510 940M0 1090H720" stroke="#8f7564" stroke-width="3"/>
 <rect x="365" y="185" width="255" height="315" rx="9" fill="#8b8998" stroke="#53566a" stroke-width="4"/>
 <rect x="377" y="197" width="231" height="291" fill="#91acc4"/><circle cx="561" cy="251" r="34" fill="#f7e3b5"/><path d="M377 436L439 356L488 410L539 347L608 417V488H377Z" fill="#71899e"/><path d="M491 197V488M377 342H608" stroke="#e5e4de" stroke-width="10"/>
 <path d="M355 178Q375 343 338 509M630 178Q612 343 645 509" stroke="#eee4d6" stroke-width="34" fill="none"/>
 <rect x="93" y="244" width="170" height="171" rx="4" fill="#a18c77"/><rect x="104" y="255" width="148" height="149" fill="#f0e2ca"/><circle cx="177" cy="308" r="25" fill="#dba979"/><path d="M104 380L156 331L191 366L225 340L252 383V404H104Z" fill="#779c9a"/>
 <ellipse cx="288" cy="1090" rx="268" ry="72" fill="#705c56" opacity=".25"/>
 <rect x="37" y="690" width="311" height="234" rx="23" fill="#80758b" stroke="#504b60" stroke-width="5"/>
 <rect x="49" y="748" width="288" height="144" rx="14" fill="#a9a1b1"/><path d="M80 770V878M170 770V878M260 770V878" stroke="#938a9e" stroke-width="4"/>
 <rect x="34" y="869" width="344" height="138" rx="16" fill="#817489" stroke="#51495e" stroke-width="5"/>
 <rect x="31" y="853" width="352" height="89" rx="18" fill="#f0e7db" stroke="#938b8a" stroke-width="4"/>
 <rect x="48" y="817" width="135" height="57" rx="20" fill="#f8efde" stroke="#b1a69d" stroke-width="3"/>
 <path d="M32 923H381V1000Q270 1017 32 1001Z" fill="#7b97a9" stroke="#5e778a" stroke-width="4"/><path d="M44 962H369" stroke="#a8bfc9" stroke-width="5"/>
 <path d="M58 1004V1042M350 1004V1042" stroke="#574d53" stroke-width="12"/>
 <rect x="403" y="805" width="113" height="160" rx="4" fill="#ad8c76" stroke="#6b5d58" stroke-width="4"/><path d="M401 804H520V827H401Z" fill="#e0c6a9"/><path d="M414 871H505M414 924H505" stroke="#6b5d58" stroke-width="3"/><circle cx="460" cy="851" r="5" fill="#e1c6a2"/>
 <path d="M462 800V711" stroke="#7f6c61" stroke-width="6"/><ellipse cx="462" cy="799" rx="34" ry="7" fill="#8d796a"/><path d="M436 679H488L508 728H416Z" fill="#f1d2a1" stroke="#a98d70" stroke-width="3"/>
 <path d="M102 1093L625 1093L677 1207H54Z" fill="#b8a5b7" stroke="#88768b" stroke-width="4"/><path d="M83 1189H649" stroke="#d7cad4" stroke-width="4"/>
 </g>`;
 const outline="#27262a",skin="#fff0d4";
 const mouthShapes={A:[15,1.5],B:[14,5],C:[17,9],D:[16,15],E:[10,10],F:[7,10],G:[13,6],H:[14,9],X:[12,1.5]};
 function actor(k,a){
  const woman=k===1,talk=cl(a.talking||0),accent=cl(a.accent||0),shock=woman?ease(5.65,6.7):0,escape=0,exit=0,turn=0;
  const walking=false,walk={distance:0,bob:0};
  const x=woman?544:205, y=woman?592:660, stride=0;
  const suspicious=woman?ease(2.7,3.5):0,angry=woman?ease(3.68,4.15):0,panic=0;
  const recoil=woman?0:-6*ease(2.72,2.95)+11*ease(5.36,5.75);
  const tilt=f((woman?-1:1)*(talk*1.4+accent*2.1)+shock*12-escape*10-panic*7+recoil);
  const look=f((woman?-1:1)*(5+talk*2)-escape*12),eyeH=f(Math.max(1,(17+shock*8+panic*7-angry*5)*(1-cl(a.blink||0))));
  const m=mouthShapes[a.shape]||mouthShapes.X,n=mouthShapes[a.next]||m,q=cl(a.blend||0),rx=f(m[0]*(1-q)+n[0]*q),ry=f(m[1]*(1-q)+n[1]*q+shock*5*(1-talk));
  const mouth=ry<3?`<path d="M${-rx} 40Q0 ${44-shock*9} ${rx} 40" stroke="${outline}" fill="none" stroke-width="4" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#33272a"/><path d="M${-rx*.65} ${42-ry*.48}H${rx*.65}" stroke="#fff" stroke-width="${Math.max(2,ry*.28)}"/><ellipse cy="${42+ry*.6}" rx="${rx*.45}" ry="${Math.max(1,ry*.2)}" fill="#d67d77"/>`;
  const arm=(side)=>{
   const p=actingArm(t,k,side),{sx,sy,ex,ey,wx,wy,open,rotation}=p;
   const hand=open>.25?`<path d="M-6 0Q-10 4 -9 10L-6 16Q-3 20 1 18L7 15Q11 13 10 9L8 5L12 1Q13 -2 9 -3L4 2L2 5L1 0Z" fill="${skin}" stroke="${outline}" stroke-width="2.8" stroke-linejoin="round"/><path d="M-3 8L-2 14M2 8L3 14" stroke="#aa8b71" stroke-width="1.4" stroke-linecap="round"/>`:`<ellipse cy="8" rx="8" ry="10" fill="${skin}" stroke="${outline}" stroke-width="3"/><path d="M-4 6L4 6M-3 10L3 10" stroke="#aa8b71" stroke-width="1.3" stroke-linecap="round"/>`;
   return `<g><path d="M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}L${f(wx)} ${f(wy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><g transform="translate(${f(wx)} ${f(wy)}) rotate(${f(rotation)})">${hand}</g></g>`;
  };
  const legs=[-1,1].map((side,i)=>{const hip=side*20,fx=side*(woman?31:52),fy=woman?445:386;const [kx,ky]=woman?joint(hip,248,fx,fy,105,105,-side):[side*66,293];return `<path d="M${hip} 248L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(fx-5)}" cy="${f(fy+4)}" rx="25" ry="12" fill="#fff0d4" stroke="${outline}" stroke-width="4"/>`;}).join("");
  const head=`<g id="head-${k}" transform="rotate(${tilt} 0 60)"><ellipse rx="65" ry="72" fill="${skin}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-62 0Q-81-55-43-80Q0-99 47-75Q79-55 64 5L45-21Q12-50-22-43Q-47-25-62 0Z" fill="#513d3c" stroke="${outline}" stroke-width="4"/><path d="M52-48Q89-54 88-14Q86 18 65 30" fill="#513d3c" stroke="${outline}" stroke-width="4"/><circle cx="56" cy="-38" r="7" fill="#dfad68"/>`:`<path d="M-60-22Q-61-70-28-72Q-14-92 9-77Q42-87 60-48L53-22Q28-46 4-43Q-22-32-50-36Z" fill="#4d3d37" stroke="${outline}" stroke-width="4"/>`}${[-23,23].map((cx,i)=>`<ellipse cx="${cx}" cy="-8" rx="16" ry="${eyeH}" fill="#fffdf8" stroke="${outline}" stroke-width="3"/><ellipse cx="${cx+look}" cy="-5" rx="6" ry="${f(Math.max(1,eyeH*.64))}" fill="${outline}"/><path d="M${cx-15} ${-35-shock*8-panic*8+(i?1:-1)*angry*8}Q${cx} ${-45-shock*7-panic*9+angry*8} ${cx+15} ${-35+shock*(i?4:-3)-(i?1:-1)*angry*8}" stroke="${outline}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}<path d="M-2 4Q-10 18 2 19" stroke="${outline}" stroke-width="3" fill="none" stroke-linecap="round"/>${mouth}</g>`;
  return `<g id="actor-${k}" transform="translate(${f(x)} ${y})"><ellipse cx="0" cy="${woman?462:403}" rx="62" ry="10" fill="#5e4b41" opacity=".24"/><g id="legs-${k}">${legs}</g><g transform="rotate(${f(tilt*.65-walk.distance*.025*(woman?0:1))} 0 245)"><ellipse cy="167" rx="51" ry="92" fill="${woman?"#f5d4bd":"#e4e9d6"}" stroke="${outline}" stroke-width="5"/><path d="M-27 95Q0 114 27 95" stroke="${outline}" stroke-width="3" fill="none"/>${arm(-1)}${arm(1)}${head}</g></g>`;
 }
 const view=camera==="right"?"382 416 320 568.8889":camera==="left"?"45 501 320 568.8889":camera==="reaction"?"432 478 224 398.2222":camera==="exit"?"0 0 720 1280":camera==="two"?"30 270 660 1173.3333":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}<g id="foreground"><path d="M0 0H17V1280H0Z" fill="#705e51" opacity=".6"/><path d="M703 0H720V1280H703Z" fill="#705e51" opacity=".6"/></g></svg>`;
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const manifest=[{"source":"35d5c828-0927-4ea6-96f5-53a3f2852f6b","key":"infidelidad","title":"La infidelidad","segments":[[0,2.72,1],[2.72,3.68,0],[3.68,5.36,1],[5.36,7.04,0]],"reaction":5.9,"caption":"Cuando tu pareja te cuenta lo que soñó anoche y tú haces la pregunta equivocada… 😂 ¿Qué hubieras respondido tú? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"}];
const source=String(args["--source"]||"");
const story=manifest.find(m=>m.source===source&&m.key==="infidelidad")||(args["--self-test"]?manifest[0]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const pilotKey="couple-stickman-bedroom-v2-"+story.key+"-01";
const turns=story.segments.map(([start,end,speaker])=>({start,end,speaker}));
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){const a=sceneSvg(0,[{shape:"D",active:true},{shape:"X"}]),b=sceneSvg(3,[{shape:"X"},{shape:"E",active:true}]);const bg=x=>x.slice(x.indexOf('<g id="background">'),x.indexOf('<g id="actor-0"'));if(bg(a)!==bg(b)||a===b||speakerAt(3)!==0||speakerAt(5)!==1||speakerAt(6)!==0)throw Error("Layer self-test failed");for(const c of ["wide","left","right","exit","two","reaction"]){const r=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).metadata();if(r.width!==720||r.height!==1280)throw Error("Bad dimensions");const pixels=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).removeAlpha().raw().toBuffer();if(pixels.length!==720*1280*3)throw Error("Bad pixels");}if(manifest.length!==1||manifest.some(m=>m.segments.some((q,i)=>q[1]<=q[0]||q[2]<0||q[2]>1||(i&&Math.abs(q[0]-m.segments[i-1][1])>.01))))throw Error("Story segment validation failed");const k=joint(0,0,80,0,50,50);if(Math.abs(Math.hypot(...k)-50)>.001)throw Error("IK segment length");const p1=walkPose(6.10),p2=walkPose(6.20);if(Math.abs((p1.feet[0].x-p1.distance)-(p2.feet[0].x-p2.distance))>.001)throw Error("Planted foot drift");for(const t of [4.2,5.1,6.2,6.4,6.8,7.3,8.1]){const svg=sceneSvg(t,[{shape:"D",talking:.8},{shape:"X",reaction:1}],"wide");if(/NaN|Infinity|undefined/.test(svg))throw Error("Invalid motion geometry");await sharp(Buffer.from(svg)).png().toBuffer();}for(let t=0;t<=7.76;t+=.025){for(const k of [0,1])for(const side of [-1,1]){const p=actingArm(t,k,side);if(Math.abs(Math.hypot(p.ex-p.sx,p.ey-p.sy)-72)>.00001||Math.abs(Math.hypot(p.wx-p.ex,p.wy-p.ey)-68)>.00001)throw Error("arm segment length changed");if(p.open>.65&&p.wy>=p.ey)throw Error("expressive hand below elbow");if(side*p.wx<0)throw Error("arm crosses body");}}console.log("Stickman bedroom v2 gesture geometry and staging tests passed");process.exit(0);}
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
  const camera=t<.55?"wide":t<2.72?"right":t<3.68?"left":t<5.36?"right":t<duration+.04?"left":"reaction";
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
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:story.title+" - VMV Stickman Cinema 2.3 (gestos naturales)",p_caption:story.caption,p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-stickman-bedroom-v2",scene:"bedroom-seated-standing",motionFeatures:["dialogue-keyed-arm-poses","coordinated-elbow-wrist","open-palm-gestures","uncrossed-standing-legs","seated-pose","comic-reaction"],pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["wide","right","left","right","left","reaction"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
