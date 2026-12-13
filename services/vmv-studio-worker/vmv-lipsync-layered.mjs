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

function sceneSvg(t,states,camera="wide"){
 const fmt=n=>Number(n.toFixed(2));
 const palette=[{skin:"#efb17b",shade:"#c97e57",hair:"#302833",shirt:"#287b91",dark:"#19596d",pants:"#29384d",shoe:"#25303d"},{skin:"#efb17f",shade:"#cb815c",hair:"#49302f",shirt:"#e77766",dark:"#ba4f52",pants:"#514663",shoe:"#78475b"}];
 const defs=`<defs>
 <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f9e5c9"/><stop offset="1" stop-color="#e8c39b"/></linearGradient>
 <linearGradient id="sofa" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#548e88"/><stop offset="1" stop-color="#30645f"/></linearGradient>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#90cddd"/><stop offset="1" stop-color="#f9e4af"/></linearGradient>
 <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b87a5d"/><stop offset="1" stop-color="#7c5045"/></linearGradient>
 <clipPath id="windowClip"><rect x="390" y="120" width="242" height="316" rx="10"/></clipPath>
 </defs>`;
 const bg=`<g id="background"><rect width="720" height="1280" fill="url(#wall)"/>
 <path d="M0 1000H720V1280H0Z" fill="url(#floor)"/><path d="M0 1001H720" stroke="#9d6950" stroke-width="18"/>
 <path d="M70 1280L290 1000M350 1280L370 1000M650 1280L480 1000" stroke="#d49c78" stroke-width="2" opacity=".5"/>
 <rect x="63" y="133" width="246" height="226" rx="5" fill="#90664f"/><rect x="75" y="145" width="222" height="202" fill="#fff0da"/>
 <rect x="89" y="159" width="194" height="174" fill="#e3ad83"/><circle cx="220" cy="199" r="25" fill="#ffe3a3"/><path d="M89 284L153 224L194 266L232 242L283 285V333H89Z" fill="#789782"/><path d="M89 301Q166 269 283 303V333H89Z" fill="#506e68"/>
 <rect x="378" y="108" width="266" height="340" rx="16" fill="#9b7559"/><g clip-path="url(#windowClip)"><rect x="390" y="120" width="242" height="316" fill="url(#sky)"/><circle cx="575" cy="181" r="28" fill="#fff1c0"/><path d="M390 335L430 270L480 340L536 260L632 337V436H390Z" fill="#92a995"/><path d="M390 370L440 315L500 365L558 319L632 367V436H390Z" fill="#638d83"/></g><path d="M511 120V436M390 280H632" stroke="#9b7559" stroke-width="11"/>
 <path d="M362 99Q398 181 369 435L335 451Q355 211 326 99Z" fill="#f4f0e1"/><path d="M660 99Q628 181 655 435L688 451Q666 211 696 99Z" fill="#f4f0e1"/><path d="M341 105L359 439M681 105L666 439" stroke="#d9cbb6" stroke-width="3" fill="none"/>
 <ellipse cx="360" cy="1097" rx="304" ry="55" fill="#523b39" opacity=".24"/>
 <rect x="51" y="589" width="618" height="382" rx="67" fill="#264d4b"/>
 <rect x="63" y="600" width="594" height="338" rx="55" fill="url(#sofa)" stroke="#284d4b" stroke-width="4"/>
 <path d="M360 606V820" stroke="#366960" stroke-width="4"/>
 <path d="M81 670Q190 628 329 670M391 670Q530 628 639 670" stroke="#77a59b" stroke-width="3" fill="none" opacity=".65"/>
 <rect x="71" y="831" width="578" height="130" rx="28" fill="#6b9f96" stroke="#315a55" stroke-width="4"/>
 <path d="M360 836V957" stroke="#3d766f" stroke-width="4"/>
 <rect x="36" y="751" width="78" height="224" rx="36" fill="#4f8780" stroke="#315a55" stroke-width="4"/>
 <rect x="606" y="751" width="78" height="224" rx="36" fill="#4f8780" stroke="#315a55" stroke-width="4"/>
 <rect x="80" y="966" width="560" height="41" rx="8" fill="#315b57"/><path d="M108 1000L103 1041H132L138 1000M582 1000L588 1041H617L612 1000" fill="#78503e"/>
 <path d="M110 729Q137 695 184 727L171 827Q139 847 104 819Z" fill="#e4ad6e" stroke="#bd8053" stroke-width="3"/>
 <path d="M538 718Q583 700 614 737L615 825Q576 844 544 819Z" fill="#df9a83" stroke="#ad6d63" stroke-width="3"/>
 </g>`;
 function actor(k,a){
  const p=palette[k],female=k===1,active=!!a.active,energy=Math.max(0,Math.min(1,a.energy||0)),accent=Math.max(0,Math.min(1,a.accent||0));
  const surprise=female&&t>6.13?Math.min(1,(t-6.13)*5):0;
  const headAngle=fmt((active?Math.sin(t*5.4)*2+accent*3:Math.sin(t*2.6+k)*1.2)+(female?3*surprise:0));
  const torsoAngle=fmt((active?Math.sin(t*3.1)*1.2+accent*1.8:Math.sin(t*1.8+k)*.7));
  const breath=fmt(Math.sin(t*2.5+k)*1.4);
  const blink=Math.max(0,Math.min(1,a.blink||0)),eyeH=fmt(Math.max(1.2,(female?16:15)*(1-blink)+surprise*3*(1-blink)));
  const brow=fmt((active?accent*5:0)+surprise*12);
  const shape=a.shape||"X",next=a.next||shape,blend=Math.max(0,Math.min(1,a.blend||0));
  const vis={A:[25,1.8],B:[25,7],C:[26,12],D:[27,19],E:[19,14],F:[11,14],G:[23,8],H:[24,12],X:[22,2]};
  const v=vis[shape]||vis.X,vn=vis[next]||v,rx=fmt(v[0]*(1-blend)+vn[0]*blend),ry=fmt(v[1]*(1-blend)+vn[1]*blend+surprise*7);
  const mouth=ry<3.4?`<path d="M${-rx} 40Q0 ${fmt(49+surprise*2)} ${rx} 40" fill="none" stroke="#6c3c3d" stroke-width="3.5" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#592e39" stroke="#773b3e" stroke-width="2"/><ellipse cx="0" cy="${fmt(42-ry*.42)}" rx="${fmt(rx*.77)}" ry="${fmt(Math.max(1,ry*.29))}" fill="#fff5e4"/><ellipse cx="0" cy="${fmt(42+ry*.54)}" rx="${fmt(rx*.50)}" ry="${fmt(Math.max(1,ry*.21))}" fill="#d88483"/>`;
  const headHair=female?`<path d="M-83 32Q-117 8-99-27Q-111-67-80-89Q-52-122-13-103Q30-126 61-99Q108-100 105-58Q132-15 102 19Q119 51 91 77L65 97Q55 60 66 11L-65 8Q-72 59-59 89Q-101 86-102 51Z" fill="${p.hair}" stroke="#352a32" stroke-width="3"/>`:`<path d="M-79-19Q-94-50-69-80Q-59-98-26-91Q-13-118 16-97Q59-115 80-85Q98-65 83-26L65-45Q42-62 8-65Q-32-56-66-48Z" fill="${p.hair}" stroke="#332a30" stroke-width="3"/>`;
  const frontHair=female?`<path d="M-80-32Q-77-90-30-87Q-53-54-68-22L-80 10ZM-29-87Q15-108 57-80Q78-66 86-31Q61-42 42-57Q21-79-4-74Z" fill="${p.hair}" stroke="#352a32" stroke-width="2"/><path d="M-73-59Q-55-85-33-82M32-85Q62-77 76-54" fill="none" stroke="#79504a" stroke-width="4" stroke-linecap="round"/><g transform="translate(81 -44)"><circle r="15" fill="#e8ac5c"/><circle cx="-8" cy="-9" r="8" fill="#eec16e"/><circle cx="9" cy="-8" r="8" fill="#eec16e"/><circle cy="2" r="5" fill="#bd7950"/></g>`:`<path d="M-80-23Q-95-58-69-82Q-48-104-22-87Q-3-109 18-96Q43-110 66-88Q94-65 80-33Q60-50 50-61Q12-44-17-64Q-46-48-66-48L-70-16Z" fill="${p.hair}" stroke="#332a30" stroke-width="3"/><path d="M-64-72Q-42-93-22-80M-8-90Q15-101 35-87M42-88Q67-86 77-62" stroke="#695259" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const eyes=[-30,30].map((x,i)=>`<g transform="translate(${x} -13)"><ellipse rx="18" ry="${eyeH}" fill="#fff6e8" stroke="#594144" stroke-width="2"/><ellipse cx="${female?-4:4}" cy="1" rx="${fmt(7.2*(1-blink)+.4)}" ry="${fmt(Math.max(.7,eyeH*.8))}" fill="#483c35"/><circle cx="${female?-6:2}" cy="-4" r="${blink>.7?0:2.8}" fill="#fff"/>${female?`<path d="M${i?-15:15}-5L${i?-20:20}-11" stroke="#4d3236" stroke-width="2.5" stroke-linecap="round"/>`:""}</g><path d="M${x-17} ${fmt(-39-brow)}Q${x} ${fmt(-47-brow)} ${x+17} ${fmt(-39-brow+(surprise?3:0))}" fill="none" stroke="${p.hair}" stroke-width="${female?5:7}" stroke-linecap="round"/>`).join("");
  const hand=(x,y)=>`<ellipse cx="${x}" cy="${y}" rx="16" ry="12" fill="${p.skin}" stroke="#6f4a43" stroke-width="2"/><path d="M${x-7} ${y-6}l8 3m-10 3l10 2" stroke="${p.shade}" stroke-width="1.5" fill="none" stroke-linecap="round"/>`;
  // Shoulder and elbow are independent rotations; their entire SVG group moves, not scene pixels.
  const arm=(side,raise)=>{
   const sx=side*61,angle=fmt(side*(raise?(-13-energy*16-accent*11):7)+Math.sin(t*2.4+k+side)*1.5);
   const elbow=fmt(raise?side*(-49-accent*21):side*23);
   return `<g transform="translate(${sx} 112) rotate(${angle})"><path d="M-17-6Q0-18 18-6L22 55Q0 68-22 55Z" fill="${p.dark}" stroke="#51454b" stroke-width="2.5"/><path d="M-12 54L-10 83Q0 94 12 83L12 54Z" fill="${p.skin}" stroke="#6f4a43" stroke-width="2"/><g transform="translate(0 82) rotate(${elbow})"><path d="M-11-5L-12 61Q0 71 12 61L11-5Z" fill="${p.skin}" stroke="#6f4a43" stroke-width="2"/>${hand(0,67)}</g></g>`;
  };
  const raiseLeft=active&&!female&&t>4.28,raiseRight=active&&female;
  const bill=active&&!female&&t>5.05?`<g transform="translate(0 62) rotate(-10)"><rect x="-27" y="-13" width="54" height="26" rx="3" fill="#c4db9d" stroke="#50765a" stroke-width="2"/><rect x="-21" y="-8" width="42" height="16" rx="2" fill="none" stroke="#72936b"/><circle r="7" fill="#8eac77"/><path d="M-16-4V4M16-4V4" stroke="#50765a" stroke-width="2"/></g>`:"";
  return `<g id="actor-${k}" transform="translate(${k?524:196} 575)">
   <g id="legs-${k}" stroke="#3b3946" stroke-width="3" stroke-linejoin="round">
   <path d="M-60 252Q-71 284-83 316L-63 427H-25L-29 330L-4 273Z" fill="${p.pants}"/>
   <path d="M60 252Q75 284 82 316L62 427H25L29 330L4 273Z" fill="${p.pants}"/>
   <path d="M-63 418Q-80 436-95 446Q-99 459-72 461H-24L-24 425Z" fill="${p.shoe}"/><path d="M62 418Q80 436 95 446Q99 459 72 461H24V425Z" fill="${p.shoe}"/>
   <path d="M-81 450H-29M29 450H81" stroke="#d8c4a8" stroke-width="2" opacity=".7"/>
   </g>
   <g id="torso-${k}" transform="translate(0 ${breath}) rotate(${torsoAngle} 0 260)">
   <path d="M-66 98Q-40 78-26 76H26Q40 78 66 98L78 242Q70 277 0 278Q-70 277-78 242Z" fill="${p.shirt}" stroke="#4a4149" stroke-width="3.5"/>
   <path d="M-56 131Q-45 205-52 250M56 131Q45 205 52 250" stroke="${p.dark}" stroke-width="3" opacity=".55" fill="none"/>
   <rect x="-23" y="53" width="46" height="48" rx="15" fill="${p.shade}" stroke="#6f4a43" stroke-width="2"/>
   ${female?`<path d="M-37 88Q0 122 37 88" fill="none" stroke="#f9ccaa" stroke-width="5"/><path d="M-24 102Q0 131 24 102" stroke="#edc66f" stroke-width="2.5" fill="none"/><circle cy="125" r="5" fill="#f4d074"/>`:`<path d="M-40 88L-9 109L-26 123L-48 100M40 88L9 109L26 123L48 100" fill="#4598a8" stroke="${p.dark}" stroke-width="2.5"/><path d="M0 108V264" stroke="${p.dark}" stroke-width="2.5"/><g fill="#ebdcc5"><circle cy="134" r="3"/><circle cy="164" r="3"/><circle cy="194" r="3"/><circle cy="224" r="3"/></g>`}
   ${arm(-1,raiseLeft)}${arm(1,raiseRight)}
   ${bill?`<g transform="translate(-86 224) rotate(-18)">${bill}</g>`:""}
   <g id="head-${k}" transform="translate(0 1) rotate(${headAngle} 0 68)">
   ${female?headHair:""}<ellipse cx="-77" cy="4" rx="15" ry="23" fill="${p.skin}" stroke="#67443e" stroke-width="3"/><ellipse cx="77" cy="4" rx="15" ry="23" fill="${p.skin}" stroke="#67443e" stroke-width="3"/>
   <path d="M-76-38Q-72-82 0-84Q72-82 76-38L77 13Q73 62 36 78Q0 93-36 78Q-73 62-77 13Z" fill="${p.skin}" stroke="#67443e" stroke-width="3.4"/>
   <path d="M-67 17Q-56 53-32 65" stroke="${p.shade}" stroke-width="3" fill="none" opacity=".58" stroke-linecap="round"/>
   <ellipse cx="-49" cy="27" rx="12" ry="6" fill="#d97e76" opacity=".36"/><ellipse cx="49" cy="27" rx="12" ry="6" fill="#d97e76" opacity=".36"/>
   ${frontHair}${eyes}
   <path d="M-3 0Q-13 18 1 20Q9 20 10 15" stroke="${p.shade}" stroke-width="3" fill="none" stroke-linecap="round"/>
   ${female?`<ellipse cx="-78" cy="29" rx="7" ry="12" fill="none" stroke="#e8bd66" stroke-width="4"/><ellipse cx="78" cy="29" rx="7" ry="12" fill="none" stroke="#e8bd66" stroke-width="4"/>`:""}
   ${mouth}
   </g></g></g>`;
 }
 const view=camera==="left"?"0 245 495 880":camera==="right"?"225 245 495 880":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}<g id="foreground"><path d="M0 1154Q360 1111 720 1154V1280H0Z" fill="#a76c50"/><path d="M0 1155Q360 1114 720 1155" fill="none" stroke="#d9a77e" stroke-width="5"/><ellipse cx="360" cy="1192" rx="109" ry="30" fill="#eed3a6" opacity=".9"/><ellipse cx="360" cy="1188" rx="48" ry="18" fill="#c68166"/><path d="M330 1188Q337 1159 360 1173Q383 1159 390 1188Q360 1206 330 1188Z" fill="#f0a378"/></g></svg>`;
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const source=String(args["--source"]||"");
const pilotKey="couple-lottery-layered-v4-01";
const turns=[{start:0,end:2.16,speaker:0},{start:2.16,end:4.28,speaker:1},{start:4.28,end:7.12,speaker:0}];
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
if(args["--self-test"]){const a=sceneSvg(0,[{shape:"D",active:true},{shape:"X"}]),b=sceneSvg(3,[{shape:"X"},{shape:"E",active:true}]);const bg=x=>x.slice(x.indexOf('<g id="background">'),x.indexOf('<g id="actor-0"'));if(bg(a)!==bg(b)||a===b||speakerAt(3)!==1||speakerAt(5)!==0)throw Error("Layer self-test failed");for(const c of ["wide","left","right"]){const r=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).metadata();if(r.width!==720||r.height!==1280)throw Error("Bad dimensions");const pixels=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).removeAlpha().raw().toBuffer();if(pixels.length!==720*1280*3)throw Error("Bad pixels");}console.log("Layer rig self-test passed");process.exit(0);}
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
 if(!Number.isFinite(duration)||duration<6.8||duration>15)throw Error("Unsupported audio duration");
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 const pcm=run("ffmpeg",["-v","error","-i",file("voice.mp3"),"-f","s16le","-ac","1","-ar","16000","pipe:1"]);
 const samples=new Int16Array(Math.floor(pcm.length/2));for(let i=0;i<samples.length;i++)samples[i]=pcm.readInt16LE(i*2);
 const states=[{energy:0,accent:0},{energy:0,accent:0}];
 async function renderFrame(t){
  const current=speakerAt(t),e=energyAt(samples,t),cue=cues.find(c=>t>=c.start&&t<c.end);
  for(let k=0;k<2;k++){const a=states[k],active=k===current,target=active?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);a.active=active;a.shape=active?cue?.value||"X":"X";a.next=active&&cue&&speakerAt(cue.end+.001)===k?shapeAt(cues,cue.end+.001):"X";a.blend=active&&cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;a.blink=blinkAt(t+k*.74,duration);}
  const camera=t<.48?"wide":t<2.16?"left":t<4.28?"right":t<6.16?"left":"wide";
  return sharp(Buffer.from(sceneSvg(t,states,camera))).removeAlpha().raw().toBuffer();
 }
 console.log("Renderizando personajes articulados y planos...");
 const output=file("pilot.mp4");
 const encoder=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",W+"x"+H,"-r",String(FPS),"-i","pipe:0","-i",file("voice.mp3"),"-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","veryfast","-crf","18","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-shortest","-movflags","+faststart",output],{stdio:["pipe","ignore","pipe"]});
 let stderr="";encoder.stderr.on("data",b=>{stderr=(stderr+b).slice(-4000)});const finished=once(encoder,"close");encoder.stdin.on("error",()=>{});
 try{for(let i=0;i<Math.ceil(duration*FPS);i++){if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error("Encoder exited");if(!encoder.stdin.write(await renderFrame(i/FPS)))await Promise.race([once(encoder.stdin,"drain"),finished.then(()=>{throw Error("Encoder stopped")})])}encoder.stdin.end();const [exit]=await finished;if(exit!==0)throw Error(stderr)}catch(e){encoder.kill();throw e}
 const probe=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",output]).toString());const v=probe.streams.find(s=>s.codec_type==="video"),d=Number(probe.format.duration);
 if(!v||v.width!==W||v.height!==H||!probe.streams.some(s=>s.codec_type==="audio")||Math.abs(d-duration)>.2)throw Error("Invalid rendered video");
 run("ffmpeg",["-v","error","-xerror","-threads","1","-i",output,"-f","null","-"]);
 if((await stat(output)).size>MAX)throw Error("Output too large");
 const buffer=await readFile(output),id=randomUUID(),sha=createHash("sha256").update(buffer).digest("hex");
 const up=await media.upload(id+".mp4",buffer,{contentType:"video/mp4"});if(up.error)throw up.error;
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"La loteria - VMV Studio 4.0 (personajes articulados)",p_caption:"Escena 2D original con fondo fijo, personajes articulados, dialogo original y cortes de camara. Requiere revision humana.",p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-layered-v4",pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["wide","left","right","left","wide"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
