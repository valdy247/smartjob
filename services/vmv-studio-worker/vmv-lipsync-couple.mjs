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

function locateMouth(data,w,h,side){
 const seen=new Uint8Array(w*h), queue=new Int32Array(w*h), regions=[];
 const skin=i=>{const r=data[i*3],g=data[i*3+1],b=data[i*3+2];return r>165&&g>132&&b>95&&r>=g-12&&g>=b-16&&r-b<110};
 const dark=i=>Math.max(data[i*3],data[i*3+1],data[i*3+2])<145;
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
 // The sofa portrait can clip faces at the image edges. Treat each half as
 // an independent actor and allow thin antialiased mouth strokes.
 const faces=components(skin,0,0,w,Math.floor(h*.76)).filter(f=>f.area>w*h*.004&&f.w>w*.07&&f.h>h*.045&&f.w/f.h>.36&&f.w/f.h<2.6&&f.y+f.h<h*.76&&f.area/(f.w*f.h)>.38);
 const own=faces.filter(f=>side===0?f.x+f.w/2<w*.5:f.x+f.w/2>=w*.5);
 const target=side===0?.24:.76;
 const score=f=>f.area*(1-.65*Math.abs((f.x+f.w/2)/w-target))*(1-.55*f.y/h);
 own.sort((a,b)=>score(b)-score(a));
 console.log("face_candidates",side,JSON.stringify(own.slice(0,5).map(f=>({x:f.x,y:f.y,w:f.w,h:f.h,area:f.area}))));
 let best=null;
 for(const f of own.slice(0,6)){
  const x0=Math.max(0,Math.floor(f.x+f.w*.10)),x1=Math.min(w,Math.ceil(f.x+f.w*.92)),y0=Math.max(0,Math.floor(f.y+f.h*.48)),y1=Math.min(h,Math.ceil(f.y+f.h*.94));
  const eyes=eyesAt(data,w,h,f);
  const ey=eyes.length===2?(eyes[0].y+eyes[1].y)/2:f.y+f.h*.38;
  const ex=eyes.length===2?(eyes[0].x+eyes[1].x)/2:f.x+f.w*.5;
  const mouths=components(dark,x0,y0,x1,y1).filter(m=>m.w>=Math.max(3,f.w*.024)&&m.w<f.w*.48&&m.h<f.h*.22&&m.area>=3&&m.x>x0&&m.x+m.w<x1&&m.y>ey+f.h*.085&&m.y+m.h<y1);
  for(const m of mouths){
   const mx=m.x+m.w/2,my=m.y+m.h/2,dx=Math.max(3,m.w*.8),dy=Math.max(3,m.h*1.5,f.h*.025);
   let good=0,n=0;
   // Require the mouth mark to be surrounded by light facial pixels,
   // rather than attached to hair, face outline, clothing or the sofa.
   for(let k=0;k<16;k++){const angle=k*Math.PI/8,x=Math.round(mx+Math.cos(angle)*dx),y=Math.round(my+Math.sin(angle)*dy);if(x>=0&&x<w&&y>=0&&y<h){n++;if(skin(y*w+x))good++}}
   if(n<12||good/n<.65)continue;
   const rel=(my-f.y)/f.h,center=Math.abs(mx-ex)/f.w;
   const rank=Math.log1p(f.area)*.3+good/n*3+Math.min(4,m.w/Math.max(1,m.h))*.3-3*center-4*Math.abs(rel-.72)+(eyes.length===2?.75:0);
   if(!best||rank>best.rank)best={rank,m:{x:mx,y:my,w:Math.max(m.w*1.15,f.w*.065),h:Math.max(m.h*1.25,f.h*.026),face:f}};
  }
 }
 if(best)return best.m;
 throw Error("No reliable mouth for actor "+side+"; face candidates="+own.length);
}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||"X"}
function warp(src,w,h,f,m,t,e,accent,side){
 const dst=new Uint8Array(src),cx=f?f.x+f.w*.5:m.x,cy=f?f.y+f.h*.5:m.y-h*.055,fw=f?f.w:w*.32,fh=f?f.h:h*.19;
 const smooth=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
 const sway=(Math.sin(t*3.9)*.009+Math.sin(t*7.98)*.003)*w,nod=(Math.sin(t*7.3)*.0035+accent*.008)*h,roll=Math.sin(t*4.9)*.025+accent*.018,breath=Math.sin(t*2.9)*.004*h;
 const xMin=Math.max(0,Math.floor(cx-fw*.94)),xMax=Math.min(w,Math.ceil(cx+fw*.94));
 for(let y=Math.max(0,Math.floor(cy-fh));y<Math.min(h,Math.ceil(cy+fh*3.2));y++){
  const head=1-smooth(cy+fh*.35,cy+fh*.88,y),lower=smooth(cy+fh*.55,cy+fh*1.1,y),anchor=(1-smooth(h*.77,h*.98,y))*smooth(0,Math.max(12,cy-fh*.85),y),dy=y-cy;
  for(let x=xMin;x<xMax;x++){
   const boundary=side===0?1-smooth(w*.46,w*.54,x):smooth(w*.46,w*.54,x);
   const dx=x-cx,weight=boundary*(1-smooth(fw*.60,fw*.93,Math.abs(dx)))*anchor*(1-smooth(cy+fh*2.6,cy+fh*3.15,y)),hw=(1-smooth(fw*.48,fw*.88,Math.abs(dx)))*head*weight;
   const gesture=smooth(fw*.2,fw*.75,Math.abs(dx))*lower*weight*(accent*.012+e*.007)*h*Math.sin(t*5.7+(dx>0?1.1:-.9));
   const sx=Math.max(0,Math.min(w-1.001,x-sway*weight+dy*roll*hw)),sy=Math.max(0,Math.min(h-1.001,y-nod*hw-dx*roll*hw-breath*lower*weight-gesture));
   const ix=Math.floor(sx),iy=Math.floor(sy),fx=sx-ix,fy=sy-iy,i=(iy*w+ix)*3,o=(y*w+x)*3;
   for(let c=0;c<3;c++)dst[o+c]=Math.round((src[i+c]*(1-fx)+src[i+3+c]*fx)*(1-fy)+(src[i+w*3+c]*(1-fx)+src[i+w*3+3+c]*fx)*fy);
  }
 }return dst;
}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
function eyesAt(data,w,h,f){
 if(!f)return [];
 const x0=Math.floor(f.x+f.w*.12),x1=Math.ceil(f.x+f.w*.88),y0=Math.floor(f.y+f.h*.18),y1=Math.ceil(f.y+f.h*.52),seen=new Uint8Array(w*h),out=[];
 const dark=i=>Math.max(data[i*3],data[i*3+1],data[i*3+2])<105;
 for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
  const i=y*w+x;if(seen[i]||!dark(i))continue;const q=[i];let minX=x,maxX=x,minY=y,maxY=y;seen[i]=1;
  for(let k=0;k<q.length;k++){const p=q[k],px=p%w,py=Math.floor(p/w);minX=Math.min(minX,px);maxX=Math.max(maxX,px);minY=Math.min(minY,py);maxY=Math.max(maxY,py);for(const a of [px>x0?p-1:-1,px+1<x1?p+1:-1,py>y0?p-w:-1,py+1<y1?p+w:-1])if(a>=0&&!seen[a]&&dark(a)){seen[a]=1;q.push(a)}}
  const ew=maxX-minX+1,eh=maxY-minY+1;if(ew>=2&&eh>=3&&ew<=f.w*.18&&eh<=f.h*.24&&q.length>=5&&q.length>=ew*eh*.28&&minX>x0&&maxX<x1-1&&minY>y0&&maxY<y1-1)out.push({x:(minX+maxX)/2,y:(minY+maxY)/2,w:ew,h:eh,area:q.length});
 }
 let best=[],score=Infinity;for(const a of out)for(const b of out){if(b.x-a.x<f.w*.18||b.x-a.x>f.w*.65||Math.abs(a.y-b.y)>f.h*.08)continue;const ratio=a.area/b.area;if(ratio<.35||ratio>2.85)continue;const z=Math.abs(a.y-b.y)/f.h+Math.abs(Math.log(ratio))*.12+Math.abs((a.x+b.x)/2-f.x-f.w/2)/f.w;if(z<score){best=[a,b];score=z}}return best;
}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const source=String(args["--source"]||"");
const pilotKey="couple-lottery-motion-v3-01";
const turns=[{start:0,end:2.16,speaker:0},{start:2.16,end:4.28,speaker:1},{start:4.28,end:7.12,speaker:0}];
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
if(args["--self-test"]){const w=240,h=320,p=new Uint8Array(w*h*3).fill(65);for(const cx of [60,180]){for(let y=36;y<113;y++)for(let x=cx-33;x<cx+33;x++)p.set([240,220,190],(y*w+x)*3);for(let y=86;y<90;y++)for(let x=cx-8;x<cx+8;x++)p.set([20,20,20],(y*w+x)*3);}const a=locateMouth(p,w,h,0),b=locateMouth(p,w,h,1);if(a.x>=w/2||b.x<w/2||speakerAt(3)!==1||speakerAt(5)!==0||speakerAt(7.5)!==-1)throw Error("Couple test failed");const f=warp(p,w,h,a.face,a,.3,.4,.5,0);if(!f.some((v,i)=>v!==p[i]))throw Error("Motion test failed");console.log("Couple self-test passed");process.exit(0);}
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
function mouthOverlay(m,skin,shape,eyes=[],blink=0,nextShape=shape,blend=0){
 const x=m.x,y=m.y,rx=m.w/2,ry=m.h/2;
 const dims={A:[1,.15],B:[1,.55],C:[1.2,1.25],D:[1.15,1.9],E:[.78,1.45],F:[.52,1.3],G:[1,.65],H:[1.05,1.15],X:[1,.15]};
 const current=dims[shape]||dims.X,next=dims[nextShape]||dims.X;const sx=current[0]*(1-blend)+next[0]*blend,sy=current[1]*(1-blend)+next[1]*blend,a=rx*sx,b=Math.max(1.1,ry*sy);
 const teeth=["B","G","H"].includes(shape)?'<ellipse cx="'+x+'" cy="'+(y-b*.28)+'" rx="'+(a*.74)+'" ry="'+Math.max(.7,b*.32)+'" fill="#fff7e9"/>':"";
 const lids=blink>.05?eyes.map(e=>'<ellipse cx="'+e.x+'" cy="'+e.y+'" rx="'+(e.w*.72)+'" ry="'+(e.h*.72)+'" fill="'+skin+'"/><ellipse cx="'+e.x+'" cy="'+e.y+'" rx="'+(e.w*.5)+'" ry="'+Math.max(.8,e.h*.5*(1-blink))+'" fill="#252021"/>').join(""):"";
 return Buffer.from('<svg width="'+W+'" height="'+H+'" xmlns="http://www.w3.org/2000/svg"><ellipse cx="'+x+'" cy="'+y+'" rx="'+(rx*1.65)+'" ry="'+(ry*2.4)+'" fill="'+skin+'"/><ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="#252021"/>'+teeth+lids+'</svg>');
}
try{
 console.log("Leyendo imagen y voz originales...");
 const img=await getRef("ltx-test-f7f7e58e-6fae-4d0e-ab3f-b55cbfdd5704.jpg",5_000_000),audio=await getRef("dialogue.mp3",5_000_000);
 await writeFile(file("voice.mp3"),audio);
 const duration=Number(run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",file("voice.mp3")]).toString().trim());
 if(!Number.isFinite(duration)||duration<6.8||duration>15)throw Error("Unsupported audio duration");
 const base=await sharp(img).rotate().resize(W,H,{fit:"contain",background:"#f2e9de"}).flatten({background:"#f2e9de"}).removeAlpha().toColourspace("srgb").raw().toBuffer();
 const actors=[0,1].map(side=>{
  const m=locateMouth(base,W,H,side);
  if(m.x-m.w<0||m.x+m.w>W||m.y-m.h*2<0||m.y+m.h*2>H||m.w>W*.3||m.h>H*.1)throw Error("Unsafe mouth geometry");
  const skinSamples=[];
  for(let y=Math.max(0,Math.floor(m.y-m.h*2));y<Math.min(H,Math.ceil(m.y+m.h*2));y++)for(let x=Math.max(0,Math.floor(m.x-m.w*1.6));x<Math.min(W,Math.ceil(m.x+m.w*1.6));x++){const i=(y*W+x)*3,r=base[i],g=base[i+1],b=base[i+2];if(r>174&&g>137&&b>100)skinSamples.push([r,g,b])}
  if(skinSamples.length<8)throw Error("No reliable skin sample");
  const rgb=[0,1,2].map(i=>skinSamples.map(s=>s[i]).sort((a,b)=>a-b)[Math.floor(skinSamples.length/2)]);
  return {m,skin:"rgb("+rgb.join(",")+")",eyes:eyesAt(base,W,H,m.face),energy:0,accent:0};
 });
 if(actors[1].m.x-actors[0].m.x<W*.12)throw Error("Actor faces overlap");
 console.log("Actores detectados:",JSON.stringify(actors.map(a=>({mouth:{x:a.m.x/W,y:a.m.y/H},eyes:a.eyes.length}))));
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 const raw={width:W,height:H,channels:3};
 const pcm=run("ffmpeg",["-v","error","-i",file("voice.mp3"),"-f","s16le","-ac","1","-ar","16000","pipe:1"]);
 const audioSamples=new Int16Array(Math.floor(pcm.length/2));for(let i=0;i<audioSamples.length;i++)audioSamples[i]=pcm.readInt16LE(i*2);
 async function renderFrame(t){
  const current=speakerAt(t),e=energyAt(audioSamples,t);
  const cue=cues.find(c=>t>=c.start&&t<c.end),shape=cue?.value||"X",next=cue&&speakerAt(cue.end+.001)===current?shapeAt(cues,cue.end+.001):"X",blend=cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;
  const overlays=actors.map((a,k)=>{
   const target=k===current?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);
   const blink=blinkAt(t+(k===1?.68:0),duration);
   return {input:mouthOverlay(a.m,a.skin,k===current?shape:"X",a.eyes,blink,k===current?next:"X",k===current?blend:0)};
  });
  let frame=await sharp(base,{raw}).composite(overlays).removeAlpha().raw().toBuffer();
  for(let k=0;k<2;k++){const a=actors[k];frame=warp(frame,W,H,a.m.face,a.m,t+k*.43,a.energy,a.accent+(current!==k&&current>=0?.06:0),k);}
  return frame;
 }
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
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:"La loteria - VMV Lip Sync 3.0 (pareja en sofa)",p_caption:"Prueba interna de pareja: imagen original, dialogo original, dos bocas y movimientos independientes. Requiere revision humana.",p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-motion-v3",pilotKey,motionMode:"two-actor-audio-driven-2d-warp",eyeCount:actors.map(a=>a.eyes.length),category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,actorMouths:actors.map(a=>a.m),voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
