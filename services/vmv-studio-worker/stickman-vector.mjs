// Server-side 2D vector motion. No still-image generation or external video provider.
// Inspired by the existing Stickman Lab and the archived audiovisual reference.
import sharp from "sharp";
import {spawn} from "node:child_process";
import {once} from "node:events";
export const WIDTH=720,HEIGHT=1280,FPS=30;
const TAU=2*Math.PI,ink="#263a40",cream="#faf7ec";
const palettes={teal:"#409e92",orange:"#e4ae65",red:"#d87568",blue:"#789aaa",gray:"#8b999b",yellow:"#f1cd73"};
const backgrounds=["city","forest","soil","room","factory","space","plain"];
const kinds=["human","ant","car","plant","bird","dog","building","seed","money","rocket","sun","earth","bug","bulb","bowl","smoke","circuit","river"];
const actions=["idle","walk","wave","point","carry","drive","fly","grow","fade","rise","fall","react","run","kneel","appear"];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const ease=n=>{n=clamp(n,0,1);return n*n*(3-2*n);};
const fmt=n=>Number(n.toFixed(3));
const line=(pts,c=ink,w=7)=>'<polyline points="'+pts.map(p=>p.map(fmt).join(",")).join(" ")+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const ell=(x,y,rx,ry,c,stroke="none",sw=0)=>'<ellipse cx="'+fmt(x)+'" cy="'+fmt(y)+'" rx="'+fmt(rx)+'" ry="'+fmt(ry)+'" fill="'+c+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const rect=(x,y,w,h,c,r=0)=>'<rect x="'+fmt(x)+'" y="'+fmt(y)+'" width="'+fmt(w)+'" height="'+fmt(h)+'" rx="'+r+'" fill="'+c+'"/>';
const wrap=(x,y,s,flip,opacity,body)=>'<g opacity="'+fmt(opacity)+'" transform="translate('+fmt(x)+' '+fmt(y)+') scale('+fmt(s*flip)+' '+fmt(s)+')">'+body+'</g>';
function number(v,min,max,fallback){if(v===undefined)return fallback;if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Invalid vector coordinate");return v;}
export function validateVectorScene(raw){
 if(!raw||!backgrounds.includes(raw.background)||!Array.isArray(raw.actors)||raw.actors.length<1||raw.actors.length>28)throw Error("Invalid vector scene");
 const actors=raw.actors.map(a=>{
  if(!a||!kinds.includes(a.kind)||!actions.includes(a.action||"idle")||(a.then!==undefined&&!actions.includes(a.then))||!Object.hasOwn(palettes,a.color||"teal"))throw Error("Invalid vector actor");
  const x=number(a.x,-250,970,360),y=number(a.y,-250,1500,760);
  return {kind:a.kind,action:a.action||"idle",color:a.color||"teal",x,y,toX:number(a.toX,-250,970,x),toY:number(a.toY,-250,1500,y),scale:number(a.scale,.08,3,1),start:number(a.start,0,1,0),end:number(a.end,0,1,1),phase:number(a.phase,0,10,0),flip:a.flip===true,...(a.then?{then:a.then,changeAt:number(a.changeAt,.1,.95,.5)}:{})};
 }).map(a=>{if(a.end<=a.start)throw Error("Invalid actor interval");return a;});
 if(raw.pace!==undefined&&!["dynamic","fixed"].includes(raw.pace))throw Error("Invalid vector pace");
 if(raw.shots!==undefined&&(!Array.isArray(raw.shots)||raw.shots.length<1||raw.shots.length>8||raw.shots.some(i=>!Number.isInteger(i)||i< -1||i>=actors.length)))throw Error("Invalid vector shot focus");
 return {background:raw.background,actors,...(raw.pace?{pace:raw.pace}:{}),...(raw.shots?{shots:raw.shots}: {})};
}
export function humanPose(t,action="walk"){
 const walking=action==="walk"||action==="run",running=action==="run";
 const p=t*TAU*(running?2.6:1.65),s=walking?Math.sin(p)*(running?1.25:1):0;
 const l=walking?Math.max(0,Math.cos(p))*(running?32:20):0,r=walking?Math.max(0,-Math.cos(p))*(running?32:20):0;
 const wave=Math.sin(t*TAU*1.8);
 if(action==="kneel")return {bob:32,legs:[[[0,-88],[-45,-35],[-12,-32]],[[0,-88],[39,-48],[55,-32]]],arms:[[[0,-148],[-32,-114],[-46,-78]],[[0,-148],[40,-115],[68,-75]]]};
 if(action==="react")return {bob:Math.sin(t*TAU*2)*3,legs:[[[0,-88],[-25,-45],[-36,0]],[[0,-88],[25,-45],[36,0]]],arms:[[[0,-148],[-55,-174],[-65,-224+wave*6]],[[0,-148],[55,-174],[65,-224-wave*6]]]};
 return {bob:walking?-Math.abs(s)*4:0,
 legs:[[[0,-88],[-22+s*28,-45-l],[-20+s*54,-l]],[[0,-88],[22-s*28,-45-r],[20-s*54,-r]]],
 arms:[[[0,-148],[-35-s*20,-117],[-50-s*25,-92]],action==="wave"?[[0,-148],[41,-175],[64+wave*14,-220+wave*8]]:action==="point"?[[0,-148],[39,-135+wave*3],[91,-135+wave*7]]:action==="carry"?[[0,-148],[33,-132],[55,-152]]:[[0,-148],[35+s*20,-117],[50+s*25,-92]]]};
}
export function antPose(t){return Array.from({length:6},(_,i)=>Math.sin(t*TAU*3+(i%2)*Math.PI+(i>=3?Math.PI:0)));}
function human(t,action,color){
 const p=humanPose(t,action);
 let a=ell(0,3,47,7,"#263a4035")+'<g transform="translate(0 '+fmt(p.bob)+')">';
 for(const leg of p.legs){a+=line(leg,ink,8);const [x,y]=leg.at(-1);a+=line([[x-5,y],[x+12,y]],ink,8);}
 for(const arm of p.arms){a+=line(arm,ink,7);const [x,y]=arm.at(-1);a+=ell(x,y,6,6,cream,ink,2);}
 a+='<rect x="-22" y="-156" width="44" height="76" rx="18" fill="'+color+'" stroke="'+ink+'" stroke-width="4"/>';
 a+=ell(0,-204,46,46,cream,ink,5);
 const blink=Math.sin(t*1.4)>.994;
 a+=ell(-16,-211,4.5,blink?1:7,ink)+ell(16,-211,4.5,blink?1:7,ink);
 if(action==="react"){a+=ell(0,-187,9,12,ink)+line([[-24,-228],[-8,-233]],ink,3)+line([[8,-233],[24,-228]],ink,3);}
 else a+='<path d="M-14 -192 Q0 -177 14 -192" fill="none" stroke="'+ink+'" stroke-width="4" stroke-linecap="round"/>';
 return a+"</g>";
}
function ant(t,action){
 const p=antPose(t);let a="";
 for(let i=0;i<6;i++){const side=i<3?-1:1,j=i%3,b=-15+j*16,k=action==="idle"?0:p[i];a+=line([[b,0],[b+k*9,side*17],[b+k*17+(j-1)*11,side*31]],ink,3.5);}
 a+=ell(-25,0,19,14,ink)+ell(0,0,13,10,ink)+ell(21,0,13,12,ink)+line([[28,-5],[40,-20],[48,-25]],ink,3)+line([[28,5],[40,20],[48,25]],ink,3);
 if(action==="carry")a+='<ellipse cx="38" cy="-17" rx="15" ry="8" transform="rotate(-28 38 -17)" fill="#c4a04d"/>';
 return a;
}
function car(t,color){let a='<path d="M-90 0 L-83 -34 -47 -43 -18 -76 48 -76 78 -43 105 -32 105 0Z" fill="'+color+'" stroke="'+ink+'" stroke-width="4" stroke-linejoin="round"/><path d="M-32 -43 L-12 -66 43 -66 64 -43Z" fill="#d9e9df" stroke="'+ink+'" stroke-width="3"/>';
 for(const x of [-58,72]){a+=ell(x,0,20,20,ink)+ell(x,0,11,11,"#c9d9d7");const z=t*9;a+=line([[x+Math.cos(z)*9,Math.sin(z)*9],[x-Math.cos(z)*9,-Math.sin(z)*9]],ink,3);}return a;}
function plant(t){const sway=Math.sin(t*2)*8;return line([[0,0],[sway*.3,-50],[sway,-110]],"#4f7950",7)+ell(-24+sway*.5,-64,28,13,"#5d9766")+ell(24+sway*.8,-91,28,13,"#75a56e");}
function bird(t){const f=Math.sin(t*TAU*2.2)*35;return ell(0,0,24,12,ink)+line([[-4,0],[-25,-18+f],[-53,-9+f]],ink,5)+line([[4,0],[25,-18+f],[53,-9+f]],ink,5);}
function dog(t,action){const w=Math.sin(t*8)*13,g=action==="walk"||action==="run"?Math.sin(t*TAU*2.3)*17:0;return ell(0,-36,40,23,"#b58b62",ink,3)+ell(35,-56,23,22,"#c59d73",ink,3)+ell(45,-60,3,3,ink)+line([[-27,-32],[-30+g,0]],ink,7)+line([[23,-32],[25-g,0]],ink,7)+line([[-39,-42],[-60,-58+w]],ink,6);}
function building(color){let a=rect(-40,-180,80,180,color,3);for(let i=0;i<5;i++)for(let j=0;j<3;j++)a+=rect(-28+j*20,-168+i*32,10,16,"#cbd5d3",1);return a;}
function rocket(t){return '<path d="M-22 0 L-20 -83 Q0 -125 20 -83 L22 0Z" fill="#eef2ed" stroke="'+ink+'" stroke-width="4"/>'+ell(0,-65,10,12,"#76a8b6",ink,2)+'<path d="M-13 0 L0 '+fmt(38+Math.sin(t*18)*12)+' L13 0Z" fill="#e9ab58"/>';}
function earth(t){let a=ell(0,0,81,81,"#6dabbc",ink,4);a+='<g transform="rotate('+fmt(t*12)+')"><path d="M-56 -20 Q-43 -68 -4 -55 L20 -20 -3 5 -35 13Z M10 28 L51 7 58 39 26 63Z" fill="#7baa78"/></g>';return a;}
function back(scene,t){
 let a="";
 if(scene==="city"||scene==="factory"){a=rect(0,0,720,1280,"#c3d6c8");for(let i=0;i<10;i++){const x=i*80-20,h=130+(i*91)%260;a+=rect(x,580-h,66,h,i%2?"#78939a":"#69848d");for(let j=0;j<Math.floor(h/32);j++)for(let k=0;k<3;k++)a+=rect(x+9+k*18,594-h+j*31,9,15,"#b4c6c7",1);}a+=rect(0,580,720,700,"#657e84")+rect(0,580,720,28,"#e0e2d4");for(let i=0;i<7;i++)a+=rect(i*115-15,820,62,5,"#e9dfad",2);}
 else if(scene==="soil"){a=rect(0,0,720,1280,"#dcc5a3")+rect(0,0,720,340,"#c4d9c4")+rect(0,320,720,25,"#8ca76d");for(let i=0;i<18;i++)a+=ell((i*131+23)%720,380+(i*173)%830,5+i%4,3,"#b49b79");a+='<path d="M130 340 Q100 450 200 500 T270 740 M200 500 Q360 470 460 610 T550 890" stroke="#ad9173" stroke-width="26" fill="none" stroke-linecap="round"/>';}
 else if(scene==="forest"){a=rect(0,0,720,1280,"#d7e3cf")+rect(0,650,720,630,"#b7c9a0");for(let i=0;i<5;i++){const x=45+i*160;a+=rect(x,300,24,380,"#9caa89",8)+ell(x+12,280,86,130,"#a0bd98");}}
 else if(scene==="room"){a=rect(0,0,720,1280,"#e4dfd0")+rect(0,820,720,460,"#b7b1a1")+rect(120,190,480,400,"#758e97",8)+line([[360,190],[360,590]],cream,10)+line([[120,390],[600,390]],cream,10);}
 else if(scene==="space"){a=rect(0,0,720,1280,"#344c60");for(let i=0;i<35;i++)a+=ell((i*139)%720,(i*97)%1280,1+i%3,1+i%3,"#edf1e7");}
 else a=rect(0,0,720,1280,"#e7e5d7");
 return a;
}
function actor(a,t,p){
 const action=a.then&&p>=a.changeAt?a.then:a.action;
 const u=ease((p-a.start)/(a.end-a.start)),x=a.x+(a.toX-a.x)*u,y=a.y+(a.toY-a.y)*u,local=t+a.phase,color=palettes[a.color];
 let s=a.scale,alpha=1,b="";
 if(a.action==="grow")s*=Math.max(.02,u);
 if(a.action==="fade")alpha=1-u;
 if(a.action==="appear")alpha=u;
 switch(a.kind){
 case "human":b=human(local,action,color);break;
 case "ant":b=ant(local,action);break;
 case "car":b=car(a.action==="drive"?local:0,color);break;
 case "plant":b=plant(local);break;
 case "bird":b=bird(local);break;
 case "dog":b=dog(local,action);break;
 case "building":b=building(color);break;
 case "rocket":b=rocket(local);break;
 case "earth":b=earth(local);break;
 case "money":b=rect(-25,-11,50,22,"#89bb8e",3)+ell(0,0,9,8,"#c5dfad");break;
 case "seed":b=ell(0,0,17,9,"#c4a04d");break;
 case "sun":b=ell(0,0,68,68,"#f2cc79");break;
 case "bug":b=ell(0,0,20,28,color,ink,3)+ell(0,-28,12,12,ink)+line([[0,-26],[0,26]],ink,3);for(let i=0;i<3;i++){const z=-17+i*17,k=Math.sin(local*TAU*3+i)*8;b+=line([[-10,z],[-28,z+k]],ink,3)+line([[10,z],[28,z-k]],ink,3);}break;
 case "bulb":b=ell(0,-35,38,42,action==="fade"?"#a5ada8":"#ffe49a",ink,4)+rect(-17,0,34,22,ink,4);if(action!=="fade")for(let i=0;i<8;i++){const k=i*TAU/8;b+=line([[52*Math.cos(k),-35+52*Math.sin(k)],[65*Math.cos(k),-35+65*Math.sin(k)]],"#dbad58",4);}break;
 case "bowl":b='<path d="M-48 0 Q-40 35 0 35 Q40 35 48 0Z" fill="'+color+'" stroke="'+ink+'" stroke-width="4"/>'+ell(0,0,48,12,"#c2c8c2",ink,3);break;
 case "smoke":for(let i=0;i<5;i++){const v=((local*.5+i*.2)%1);b+=ell(Math.sin(v*7+i)*25,-v*145,17+v*20,16+v*19,"#687b7e"+Math.round((1-v)*150).toString(16).padStart(2,"0"));}break;
 case "circuit":b=rect(-65,-65,130,130,ink,12)+rect(-42,-42,84,84,"#9bd1b6",8);for(let i=0;i<5;i++){const z=-46+i*23;b+=line([[-88,z],[-65,z]],ink,5)+line([[65,z],[88,z]],ink,5);}b+=ell(0,0,15+3*Math.sin(local*7),15+3*Math.sin(local*7),"#f1cd73");break;
 case "river":b='<path d="M-160 15 Q-80 -28 0 0 T160 -15 L160 70 Q80 90 0 65 T-160 90Z" fill="#78b1bf"/>';for(let i=0;i<4;i++)b+=line([[-130+i*70,25+Math.sin(local*2+i)*5],[-95+i*70,25+Math.sin(local*2+i)*5]],"#e5efe7",3);break;
 }
 return wrap(x,y,s,a.flip?-1:1,alpha,b);
}
// Hard cuts between deliberate wide, medium and detail framings. Camera follows real animated actors.
export function shotPlan(scene,seconds){
 if(scene.pace!=="dynamic")return [{start:0,end:seconds,focus:-1}];
 const count=Math.max(1,Math.ceil(seconds/2.8));
 const choices=scene.shots||[-1,...scene.actors.map((_,i)=>i)];
 return Array.from({length:count},(_,i)=>({start:seconds*i/count,end:seconds*(i+1)/count,focus:choices[i%choices.length]}));
}
export function cameraFrame(scene,t,seconds){
 if(scene.pace!=="dynamic")return [0,0,720,1280];
 const plan=shotPlan(scene,seconds),i=Math.min(plan.length-1,Math.max(0,Math.floor(t/seconds*plan.length))),shot=plan[i];
 const q=clamp((t-shot.start)/(shot.end-shot.start),0,1),p=clamp(t/seconds,0,1);
 const a=scene.actors[shot.focus];
 let z=1.02+.045*ease(q),cx=360,cy=610;
 if(a){
  const u=ease((p-a.start)/(a.end-a.start));
  cx=a.x+(a.toX-a.x)*u;
  cy=a.y+(a.toY-a.y)*u-(a.kind==="human"?126:a.kind==="plant"?55:a.kind==="building"?90:0)*a.scale;
  z=(i%2===0?1.35:1.55)+.10*ease(q);
  if(a.kind==="human")z=Math.min(z,2.7/a.scale);
  z=Math.max(1.05,z);
 }
 const w=720/z,h=1280/z;
 return [clamp(cx-w/2,0,720-w),clamp(cy-h*.48,0,1280-h),w,h].map(fmt);
}
export function frameSVG(scene,t,seconds){
 if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(t))throw Error("Invalid frame timing");
 const p=clamp(t/seconds,0,1);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="'+cameraFrame(scene,t,seconds).join(" ")+'">'+back(scene.background,t)+scene.actors.map(a=>actor(a,t,p)).join("")+"</svg>";
}
export async function renderVectorClip(scene,seconds,file){
 const spec=validateVectorScene(scene);
 return renderSVGClip(t=>frameSVG(spec,t,seconds),seconds,file);
}
export async function renderSVGClip(frame,seconds,file,{width=720,height=1280}={}){
 if(![[720,1280],[1080,1920]].some(([w,h])=>w===width&&h===height))throw Error("Invalid vector dimensions");
 if(!Number.isFinite(seconds)||seconds<.25||seconds>150)throw Error("Invalid clip duration");
 const frames=Math.max(1,Math.round(seconds*FPS));
 const proc=spawn("ffmpeg",["-y","-loglevel","error","-threads","1","-f","rawvideo","-pixel_format","rgb24","-video_size",width+"x"+height,"-framerate",String(FPS),"-i","pipe:0","-an","-c:v","libx264","-threads","1","-preset",width===1080?"veryfast":"ultrafast","-crf",width===1080?"17":"20","-pix_fmt","yuv420p","-movflags","+faststart",file],{stdio:["pipe","ignore","pipe"]});
 let stderr="",inputError=null;
 proc.stderr.on("data",b=>stderr=(stderr+b.toString()).slice(-1200));
 proc.stdin.on("error",e=>{inputError=e;});
 const completion=once(proc,"close");completion.catch(()=>{});
 const timeout=setTimeout(()=>proc.kill("SIGKILL"),300000);
 try{
  for(let i=0;i<frames;i++){
   if(inputError||proc.exitCode!==null||proc.signalCode!==null)throw Error("Vector encoder terminated");
   const bytes=await sharp(Buffer.from(frame(i/FPS))).removeAlpha().raw().toBuffer();
   if(bytes.length!==width*height*3)throw Error("Invalid frame buffer");
   if(!proc.stdin.write(bytes))await Promise.race([once(proc.stdin,"drain"),completion.then(()=>{throw Error("Encoder closed");})]);
  }
  proc.stdin.end();const [code]=await completion;if(code!==0)throw Error("Vector encoder failed: "+stderr);
 }catch(e){proc.kill("SIGKILL");throw e;}finally{clearTimeout(timeout);}
 return {frames,fps:FPS};
}
export const DEMO={background:"city",actors:[
 {kind:"human",action:"wave",x:100,y:658,scale:.45,color:"orange"},
 {kind:"human",action:"walk",x:260,y:658,toX:560,scale:.48},
 {kind:"human",action:"wave",x:630,y:658,scale:.48,color:"red"},
 {kind:"car",action:"drive",x:-130,y:735,toX:960,color:"yellow"},
 {kind:"human",action:"walk",x:100,y:980,toX:490,scale:1.15,end:.6},
 {kind:"ant",action:"carry",x:70,y:1040,toX:640,scale:.75},
 {kind:"ant",action:"walk",x:0,y:1100,toX:600,scale:.65,phase:.3}
]};
