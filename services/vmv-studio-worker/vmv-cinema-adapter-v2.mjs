// Typed director adapter. The engine owns narration segmentation; AI only designs scene geometry.
import {chunks,compileCinema,validateScene} from "./vmv-cinema-language-v1.mjs";
import {ENVIRONMENTS,HERO_ASSETS} from "./vmv-cinematic-environments-v3.mjs";
const ASSETS=["rect","ellipse","line","person","earth","moon","sun","drop","pipe","toilet","glass","tank","filter","pump","house","tree","truck","bus","bulb","factory","bacterium","fish","clock","coin","heart","mountain","cloud","building","arrow","spark","grain","dinosaur",...HERO_ASSETS];
const num={type:"number"},str={type:"string"};
const obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const nullable=type=>({type:[type,"null"]});
const point=obj({x:num,y:num,z:num});
const item=obj({type:{type:"string",enum:ASSETS},x:num,y:num,w:num,h:num,fill:str,stroke:nullable("string"),angle:num,dx:num,dy:num,turn:num,pulse:num,start:num,end:num,repeat:num,gapX:num,gapY:num,depth:num});
export const sceneSchema=obj({environment:{type:"string",enum:ENVIRONMENTS},focus:{type:"number"},bg:str,ground:nullable("string"),groundY:num,start:point,mid:point,end:point,objects:{type:"array",items:item,minItems:6,maxItems:30}});
export function beats(script){
 const w=chunks(script),count=Math.min(w.length,Math.max(6,Math.ceil(w.length/1.45)));
 return Array.from({length:count},(_,i)=>({key:"s"+i,from:Math.round(i*w.length/count),to:Math.round((i+1)*w.length/count),text:w.slice(Math.round(i*w.length/count),Math.round((i+1)*w.length/count)).join(" ")}));
}
export function schema(script){return obj(Object.fromEntries(beats(script).map(b=>[b.key,sceneSchema])))}
const clamp=(v,lo,hi,def)=>typeof v==="number"&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):def;
function color(v,fallback){if(typeof v!=="string")return fallback;if(/^#[0-9a-f]{6}$/i.test(v))return v;if(/^#[0-9a-f]{3}$/i.test(v))return "#"+v.slice(1).split("").map(x=>x+x).join("");return fallback}
function pointArray(p){if(!p||typeof p!=="object")throw Error("Missing camera point");return [clamp(p.x,-1500,2100,270),clamp(p.y,-1500,2100,440),clamp(p.z,.45,3.5,1.3)]}
function normalizeItem(o){if(!o||!ASSETS.includes(o.type))throw Error("Unknown asset type");const start=clamp(o.start,0,.99,0),end=Math.max(start+.01,clamp(o.end,.01,1,1));return {type:o.type,x:clamp(o.x,-1800,2400,270),y:clamp(o.y,-1800,2400,440),w:clamp(o.w,1,1800,100),h:clamp(o.h,1,1800,100),fill:color(o.fill,"#a5c5a0"),stroke:color(o.stroke,"#405862"),angle:clamp(o.angle,-360,360,0),dx:clamp(o.dx,-1600,1600,0),dy:clamp(o.dy,-1600,1600,0),turn:clamp(o.turn,-1080,1080,0),pulse:clamp(o.pulse,0,.45,0),start,end,repeat:Math.round(clamp(o.repeat,1,16,1)),gapX:clamp(o.gapX,-400,400,0),gapY:clamp(o.gapY,-400,400,0),depth:clamp(o.depth,0,1,0)}}
// V4 normalizes a single scene, without forcing every camera to use the same close-up.
export function normalizeSceneV4(s,beat){
 if(!s||!Array.isArray(s.objects)||s.objects.length<6||s.objects.length>16||!ENVIRONMENTS.includes(s.environment))throw Error("Incomplete environment or object list");
 const objects=s.objects.map(normalizeItem),isHero=o=>!["rect","ellipse","line","cloud","arrow","spark"].includes(o.type);
 let f=objects[Math.round(clamp(s.focus,0,objects.length-1,0))];
 if(!isHero(f)){const a=f;f=objects.filter(isHero).sort((p,q)=>Math.hypot(p.x-a.x,p.y-a.y)-Math.hypot(q.x-a.x,q.y-a.y))[0];}
 if(!f)throw Error("No recognizable focal subject");
 const camera=[s.start,s.mid,s.end].map(pointArray);
 const extent={"human_chain":[690,215],"human_signal":[690,215],"handshake":[270,130],"planet_chain":[205,205],"pipe_cutaway":[300,128],"water_tank":[285,155],"digester":[285,155],"water_filter":[290,160],"power_station":[315,150],"person":[40,101],"earth":[100,100],"moon":[96,96]}[f.type]||[125,125];
 // Follow actual moving subject; preserve intentional wide shots. Bound its projected height/width,
 // not the nominal scale field (which caused huge hands and chains in V3).
 for(let i=0;i<3;i++){
  const p=camera[i],t=smooth01(i/2),x=f.x+f.dx*t,y=f.y+f.dy*t,span=Math.max(extent[0]*f.w/100/540,extent[1]*f.w/100/960);
  p[2]=clamp(p[2],.55,2.8,1.2);
  if(span*p[2]>1.25)p[2]=Math.max(.45,1.25/span);
  if(span*p[2]<.22){f.w=Math.min(1800,Math.max(f.w,22/(Math.max(extent[0]/540,extent[1]/960)*p[2])));}
  // Clamp the subject to an on-screen region, with room for the environment and intentional off-center framing.
  p[0]=clamp(p[0],Math.max(-1500,x-175/p[2]),Math.min(2100,x+175/p[2]),clamp(x,-1500,2100,270));
  p[1]=clamp(p[1],Math.max(-1500,y-235/p[2]),Math.min(2100,y+180/p[2]),clamp(y,-1500,2100,440));
 }
 let left=160-objects.length;for(const o of objects){let extra=Math.min(left,o.repeat-1);o.repeat=1+extra;left-=extra;}
 const scene={from:beat.from,to:beat.to,environment:s.environment,bg:color(s.bg,"#dcece0"),ground:s.ground===null?null:color(s.ground,"#a5c5a0"),groundY:clamp(s.groundY,-1000,2400,700),camera,objects};
 if(s.spatialRig&&s.spatialRig!=="none"){
  const types=new Set(objects.map(o=>o.type)),allowed=s.spatialRig==="plumbing"&&types.has("toilet")&&(types.has("pipe_cutaway")||types.has("pipe"))||s.spatialRig==="linked_people"&&types.has("human_chain")||s.spatialRig==="energy"&&(types.has("digester")||types.has("power_station"));
  if(!allowed||!["travel","orbit","reveal"].includes(s.spatialMove))throw Error("Spatial stage does not match scene objects");
  scene.spatialRig=s.spatialRig;scene.spatialMove=s.spatialMove;
 }
 return validateScene(scene);
}
function smooth01(t){return t*t*(3-2*t)}
export function normalize(raw,script){
 const b=beats(script);if(!raw||Object.keys(raw).length!==b.length)throw Error("Director scene count mismatch");
 const scenes=b.map(({key,from,to})=>{
  const s=raw[key];if(!s||!Array.isArray(s.objects)||s.objects.length<6||s.objects.length>30)throw Error("Missing objects in "+key);
  const objects=s.objects.map(normalizeItem);let left=160-objects.length;for(const o of objects){const extra=Math.min(left,o.repeat-1);o.repeat=1+extra;left-=extra;}
  const camera=[s.start,s.mid,s.end].map(pointArray);
  const focus=objects[Math.round(clamp(s.focus,0,objects.length-1,0))];if(!focus||["rect","ellipse","line","cloud","arrow","spark"].includes(focus.type))throw Error("Scene must focus on a recognizable subject: "+key);
  const human=["human_chain","human_signal"].includes(focus.type);const minW=human?48:95;focus.w=Math.max(focus.w,minW);if(focus.type==="person")focus.w=Math.max(focus.w,140);
  for(let i=0;i<3;i++){let t=i/2,p=camera[i],x=focus.x+focus.dx*t,y=focus.y+focus.dy*t;const extent=focus.type==="planet_chain"?90:human?90:55;const minZ=Math.min(2.7,130/(extent*focus.w/100));p[2]=Math.max(p[2],minZ);p[0]=clamp(p[0],Math.max(-1500,x-110/p[2]),Math.min(2100,x+110/p[2]),x);p[1]=clamp(p[1],Math.max(-1500,y-140/p[2]),Math.min(2100,y+140/p[2]),y);}
  if(!ENVIRONMENTS.includes(s.environment))throw Error("Missing cinematic environment");
  return {from,to,environment:s.environment,bg:color(s.bg,"#dcece0"),ground:s.ground===null?null:color(s.ground,"#a5c5a0"),groundY:clamp(s.groundY,-1000,2400,700),camera,objects};
 });
 const plan={scenes};compileCinema(plan,script);return plan;
}
export const guide="DIRECTOR V3: design a film, not a diagram. Each fixed beat requires its own scene, cinematic environment and one focal object index (zero-based). Environments: "+ENVIRONMENTS.join(", ")+". Use a recognizable asset as focus, not a primitive. The background supplies architectural or landscape layers, so compose objects as things in a real place. Prefer purpose-built detailed assets: "+HERO_ASSETS.join(", ")+". Scene coordinates use a 540x960 portrait world; x270 y440 is center. Focal subject must be BIG: person w140–300, main machine w120–260, handshake w120–220, human_chain w65–130. Choose camera start/mid/end x,y,z following the focal object; zoom usually 1.2–2.6, don't repeatedly zoom out; use close-ups, alternating angles, travel and slow reveals. Focal action should fill most of the middle of the image; leave bottom for captions. Six to twelve objects per scene, interacting in physically plausible positions, foreground and middle ground. Use repeat only for groups. Do not put a detached line next to people: human_chain or human_signal contains physically connected people. Do not depict the planet before the narration mentions it. Use bathroom -> pipe_tunnel -> treatment_plant -> microscopic/laboratory -> interior -> prehistoric for water story as relevant, showing water flowing within actual pipes and filters, not floating droplets above icons. Use people/handshake -> landscape/city -> space -> historical -> space -> human_signal -> handshake for the chain story as relevant. Use digester/power_station for energy. Match each beat exactly; no extra narrative or graphic text. Asset list: "+ASSETS.join(", ")+". Object defaults angle/dx/dy/turn/pulse/start/gapX/gapY/depth=0,end=1,repeat=1,stroke=null. At least one meaningful moving object. All colors hex RGB. Avoid empty compositions, repeated symbols, disconnected objects, repetitive camera direction, tiny characters and large plain blocks.";
if(process.argv.includes("--self-test")){
 const script=Array.from({length:156},(_,i)=>"palabra"+i).join(" ");
 const o={type:"drop",x:270,y:400,w:3500,h:100,fill:"#abc",stroke:null,angle:0,dx:60,dy:0,turn:0,pulse:0,start:0,end:1,repeat:1,gapX:0,gapY:0,depth:0};
 const raw=Object.fromEntries(beats(script).map(b=>[b.key,{environment:"bathroom",focus:0,bg:"#abc",ground:null,groundY:700,start:{x:270,y:440,z:1.4},mid:{x:320,y:460,z:1.7},end:{x:300,y:520,z:1.1},objects:[o,{...o,type:"pipe",w:120},{...o,type:"tank",w:120},{...o,type:"glass",w:90},{...o,type:"tap",w:120},{...o,type:"water_filter",w:110}]}]));
 const plan=normalize(raw,script),m=compileCinema(plan,script);
 if(m.plan().map(x=>x[1]).join(" ")!==script||plan.scenes[0].objects[0].w!==1800||plan.scenes[0].bg!=="#aabbcc"||plan.scenes[0].environment!=="bathroom"||!m.frame("scene0",.5).includes("<svg"))throw Error("Adapter self-test");
 console.log("Typed cinematic adapter passed");
}
