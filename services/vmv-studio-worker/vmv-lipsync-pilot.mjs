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

function locateMouth(data,w,h){
 const seen=new Uint8Array(w*h), queue=new Int32Array(w*h), regions=[];
 const skin=i=>{const r=data[i*3],g=data[i*3+1],b=data[i*3+2];return r>174&&g>137&&b>100&&r>=g-8&&g>=b-12&&r-b<100};
 const dark=i=>Math.max(data[i*3],data[i*3+1],data[i*3+2])<112;
 function components(predicate,x0,y0,x1,y1){
  seen.fill(0); const out=[];
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const i=y*w+x;if(seen[i]||!predicate(i))continue;
   seen[i]=1;queue[0]=i;let head=0,tail=1,minX=x,maxX=x,minY=y,maxY=y;
   while(head<tail){const p=queue[head++],px=p%w,py=Math.floor(p/w);minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);
    for(const q of [px>x0?p-1:-1,px+1<x1?p+1:-1,py>y0?p-w:-1,py+1<y1?p+w:-1])if(q>=0&&!seen[q]&&predicate(q)){seen[q]=1;queue[tail++]=q}
   }
   out.push({x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1,area:tail});
  }return out;
 }
 const faces=components(skin,0,0,w,Math.floor(h*.76)).filter(f=>f.area>w*h*.012&&f.w>w*.12&&f.h>h*.07&&f.w/f.h>.55&&f.w/f.h<2.1&&f.x>0&&f.x+f.w<w-1&&f.y>0&&f.y+f.h<h*.76-1);
 faces.sort((a,b)=>score(b)-score(a));function score(f){return f.area*(1-Math.min(.8,Math.abs((f.x+f.w/2)/w-.5)))*(1-.4*(f.y/h))}
 for(const f of faces.slice(0,4)){
  const x0=Math.floor(f.x+f.w*.17),x1=Math.ceil(f.x+f.w*.83),y0=Math.floor(f.y+f.h*.53),y1=Math.ceil(f.y+f.h*.89);
  const candidates=components(dark,x0,y0,x1,y1).filter(m=>m.w>=Math.max(3,f.w*.035)&&m.w<f.w*.38&&m.h<f.h*.19&&m.area>=4&&m.x>x0&&m.x+m.w<x1&&m.y>y0&&m.y+m.h<y1);
  candidates.sort((a,b)=>ms(b)-ms(a));function ms(m){return m.area*(1-Math.min(.8,Math.abs((m.x+m.w/2-f.x)/f.w-.5)))*(1+Math.min(2,m.w/Math.max(1,m.h)))}
  if(candidates.length){const m=candidates[0];return {x:m.x+m.w/2,y:m.y+m.h/2,w:Math.max(m.w*1.15,f.w*.08),h:Math.max(m.h*1.25,f.h*.035)}}
 }
 throw Error("No se encontro una boca fiable. Usa --mouth=x,y,w,h con coordenadas normalizadas.");
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||"X"}
const W=480,H=854,FPS=24,MAX=50_000_000;
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const source=String(args["--source"]||"");
if(!/^[0-9a-f-]{36}$/i.test(source))throw Error("Required: --source=existing-video-uuid");
const pair=[[process.env.VMV_SUPABASE_URL,process.env.VMV_SUPABASE_SECRET_KEY],[process.env.SUPABASE_URL,process.env.SUPABASE_SECRET_KEY]].find(([u,k])=>u&&k&&new URL(u).hostname==="sxwxxnkjvtrscslcpudy.supabase.co");
if(!pair)throw Error("Owner storage configuration unavailable");
const sb=createClient(...pair,{db:{schema:"vmv_viral"}});
const refs=sb.storage.from("vmv-cinema-refs"),media=sb.storage.from("vmv-viral-media");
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
function mouthOverlay(m,skin,shape){
 const x=m.x,y=m.y,rx=m.w/2,ry=m.h/2;
 const dims={A:[1,.15],B:[1,.55],C:[1.2,1.25],D:[1.15,1.9],E:[.78,1.45],F:[.52,1.3],G:[1,.65],H:[1.05,1.15],X:[1,.15]};
 const [sx,sy]=dims[shape]||dims.X, a=rx*sx,b=Math.max(1.1,ry*sy);
 const teeth=["B","G","H"].includes(shape)?'<ellipse cx="'+x+'" cy="'+(y-b*.28)+'" rx="'+(a*.74)+'" ry="'+Math.max(.7,b*.32)+'" fill="#fff7e9"/>':"";
 return Buffer.from('<svg width="'+W+'" height="'+H+'" xmlns="http://www.w3.org/2000/svg"><ellipse cx="'+x+'" cy="'+y+'" rx="'+(rx*1.65)+'" ry="'+(ry*2.4)+'" fill="'+skin+'"/><ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="#252021"/>'+teeth+'</svg>');
}
try{
 console.log("Leyendo imagen y voz originales...");
 const img=await getRef("character-0.jpg",5_000_000),audio=await getRef("leo-test.mp3",5_000_000);
 await writeFile(file("voice.mp3"),audio);
 const duration=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice.mp3")]).toString().trim());
 if(!Number.isFinite(duration)||duration<.5||duration>15)throw Error("Unsupported audio duration");
 const base=await sharp(img).rotate().resize(W,H,{fit:"contain",background:"#f2e9de"}).flatten({background:"#f2e9de"}).removeAlpha().toColourspace("srgb").raw().toBuffer();
 let m;if(args["--mouth"]){const a=String(args["--mouth"]).split(",").map(Number);if(a.length!==4||a.some(n=>!Number.isFinite(n)||n<=0||n>=1))throw Error("Invalid --mouth");m={x:a[0]*W,y:a[1]*H,w:a[2]*W,h:a[3]*H}}
 else m=locateMouth(base,W,H);
 if(m.x-m.w<0||m.x+m.w>W||m.y-m.h*2<0||m.y+m.h*2>H||m.w>W*.3||m.h>H*.1)throw Error("Mouth geometry outside safe region");
 console.log("Boca detectada:",JSON.stringify({x:m.x/W,y:m.y/H,w:m.w/W,h:m.h/H}));
 // Sample nearby light facial pixels; retain every pixel outside the mouth patch.
 const samples=[];for(let y=Math.max(0,Math.floor(m.y-m.h*2));y<Math.min(H,Math.ceil(m.y+m.h*2));y++)for(let x=Math.max(0,Math.floor(m.x-m.w*1.6));x<Math.min(W,Math.ceil(m.x+m.w*1.6));x++){const i=(y*W+x)*3,r=base[i],g=base[i+1],b=base[i+2];if(r>174&&g>137&&b>100)samples.push([r,g,b])}
 if(samples.length<8)throw Error("No reliable skin color at mouth");
 const rgb=[0,1,2].map(i=>samples.map(s=>s[i]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
 const skin="rgb("+rgb.join(",")+")";
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 const raw={width:W,height:H,channels:3},frames=new Map();
 for(const shape of new Set([...cues.map(c=>c.value),"X"]))frames.set(shape,await sharp(base,{raw}).composite([{input:mouthOverlay(m,skin,shape)}]).removeAlpha().raw().toBuffer());
 const output=file("pilot.mp4");
 const encoder=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",W+"x"+H,"-r",String(FPS),"-i","pipe:0","-i",file("voice.mp3"),"-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","ultrafast","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-shortest","-movflags","+faststart",output],{stdio:["pipe","ignore","pipe"]});
 let stderr="";encoder.stderr.on("data",b=>{stderr=(stderr+b).slice(-4000)});const finished=once(encoder,"close");encoder.stdin.on("error",()=>{});
 try{for(let i=0;i<Math.ceil(duration*FPS);i++){if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error("Encoder exited");if(!encoder.stdin.write(frames.get(shapeAt(cues,i/FPS))||frames.get("X")))await Promise.race([once(encoder.stdin,"drain"),finished.then(()=>{throw Error("Encoder stopped")})])}encoder.stdin.end();const [exit]=await finished;if(exit!==0)throw Error(stderr)}catch(e){encoder.kill();throw e}
 const probe=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",output]).toString());const v=probe.streams.find(s=>s.codec_type==="video"),d=Number(probe.format.duration);
 if(!v||v.width!==W||v.height!==H||!probe.streams.some(s=>s.codec_type==="audio")||Math.abs(d-duration)>.2)throw Error("Invalid rendered video");
 run("ffmpeg",["-v","error","-xerror","-threads","1","-i",output,"-f","null","-"]);
 if((await stat(output)).size>MAX)throw Error("Output too large");
 const buffer=await readFile(output),id=randomUUID(),sha=createHash("sha256").update(buffer).digest("hex");
 const up=await media.upload(id+".mp4",buffer,{contentType:"video/mp4"});if(up.error)throw up.error;
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"Leo - Prototipo VMV Lip Sync (revision)",p_caption:"Prueba interna: imagen original, voz original y animacion fonetica 2D. Requiere revision humana.",p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0",category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,mouth:m,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error){await media.remove([id+".mp4"]);throw reg.error}
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
