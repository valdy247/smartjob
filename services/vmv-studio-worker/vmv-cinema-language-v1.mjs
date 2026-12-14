import {SPATIAL_RIGS,SPATIAL_MOVES,spatialSvg} from "./vmv-spatial-stage-v5.mjs";
// Declarative VMV Cinema Language v1. No executable code, markup or remote assets from the model.
import {ink,ivory,mint,blue,gold,red,green,n,many,rect,ellipse,path,group,paper,svg,earth,moon,person,camera,smooth,zoom,curve,samplePath,mix} from "./vmv-overnight-art.mjs";
import {ENVIRONMENTS,HERO_ASSETS,environment,hero} from "./vmv-cinematic-environments-v3.mjs";
const color=c=>typeof c==="string"&&/^#[0-9a-fA-F]{6}$/.test(c);
const number=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
const fail=m=>{throw Error("Cinema schema: "+m)};
const assetNames=["person","earth","moon","sun","drop","pipe","toilet","glass","tank","filter","pump","house","tree","truck","bus","bulb","factory","bacterium","fish","clock","coin","heart","mountain","cloud","building","arrow","spark","grain","dinosaur"];
const shapes=["rect","ellipse","line","path",...assetNames,...HERO_ASSETS];
export const guide="VMV Cinema JSON v1: {scenes:[{from:0,to:2,bg:'#dcece0',ground:'#a5c5a0' or null,groundY:700,camera:[[x,y,zoom],[x,y,zoom],[x,y,zoom]],objects:[{type:'person' or asset name or rect/ellipse/line/path,x:270,y:450,w:100,h:100,fill:'#rrggbb',stroke:'#rrggbb',angle:0,dx:0,dy:0,turn:0,pulse:0,start:0,end:1,depth:0,repeat:1,gapX:0,gapY:0,d:'M0 0 L100 100'}]}]}. from inclusive/to exclusive are numbered narration chunks. Each scene covers 1–3 chunks; exactly contiguous coverage. 6–20 scenes. World coordinates x/y -1800..2400, visible camera anchor 270,440 on 540x960 portrait. Start zoom 1.2–2.8 near main object, reveal progressively; use curving camera routes, vary directions and angles. Ground optional. Objects are layered back to front, dimensions w/h for primitives; asset w is scale width (default 100). dx/dy movement during scene, turn degrees, pulse fractional scale, start/end visibility interval, depth 0..1 small parallax, repeat 1..16 with gap offsets. d only numeric SVG path coordinates relative to object, no tags. Use many layered elements and physical action, not a row of icons; no text. Assets: "+assetNames.join(", ")+". All fields except type,x,y,fill optional on object. Camera keyframes 3–6. At least 4 objects per scene and visible main subject. Use real environments, colored outlines and foreground/background layers. Avoid showing future action before narration; no words or captions in artwork.";
export function chunks(script){const w=script.trim().split(/\s+/),out=[];let a=[];for(const token of w){a.push(token);if(a.length>=9&&(/[.!?;:,…]$/.test(token)||a.length>=13)){out.push(a.join(" "));a=[]}}if(a.length){if(a.length<4&&out.length)out[out.length-1]+=" "+a.join(" ");else out.push(a.join(" "))}return out}
function checkObject(o){
 if(!o||typeof o!=="object"||!shapes.includes(o.type)||!number(o.x,-1800,2400)||!number(o.y,-1800,2400)||!color(o.fill))fail("invalid object");
 for(const [key,a,b] of [["w",1,1800],["h",1,1800],["angle",-360,360],["dx",-1600,1600],["dy",-1600,1600],["turn",-1080,1080],["pulse",0,.45],["start",0,1],["end",0,1],["depth",0,1],["repeat",1,16],["gapX",-400,400],["gapY",-400,400]])if(o[key]!==undefined&&!number(o[key],a,b))fail("object "+key);
 if(o.repeat!==undefined&&!Number.isInteger(o.repeat))fail("repeat integer");
 if((o.start??0)>=(o.end??1))fail("object visibility");
 if(o.stroke!==undefined&&!color(o.stroke))fail("stroke");
 if(o.type==="path"){if(typeof o.d!=="string"||o.d.length>900||!/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(o.d)||!/^M/i.test(o.d))fail("path");if((o.d.match(/[+-]?(?:\d+\.?\d*|\.\d+)/g)||[]).some(v=>Math.abs(Number(v))>3000))fail("path extent")}
 return o;
}
export function validateScene(s){
 if(!s||typeof s!=="object")fail("scene");
 if(s.spatialRig!==undefined&&(!SPATIAL_RIGS.includes(s.spatialRig)||!SPATIAL_MOVES.includes(s.spatialMove)))fail("spatial stage");
 if(s.environment!==undefined&&!ENVIRONMENTS.includes(s.environment))fail("environment");
 if(!color(s.bg)||!(s.ground==null||color(s.ground))||(s.groundY!==undefined&&!number(s.groundY,-1000,2400)))fail("background");
 if(!Array.isArray(s.camera)||s.camera.length<3||s.camera.length>6||s.camera.some(p=>!Array.isArray(p)||p.length!==3||!number(p[0],-1500,2100)||!number(p[1],-1500,2100)||!number(p[2],.45,3.5)))fail("camera");
 if(!Array.isArray(s.objects)||s.objects.length<4||s.objects.length>48)fail("objects");
 s.objects.forEach(checkObject);
 if(s.objects.reduce((a,o)=>a+(o.repeat??1),0)>160)fail("object count");
 if(!s.spatialRig&&!s.objects.some(o=>Math.abs(o.dx??0)+Math.abs(o.dy??0)+Math.abs(o.turn??0)+Math.abs(o.pulse??0)>0||["person","earth","pump","bacterium","clock","human_chain","human_signal","pipe_cutaway","water_tank","digester","water_filter","power_station","tap","planet_chain"].includes(o.type)))fail("no animated object");
 return s;
}
export function validatePlan(plan,script){
 let words=chunks(script),ss=plan?.scenes;if(!Array.isArray(ss)||ss.length<6||ss.length>24)fail("scene count");
 let next=0;for(const s of ss){
 if(!s||s.from!==next||!Number.isInteger(s.to)||s.to<=next||s.to>words.length||s.to-next>3)fail("narration coverage");next=s.to;
 validateScene(s);
 }
 if(next!==words.length)fail("missing narration");return plan;
}
function icon(type,t,fill){
 const S=ink,L="#e5e7d5",B="#83bcc6",G="#96b9a0",Y="#efd38a",M="#a9b7b5";
 switch(type){
 case "person":return person(0,30,.29,t*4,1,true);
 case "earth":return earth(0,0,.26,t*15);
 case "moon":return moon(0,0,.46);
 case "sun":return many(12,i=>group(0,0,1,path("M0 -51 V-67","none",Y,4),i*30))+ellipse(0,0,47,47,fill,S,2);
 case "drop":return path("M0 -52 C-9 -29 -45 4 -40 24 C-35 65 35 65 40 24 C45 4 9 -29 0 -52Z",fill,S,2)+path("M-23 5 Q-31 24 -15 36","none","#d9f4eb",5);
 case "pipe":return path("M-65 0 H65","none",S,29)+path("M-65 0 H65","none",fill,22)+path("M-63 -6 H63","none",L,3)+rect(-68,-17,11,34,M,2,S,2)+rect(57,-17,11,34,M,2,S,2);
 case "toilet":return rect(-48,-45,43,47,L,4,S,2)+ellipse(11,3,47,21,"#eaf1e8",S,3)+ellipse(13,3,35,12,B,S,1)+path("M-35 5 Q-28 35 -7 37 L-10 54 H35 L25 35 Q51 18 57 5Z",L,S,2)+rect(-41,-38,13,5,M,2);
 case "glass":return path("M-35 -45 L-25 45 H25 L35 -45Z","#e3ede4",S,2)+path("M-30 -15 L-24 42 H24 L30 -15Z",fill,"none")+ellipse(0,-15,29,6,B)+path("M-25 -33 L-18 25","none","#f5f7e9",4);
 case "tank":return rect(-58,-31,116,75,fill,9,S,2)+ellipse(0,-31,58,18,L,S,2)+ellipse(0,-27,49,12,B,S,1)+path("M-43 8 Q0 22 43 8","none",B,4)+rect(-10,44,20,10,M,2,S,1);
 case "filter":return rect(-40,-54,80,108,fill,6,S,2)+many(8,i=>path("M-32 "+(-40+i*11)+" H32","none",i%2?S:L,3))+rect(-13,-65,26,11,M,2,S,2)+rect(-13,54,26,11,M,2,S,2);
 case "pump":return rect(-48,-39,96,78,fill,10,S,2)+ellipse(0,0,32,32,L,S,2)+group(0,0,1,many(6,i=>group(0,0,1,path("M-4 -27 L10 -27 L15 -7 H-5Z",B,S,1),i*60)),t*360)+ellipse(0,0,7,7,S)+rect(48,-14,21,28,M,3,S,2);
 case "house":return rect(-42,-12,84,62,fill,3,S,2)+path("M-52 -12 L0 -58 L52 -12Z","#b28476",S,2)+rect(-29,2,20,19,Y,2,S,1)+rect(10,2,20,19,Y,2,S,1)+rect(-8,27,16,23,G,2,S,1);
 case "tree":return rect(-6,4,12,49,"#9b886c",3,S,1)+ellipse(-17,-16,26,37,fill,S,1)+ellipse(17,-20,26,32,fill,S,1)+ellipse(0,-39,30,27,fill,S,1);
 case "truck":case "bus":return rect(-60,-34,100,62,fill,8,S,2)+path("M40 -26 H53 L69 -5 V28 H40Z",fill,S,2)+many(type==="bus"?5:2,i=>rect(-48+i*20,-24,14,19,B,2,S,1))+ellipse(-39,31,13,13,S)+ellipse(46,31,13,13,S)+ellipse(-39,31,5,5,M)+ellipse(46,31,5,5,M);
 case "bulb":return ellipse(0,-17,41,42,Y)+ellipse(0,-16,30,33,fill,S,2)+rect(-12,13,24,25,M,3,S,1)+path("M-8 -9 L0 4 8 -9 M-10 22 H10","none",S,2);
 case "factory":return rect(-61,-11,122,61,fill,3,S,2)+path("M-61 -11 L-28 -39 V-11 L12 -39 V-11 L47 -39 V-11Z",M,S,2)+rect(37,-61,19,50,"#a7b6ae",2,S,2)+many(4,i=>rect(-47+i*24,5,15,23,Y,2,S,1));
 case "bacterium":return group(0,0,1,ellipse(0,0,42,23,fill,S,2)+many(12,i=>ellipse(-27+i%4*18,-9+Math.floor(i/4)*9,3,3,L))+path("M39 0 Q65 "+n(20*Math.sin(t*8))+" 74 17","none",S,3),t*15);
 case "fish":return ellipse(-5,0,38,23,fill,S,2)+path("M26 0 L58 -28 V28Z",fill,S,2)+ellipse(-23,-6,4,4,S);
 case "clock":return ellipse(0,0,48,48,L,S,2)+many(12,i=>group(0,0,1,path("M0 -42 V-35","none",S,2),i*30))+group(0,0,1,path("M0 0 V-33","none",red,3),t*720)+group(0,0,1,path("M0 0 V-23","none",S,4),t*60);
 case "coin":return ellipse(0,0,43,35,fill,S,2)+ellipse(0,-3,34,27,"none","#b99754",3);
 case "heart":return path("M0 -27 C-42 -65 -67 -7 -35 22 L0 57 35 22 C67 -7 42 -65 0 -27Z",fill,S,2);
 case "mountain":return path("M-65 52 L-13 -55 10 -16 30 -38 70 52Z",fill,S,2)+path("M-13 -55 L-31 -17 -10 -25 8 -13Z",L,"none");
 case "cloud":return ellipse(-25,4,35,22,fill)+ellipse(0,-16,34,30,fill)+ellipse(31,5,32,23,fill)+rect(-25,4,56,23,fill);
 case "building":return rect(-39,-58,78,116,fill,3,S,2)+many(12,i=>rect(-28+i%3*20,-45+Math.floor(i/3)*22,12,14,Y,2));
 case "arrow":return path("M-45 -6 H13 V-23 L47 0 13 23 V6 H-45Z",fill,S,2);
 case "spark":return path("M0 -48 L10 -10 48 0 10 10 0 48 -10 10 -48 0 -10 -10Z",fill,"none");
 case "grain":return ellipse(0,0,19,39,fill,S,2)+path("M0 36 V-30","none",S,1);
 case "dinosaur":return path("M-60 20 Q-27 -17 5 -3 L23 -48 Q50 -68 58 -45 L45 -23 26 12 23 46 H9 L7 22 -15 22 -21 47 H-34 L-31 11Z",fill,S,2)+ellipse(43,-45,3,3,S);
 default:fail("asset");
 }}
function object(o,t,cam){let a=o.start??0,b=o.end??1;if(t<a||t>b)return "";let q=smooth((t-a)/(b-a)),w=o.w??100,h=o.h??w,stroke=o.stroke??ink,x=o.x+(o.dx??0)*q+(cam[0]-270)*(o.depth??0)*.12,y=o.y+(o.dy??0)*q+(cam[1]-440)*(o.depth??0)*.12,k=1+(o.pulse??0)*Math.sin(t*20),angle=(o.angle??0)+(o.turn??0)*q;let s;
 if(o.type==="rect")s=rect(-w/2,-h/2,w,h,o.fill,Math.min(12,w/8,h/8),stroke,2);
 else if(o.type==="ellipse")s=ellipse(0,0,w/2,h/2,o.fill,stroke,2);
 else if(o.type==="line")s=path("M"+n(-w/2)+" 0 H"+n(w/2),"none",o.fill,Math.min(h,35));
 else if(o.type==="path")s=path(o.d,o.fill,stroke,2);
 else {s=HERO_ASSETS.includes(o.type)?hero(o.type,t,o.fill):icon(o.type,t,o.fill);k*=w/100;}
 return many(o.repeat??1,i=>group(x+i*(o.gapX??0),y+i*(o.gapY??0),k,s,angle))}
export function renderScene(s,t){if(s.spatialRig)return spatialSvg(s.spatialRig,t,s.spatialMove);const q=smooth(t),route=curve(s.camera.map(p=>p.slice(0,2)),100),pos=samplePath(route,q).point,f=q*(s.camera.length-1),i=Math.min(s.camera.length-2,Math.floor(f)),z=zoom(s.camera[i][2],s.camera[i+1][2],f-i);let b=s.environment?"":paper(s.bg);if(!s.environment&&s.ground)b+=rect(-3000,s.groundY??700,7000,7000,s.ground);for(const o of s.objects)b+=object(o,t,pos);return svg((s.environment?environment(s.environment,s.bg,pos,t):"")+camera(b,pos[0],pos[1],z,[270,440]))}
export function compileCinema(plan,script){
 validatePlan(plan,script);let words=chunks(script),shots=[],map=new Map();
 for(let i=0;i<plan.scenes.length;i++){let s=plan.scenes[i],key="scene"+i;map.set(key,s);for(let j=s.from;j<s.to;j++)shots.push([key,words[j]])}
 return {plan:()=>shots,frame:(key,t)=>{const s=map.get(key);if(!s)fail("scene key");return renderScene(s,t)}};
}
if(process.argv.includes("--self-test")){
 const script=Array.from({length:65},()=> "palabra").join(" "),ww=chunks(script);const sc=ww.map((_,i)=>({from:i,to:i+1,bg:"#dcece0",ground:"#a5c5a0",camera:[[250,430,1.4],[300,450,1.6],[270,500,1.2]],objects:[{type:"drop",x:260,y:400,fill:"#82bcc6",dx:60},{type:"pipe",x:270,y:540,fill:"#a5b5ab",w:200},{type:"tank",x:400,y:600,fill:"#aabbbb"},{type:"person",x:210,y:460,fill:"#e3d4b6"}]})); // 65 words gives 5 chunks, use 78 instead
 const script2=Array.from({length:78},()=> "palabra").join(" ");sc.push({...sc[0],from:5,to:6});
 const m=compileCinema({scenes:sc},script2);if(m.plan().map(x=>x[1]).join(" ")!==script2||!m.frame("scene0",.5).includes("<svg"))throw Error("Cinema self-test");
 let rejected=false;try{validatePlan({scenes:sc.map((x,i)=>i?x:{...x,objects:[{type:"path",x:1,y:1,fill:"#ffffff",d:'<script>'},...x.objects.slice(1)]})},script2)}catch{rejected=true}if(!rejected)throw Error("Unsafe input accepted");
 console.log("Cinema Language validation passed");
}
