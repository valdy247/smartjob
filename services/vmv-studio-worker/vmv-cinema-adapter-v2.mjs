// Typed director adapter. The engine owns narration segmentation; AI only designs scene geometry.
import {chunks,compileCinema} from "./vmv-cinema-language-v1.mjs";
const ASSETS=["rect","ellipse","line","person","earth","moon","sun","drop","pipe","toilet","glass","tank","filter","pump","house","tree","truck","bus","bulb","factory","bacterium","fish","clock","coin","heart","mountain","cloud","building","arrow","spark","grain","dinosaur"];
const num={type:"number"},str={type:"string"};
const obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const nullable=type=>({type:[type,"null"]});
const point=obj({x:num,y:num,z:num});
const item=obj({type:{type:"string",enum:ASSETS},x:num,y:num,w:num,h:num,fill:str,stroke:nullable("string"),angle:num,dx:num,dy:num,turn:num,pulse:num,start:num,end:num,repeat:num,gapX:num,gapY:num,depth:num});
const scene=obj({bg:str,ground:nullable("string"),groundY:num,start:point,mid:point,end:point,objects:{type:"array",items:item,minItems:4,maxItems:30}});
export function beats(script){
 const w=chunks(script),count=Math.min(w.length,Math.max(6,Math.ceil(w.length/2)));
 return Array.from({length:count},(_,i)=>({key:"s"+i,from:Math.round(i*w.length/count),to:Math.round((i+1)*w.length/count),text:w.slice(Math.round(i*w.length/count),Math.round((i+1)*w.length/count)).join(" ")}));
}
export function schema(script){return obj(Object.fromEntries(beats(script).map(b=>[b.key,scene])))}
const clamp=(v,lo,hi,def)=>typeof v==="number"&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):def;
function color(v,fallback){if(typeof v!=="string")return fallback;if(/^#[0-9a-f]{6}$/i.test(v))return v;if(/^#[0-9a-f]{3}$/i.test(v))return "#"+v.slice(1).split("").map(x=>x+x).join("");return fallback}
function pointArray(p){if(!p||typeof p!=="object")throw Error("Missing camera point");return [clamp(p.x,-1500,2100,270),clamp(p.y,-1500,2100,440),clamp(p.z,.45,3.5,1.3)]}
function normalizeItem(o){if(!o||!ASSETS.includes(o.type))throw Error("Unknown asset type");const start=clamp(o.start,0,.99,0),end=Math.max(start+.01,clamp(o.end,.01,1,1));return {type:o.type,x:clamp(o.x,-1800,2400,270),y:clamp(o.y,-1800,2400,440),w:clamp(o.w,1,1800,100),h:clamp(o.h,1,1800,100),fill:color(o.fill,"#a5c5a0"),stroke:color(o.stroke,"#405862"),angle:clamp(o.angle,-360,360,0),dx:clamp(o.dx,-1600,1600,0),dy:clamp(o.dy,-1600,1600,0),turn:clamp(o.turn,-1080,1080,0),pulse:clamp(o.pulse,0,.45,0),start,end,repeat:Math.round(clamp(o.repeat,1,16,1)),gapX:clamp(o.gapX,-400,400,0),gapY:clamp(o.gapY,-400,400,0),depth:clamp(o.depth,0,1,0)}}
export function normalize(raw,script){
 const b=beats(script);if(!raw||Object.keys(raw).length!==b.length)throw Error("Director scene count mismatch");
 const scenes=b.map(({key,from,to})=>{
  const s=raw[key];if(!s||!Array.isArray(s.objects)||s.objects.length<4||s.objects.length>30)throw Error("Missing objects in "+key);
  const objects=s.objects.map(normalizeItem);let left=160-objects.length;for(const o of objects){const extra=Math.min(left,o.repeat-1);o.repeat=1+extra;left-=extra;}
  const camera=[s.start,s.mid,s.end].map(pointArray);
  return {from,to,bg:color(s.bg,"#dcece0"),ground:s.ground===null?null:color(s.ground,"#a5c5a0"),groundY:clamp(s.groundY,-1000,2400,700),camera,objects};
 });
 const plan={scenes};compileCinema(plan,script);return plan;
}
export const guide="Return one named scene for every provided beat, using exactly the schema. Each beat is fixed narration; do not change it. Coordinates are on a 540x960 portrait world, main camera anchor x270 y440. Camera start/mid/end are x,y,z where z=zoom. Start close on action (1.3–2.5), reveal slowly. Choose meaningful curved or vertical movement. Build a layered environment with rect/ellipse/line and themed assets; minimum four, ideally 8–15 objects. Each object has type,x,y,w,h (dimensions or asset scale), fill/stroke hex RGB, angle, dx/dy translation, turn, pulse (0–0.45), start/end visible fraction, repeat (1–16), gapX/gapY, depth. Defaults: angle/dx/dy/turn/pulse/start/gapX/gapY/depth=0,end=1,repeat=1,stroke=null. At least one object must physically move per scene; animate relevant action rather than random movement. Avoid premature reveal, use close framing, purposeful movement and varied visual compositions. No text, URLs or raw markup. Asset names: "+ASSETS.join(", ");
if(process.argv.includes("--self-test")){
 const script=Array.from({length:156},(_,i)=>"palabra"+i).join(" ");
 const o={type:"drop",x:270,y:400,w:3500,h:100,fill:"#abc",stroke:null,angle:0,dx:60,dy:0,turn:0,pulse:0,start:0,end:1,repeat:1,gapX:0,gapY:0,depth:0};
 const raw=Object.fromEntries(beats(script).map(b=>[b.key,{bg:"#abc",ground:null,groundY:700,start:{x:270,y:440,z:1.4},mid:{x:320,y:460,z:1.7},end:{x:300,y:520,z:1.1},objects:[o,{...o,type:"pipe",w:120},{...o,type:"tank",w:120},{...o,type:"glass",w:90}]}]));
 const plan=normalize(raw,script),m=compileCinema(plan,script);
 if(m.plan().map(x=>x[1]).join(" ")!==script||plan.scenes[0].objects[0].w!==1800||plan.scenes[0].bg!=="#aabbcc"||!m.frame("scene0",.5).includes("<svg"))throw Error("Adapter self-test");
 console.log("Typed cinematic adapter passed");
}
