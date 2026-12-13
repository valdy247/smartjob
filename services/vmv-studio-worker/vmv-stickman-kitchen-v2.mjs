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
 const bg=`<g id="background"><rect width="720" height="1280" fill="url(#wall)"/>
 <path d="M0 930H720V1280H0Z" fill="url(#floor)"/><path d="M0 930H720" stroke="#977758" stroke-width="9"/><path d="M20 1280L216 930M350 1280L370 930M680 1280L530 930M0 1020H720M0 1160H720" stroke="#a47b60" stroke-width="2"/>
 <path d="M0 0H720V156H0Z" fill="#e6d8c4"/><path d="M0 156H720" stroke="#b8a389" stroke-width="3"/>
 <rect x="350" y="207" width="270" height="310" rx="6" fill="#a68b73" stroke="#594c43" stroke-width="4"/><rect x="363" y="220" width="244" height="284" fill="url(#window)"/><path d="M363 431L415 370L463 418L510 342L607 427V504H363Z" fill="#96ae96"/><path d="M485 220V504M363 362H607" stroke="#f9f0e1" stroke-width="10"/><path d="M350 207Q365 353 331 515M620 207Q610 353 639 515" fill="none" stroke="#e6b796" stroke-width="19"/>
 <rect x="0" y="220" width="285" height="260" rx="4" fill="#9eab92" stroke="#5a6658" stroke-width="4"/><path d="M142 222V477" stroke="#5a6658" stroke-width="3"/><path d="M126 344V371M160 344V371" stroke="#eee4cb" stroke-width="6" stroke-linecap="round"/>
 <path d="M0 520H720V696H0Z" fill="#e7e0d2"/>${Array.from({length:7},(_,i)=>`<path d="M${i*114} 520V696" stroke="#c9bdab" stroke-width="2"/>`).join("")}<path d="M0 575H720M0 635H720" stroke="#c9bdab" stroke-width="2"/>
 <rect x="0" y="691" width="720" height="250" fill="url(#cab)" stroke="#59695d" stroke-width="4"/><path d="M0 691H720V716H0Z" fill="#f1e5ce" stroke="#9d826b" stroke-width="4"/><path d="M143 724V939M285 724V939M427 724V939M570 724V939" stroke="#59695d" stroke-width="3"/><path d="M30 755H111M173 755H254M315 755H396M457 755H538M600 755H680" stroke="#e6d5b6" stroke-width="6" stroke-linecap="round"/>
 <rect x="100" y="616" width="68" height="77" rx="9" fill="#504947" stroke="#3e3635" stroke-width="3"/><rect x="111" y="625" width="46" height="31" rx="3" fill="#b5a38e"/><circle cx="134" cy="666" r="7" fill="#ddcba8"/><path d="M131 675V690" stroke="#3e3635" stroke-width="4"/>
 <path d="M479 690V645Q479 625 503 625Q526 625 526 648" stroke="#64635a" stroke-width="9" fill="none"/><ellipse cx="503" cy="693" rx="59" ry="10" fill="#777c71"/>
 <path d="M620 688V630L653 609L683 630V688Z" fill="#bc845b" stroke="#8a6046" stroke-width="3"/><path d="M635 622V584M649 616V573M663 620V590" stroke="#71947a" stroke-width="5"/>
 <path d="M360 0V95" stroke="#67584c" stroke-width="4"/><path d="M312 95H408L431 150H289Z" fill="#d3a36f" stroke="#765e4c" stroke-width="3"/><ellipse cx="360" cy="150" rx="70" ry="9" fill="#fff0c8"/>
 <path d="M89 1058L601 1058L650 1190H41Z" fill="#a2b3a5" stroke="#728676" stroke-width="3"/><path d="M75 1173H620" stroke="#d6dfce" stroke-width="4"/>
 </g>`;
 const outline="#27262a",skin="#fff0d4";
 const mouthShapes={A:[15,1.5],B:[14,5],C:[17,9],D:[16,15],E:[10,10],F:[7,10],G:[13,6],H:[14,9],X:[12,1.5]};
 function actor(k,a){
  const woman=k===1,talk=cl(a.talking||0),accent=cl(a.accent||0),shock=woman?ease(4.16,4.40):0,escape=woman?0:ease(5.05,5.42),exit=woman?0:ease(6.25,7.45),turn=woman?ease(4.1,4.5):ease(5.0,5.45);
  const walking=!woman&&t>=6.03,walk=walkPose(t);
  const x=woman?500:203-walk.distance, y=woman?592:600+(walking?walk.bob:0),stride=walking?Math.sin((t-6.03)*Math.PI*2/.64):0;
  const suspicious=woman?ease(3.90,4.16):0,angry=woman?ease(4.48,4.8):0,panic=woman?0:ease(4.10,4.28)*(1-.5*ease(5.05,5.5));
  const recoil=woman?0:Math.sin(Math.PI*ease(4.16,4.7))*9;
  const tilt=f((woman?-1:1)*(talk*1.4+accent*2.1)+shock*12-escape*10-panic*7+recoil);
  const look=f((woman?-1:1)*(5+talk*2)-escape*12),eyeH=f(Math.max(1,(17+shock*8+panic*7-angry*5)*(1-cl(a.blink||0))));
  const m=mouthShapes[a.shape]||mouthShapes.X,n=mouthShapes[a.next]||m,q=cl(a.blend||0),rx=f(m[0]*(1-q)+n[0]*q),ry=f(m[1]*(1-q)+n[1]*q+shock*5*(1-talk));
  const mouth=ry<3?`<path d="M${-rx} 40Q0 ${44-shock*9} ${rx} 40" stroke="${outline}" fill="none" stroke-width="4" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#33272a"/><path d="M${-rx*.65} ${42-ry*.48}H${rx*.65}" stroke="#fff" stroke-width="${Math.max(2,ry*.28)}"/><ellipse cy="${42+ry*.6}" rx="${rx*.45}" ry="${Math.max(1,ry*.2)}" fill="#d67d77"/>`;
  const arm=(side,raise,prop=false)=>{
   const sx=side*41,sy=110;
   // Hands are directed to targets on their own side of the body, with outward elbows.
   let hx=side*(55+raise*48),hy=236-raise*105;
   if(prop){hx=-79;hy=175-11*talk-8*shock;}
   if(!woman&&walking){hx=side*(59+stride*side*13);hy=226+stride*side*16;}
   const [ex,ey]=joint(sx,sy,hx,hy,72,68,-side);
   const fingers=prop?"":`<path d="M${f(hx-6)} ${f(hy-3)}L${f(hx+8)} ${f(hy+2)}M${f(hx-5)} ${f(hy+3)}L${f(hx+6)} ${f(hy+7)}" stroke="#aa8b71" stroke-width="1.5" fill="none"/>`;
   return `<g><path d="M${sx} ${sy}L${f(ex)} ${f(ey)}L${f(hx)} ${f(hy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(hx)}" cy="${f(hy)}" rx="10" ry="12" fill="${skin}" stroke="${outline}" stroke-width="3"/>${fingers}${prop?`<g transform="translate(${f(hx-16)} ${f(hy-5)})"><path d="M-18-24H18V4Q18 20 0 20Q-18 20-18 4Z" fill="#fff5df" stroke="${outline}" stroke-width="3"/><path d="M18-14Q39-14 28 5L18 8" stroke="${outline}" stroke-width="3" fill="none"/><path d="M-12-21H12" stroke="#875c41" stroke-width="4"/><path d="M-6-35Q-14-47-5-57M7-35Q0-47 9-59" stroke="#f5f0e4" stroke-width="3" fill="none" opacity=".75"/></g>`:""}</g>`;
  };
  const legs=[-1,1].map((side,i)=>{const hip=side*20,foot=walking?walk.feet[i]:{x:side*31,y:0};const fx=foot.x,fy=445+foot.y-(walking?walk.bob:0);const [kx,ky]=joint(hip,248,fx,fy,105,105,walking?-1:side);return `<path d="M${hip} 248L${f(kx)} ${f(ky)}L${f(fx)} ${f(fy)}" stroke="${outline}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="${f(fx-5)}" cy="${f(fy+4)}" rx="25" ry="12" fill="#fff0d4" stroke="${outline}" stroke-width="4"/>`;}).join("");
  const head=`<g id="head-${k}" transform="rotate(${tilt} 0 60)"><ellipse rx="65" ry="72" fill="${skin}" stroke="${outline}" stroke-width="5"/>${woman?`<path d="M-62 0Q-81-55-43-80Q0-99 47-75Q79-55 64 5L45-21Q12-50-22-43Q-47-25-62 0Z" fill="#513d3c" stroke="${outline}" stroke-width="4"/><path d="M52-48Q89-54 88-14Q86 18 65 30" fill="#513d3c" stroke="${outline}" stroke-width="4"/><circle cx="56" cy="-38" r="7" fill="#dfad68"/>`:`<path d="M-60-22Q-61-70-28-72Q-14-92 9-77Q42-87 60-48L53-22Q28-46 4-43Q-22-32-50-36Z" fill="#4d3d37" stroke="${outline}" stroke-width="4"/>`}${[-23,23].map((cx,i)=>`<ellipse cx="${cx}" cy="-8" rx="16" ry="${eyeH}" fill="#fffdf8" stroke="${outline}" stroke-width="3"/><ellipse cx="${cx+look}" cy="-5" rx="6" ry="${f(Math.max(1,eyeH*.64))}" fill="${outline}"/><path d="M${cx-15} ${-35-shock*8-panic*8+(i?1:-1)*angry*8}Q${cx} ${-45-shock*7-panic*9+angry*8} ${cx+15} ${-35+shock*(i?4:-3)-(i?1:-1)*angry*8}" stroke="${outline}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join("")}<path d="M-2 4Q-10 18 2 19" stroke="${outline}" stroke-width="3" fill="none" stroke-linecap="round"/>${mouth}</g>`;
  return `<g id="actor-${k}" transform="translate(${f(x)} ${y})"><ellipse cx="0" cy="462" rx="62" ry="10" fill="#5e4b41" opacity=".24"/><g id="legs-${k}">${legs}</g><g transform="rotate(${f(tilt*.65-walk.distance*.025*(woman?0:1))} 0 245)"><ellipse cy="167" rx="51" ry="92" fill="${woman?"#f5d4bd":"#e4e9d6"}" stroke="${outline}" stroke-width="5"/><path d="M-27 95Q0 114 27 95" stroke="${outline}" stroke-width="3" fill="none"/>${arm(-1,woman?.7:cl(talk*.55+panic*.28+escape*.2),woman)}${arm(1,woman?cl(shock*.8+talk*.22):cl(talk*.45+panic*.5+escape*.2))}${head}</g></g>`;
 }
 const view=camera==="right"?"340 425 320 568.8889":camera==="left"?"51 438 304 540.4444":camera==="reaction"?"386 472 228 405.3333":camera==="exit"?"0 252 720 1280":camera==="two"?"33 344 654 1162.6667":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}<g id="foreground"><path d="M0 0H17V1280H0Z" fill="#705e51" opacity=".6"/><path d="M703 0H720V1280H703Z" fill="#705e51" opacity=".6"/></g></svg>`;
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const manifest=[{"source":"dbdef4e3-095a-456d-af59-efc5da34df81","key":"lottery","title":"La loteria","segments":[[0,2.16,0],[2.16,4.28,1],[4.28,7.12,0]],"reaction":6.1,"caption":"Cuando ganar la lotería cambia los planes de pareja… 😂 El remate te va a sorprender. Etiqueta a tu pareja. #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"8f20b782-e90c-400e-abbf-9d195f03cdd7","key":"exnovio","title":"El exnovio","segments":[[0,3.04,1],[3.04,4.56,0],[4.56,5.6,1],[5.6,7.52,0]],"reaction":6.1,"caption":"Cuando tu ex vuelve a escribirte y tu pareja tiene una respuesta que nadie esperaba. 😂 ¿Te reirías o te molestarías? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"e34cc7d9-26c3-4aa0-8566-82c564ec25c4","key":"amiga","title":"La mejor amiga","segments":[[0,2.88,1],[2.88,4.16,0],[4.16,5.04,1],[5.04,7.44,0]],"reaction":4.16,"caption":"Hay preguntas de pareja que parecen inocentes… hasta que respondes con demasiada sinceridad. 😂 ¿Cómo habrías salido de esta? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"7f3bd6cf-0203-4737-9634-e2fd65de5f59","key":"vecino","title":"El vecino","segments":[[0,4.48,1],[4.48,6.32,0]],"reaction":5.35,"caption":"Cuando tu mujer te compara con el vecino y tú entiendes las cosas de otra manera… 😂 ¿Quién salió perdiendo con esa respuesta? Etiqueta a tu pareja. #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"}];
const source=String(args["--source"]||"");
const story=manifest.find(m=>m.source===source&&m.key==="amiga")||(args["--self-test"]?manifest[2]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const pilotKey="couple-stickman-kitchen-v2-"+story.key+"-01";
const turns=story.segments.map(([start,end,speaker])=>({start,end,speaker}));
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){const a=sceneSvg(0,[{shape:"D",active:true},{shape:"X"}]),b=sceneSvg(3,[{shape:"X"},{shape:"E",active:true}]);const bg=x=>x.slice(x.indexOf('<g id="background">'),x.indexOf('<g id="actor-0"'));if(bg(a)!==bg(b)||a===b||speakerAt(3)!==0||speakerAt(5)!==1||speakerAt(6)!==0)throw Error("Layer self-test failed");for(const c of ["wide","left","right","exit","two","reaction"]){const r=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).metadata();if(r.width!==720||r.height!==1280)throw Error("Bad dimensions");const pixels=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).removeAlpha().raw().toBuffer();if(pixels.length!==720*1280*3)throw Error("Bad pixels");}if(manifest.length!==4||manifest.some(m=>m.segments.some((q,i)=>q[1]<=q[0]||q[2]<0||q[2]>1||(i&&Math.abs(q[0]-m.segments[i-1][1])>.01))))throw Error("Story segment validation failed");const k=joint(0,0,80,0,50,50);if(Math.abs(Math.hypot(...k)-50)>.001)throw Error("IK segment length");const p1=walkPose(6.10),p2=walkPose(6.20);if(Math.abs((p1.feet[0].x-p1.distance)-(p2.feet[0].x-p2.distance))>.001)throw Error("Planted foot drift");for(const t of [4.2,5.1,6.2,6.4,6.8,7.3,8.1]){const svg=sceneSvg(t,[{shape:"D",talking:.8},{shape:"X",reaction:1}],"wide");if(/NaN|Infinity|undefined/.test(svg))throw Error("Invalid motion geometry");await sharp(Buffer.from(svg)).png().toBuffer();}console.log("Stickman v2 IK, planted feet and cinematic staging tests passed");process.exit(0);}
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
  for(let k=0;k<2;k++){const a=states[k],active=k===current,target=active?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);a.active=active;a.talking=a.talking*.73+(active?1:0)*.27;a.reaction=k===1?smooth(story.reaction,story.reaction+.3,t):story.key==="amiga"?smooth(4.15,4.5,t)*.6:0;a.anger=k===1&&story.key==="amiga"?smooth(4.16,4.42,t):0;a.shape=active?cue?.value||"X":"X";a.next=active&&cue&&speakerAt(cue.end+.001)===k?shapeAt(cues,cue.end+.001):"X";a.blend=active&&cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;a.blink=blinkAt(t+k*.74,duration);}
  const camera=t<.42?"two":t<2.88?"right":t<4.16?"left":t<5.04?"reaction":t<6.03?"left":t<duration+.04?"wide":"reaction";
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
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:story.title+" - VMV Stickman Cinema 2.0 (cocina)",p_caption:story.caption,p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-stickman-kitchen-v2",scene:"kitchen-standing-cup-exit",motionFeatures:["two-bone-ik","planted-foot-stance","swing-foot-lift","directed-hand-targets","panic-reaction"],pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["two","right","left","reaction","left","wide","reaction"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
