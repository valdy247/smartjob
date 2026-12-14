// VMV 2D director language: vector artwork and independent animated layers.
// Original documentary rig, colors and reusable props; no spatial renderer, executable model code or SVG markup.
import {pose,drawCharacter,ik} from "./vmv-narrative-character.mjs";
import {documentaryProp} from "./vmv-documentary-fullscreen.mjs";
import {rect,path,svg,group,n} from "./vmv-overnight-art.mjs";
export const REVISION="documentary-2d-v1";
const obj=properties=>({type:"object",properties,required:Object.keys(properties),additionalProperties:false});
const num={type:"number"},str={type:"string"},arr=(items,minItems,maxItems)=>({type:"array",items,minItems,maxItems});
const enumOf=(...v)=>({type:"string",enum:v});
const key=obj({t:num,x:num,y:num,s:num,a:num,opacity:num});
const cameraKey=obj({t:num,x:num,y:num,z:num});
const part=obj({d:str,fill:str,stroke:str,width:num});
const hand=obj({t:num,lx:num,ly:num,rx:num,ry:num});
const art=["vector","actor","tanker","truck","bin","hair","mat","bag","wheel","rubbish"];
const layer=obj({id:str,parent:str,kind:enumOf(...art),parts:arr(part,0,40),keys:arr(key,2,6),body:enumOf("slim","robust","child"),shirt:str,walk:enumOf("stand","normal","fast"),mirror:{type:"boolean"},hands:arr(hand,0,6)});
export const sceneSchema2D=obj({name:str,bg:str,focus:str,follow:str,camera:arr(cameraKey,2,6),layers:arr(layer,3,24)});
const err=m=>{throw Error("2D scene: "+m)},numOK=(v,a,b)=>typeof v==="number"&&Number.isFinite(v)&&v>=a&&v<=b;
const paint=s=>typeof s==="string"&&(/^[#][0-9a-fA-F]{6}$/.test(s)||s==="none");
const id=s=>typeof s==="string"&&/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(s);
const checkKeys=(a,fn)=>{if(!Array.isArray(a)||a.length<2||a.length>6||a[0].t!==0||a.at(-1).t!==1||a.some((k,i)=>!numOK(k.t,0,1)||(i&&k.t<=a[i-1].t)||!fn(k)))err("keyframes");};
const cleanPath=d=>typeof d==="string"&&d.length<=1200&&/^M/i.test(d)&&/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s+-]+$/.test(d)&&(d.match(/[+-]?(?:\d+\.?\d*|\.\d+)/g)||[]).every(x=>Math.abs(Number(x))<=3000);
// Canonicalize harmless model formatting without changing the layer paint order or artwork.
export function normalize2D(raw){
 if(!raw||!Array.isArray(raw.layers))err("missing layers");
 const names=new Map(),keyOf=v=>typeof v==="string"?v.trim().toLowerCase():"";
 for(const [i,l] of raw.layers.entries()){
  const name=keyOf(l.id);if(!name||names.has(name))err("duplicate or empty layer name");
  names.set(name,"layer"+i);
 }
 const resolve=(v,optional=false)=>{const k=keyOf(v);if(names.has(k))return names.get(k);if(optional&&["","none","null","root","world","no parent","no_parent","no follow","no_follow"].includes(k))return "";err("unknown layer reference "+String(v).slice(0,80));};
 const rgb=v=>typeof v==="string"&&/^#[0-9a-f]{3}$/i.test(v.trim())?"#"+v.trim().slice(1).split("").map(x=>x+x).join(""):typeof v==="string"?v.trim():v;
 const layers=raw.layers.map((l,i)=>({...l,id:"layer"+i,parent:resolve(l.parent,true),body:l.kind==="actor"?l.body:"slim",shirt:l.kind==="actor"?rgb(l.shirt):"#f6ce80",walk:l.kind==="actor"?l.walk:"stand",mirror:l.kind==="actor"?l.mirror:false,parts:l.parts?.map(p=>({...p,fill:rgb(p.fill),stroke:rgb(p.stroke)})),hands:l.kind==="actor"?l.hands:[]}));
 const focusKey=keyOf(raw.focus);const focus=names.has(focusKey)?names.get(focusKey):["","none","null","root","world"].includes(focusKey)?(layers.find(l=>l.keys?.some(k=>["x","y","s","a","opacity"].some(f=>k[f]!==l.keys[0][f])))||layers[0])?.id:resolve(raw.focus);
 return validate2D({...raw,bg:rgb(raw.bg),focus,follow:resolve(raw.follow,true),layers});
}
export function validate2D(s){
 if(!s||!paint(s.bg)||s.bg==="none"||typeof s.name!=="string"||s.name.length>160||!Array.isArray(s.layers)||s.layers.length<3||s.layers.length>24)err("scene");
 const seen=new Set(),ids=new Set(s.layers.map(l=>l.id));let parts=0,actions=0;
 for(const l of s.layers){
  if(!id(l.id)||seen.has(l.id))err("invalid or duplicate ID "+String(l.id));if(l.parent!==""&&!ids.has(l.parent))err("unknown parent "+String(l.parent));if(!art.includes(l.kind)||!["slim","robust","child"].includes(l.body)||!paint(l.shirt)||l.shirt==="none"||!["stand","normal","fast"].includes(l.walk)||typeof l.mirror!=="boolean")err("invalid layer properties "+l.id);
  seen.add(l.id);
  checkKeys(l.keys,k=>numOK(k.x,-2500,3000)&&numOK(k.y,-2500,3000)&&numOK(k.s,.03,12)&&numOK(k.a,-1080,1080)&&numOK(k.opacity,0,1));
  if(!Array.isArray(l.parts)||l.parts.length>40||(l.kind==="vector"&&!l.parts.length)||(l.kind!=="vector"&&l.parts.length))err("vector artwork");
  parts+=l.parts.length;
  for(const p of l.parts)if(!cleanPath(p.d)||!paint(p.fill)||!paint(p.stroke)||!numOK(p.width,0,30))err("unsafe vector path");
  if(!Array.isArray(l.hands)||l.hands.length>6||l.hands.length===1||(l.kind!=="actor"&&l.hands.length))err("hands");
  if(l.hands.length)checkKeys(l.hands,k=>["lx","ly","rx","ry"].every(x=>numOK(k[x],-350,350)));
  if(l.keys.some(k=>["x","y","s","a","opacity"].some(f=>k[f]!==l.keys[0][f]))||l.hands.length||l.kind==="actor"&&l.walk!=="stand")actions++;
 }
 const byId=new Map(s.layers.map(l=>[l.id,l]));for(const l of s.layers){const visited=new Set([l.id]);let p=l.parent;while(p){if(visited.has(p))err("cyclic parent reference");visited.add(p);p=byId.get(p).parent;}}
 if(parts>200||!seen.has(s.focus)||!(s.follow===""||seen.has(s.follow))||!actions)err("focus, path budget or physical action");
 checkKeys(s.camera,k=>numOK(k.x,-2500,3000)&&numOK(k.y,-2500,3000)&&numOK(k.z,.45,3.5));
 return s;
}
const ease=t=>t*t*(3-2*t);
function at(a,t){let i=a.findIndex((k,j)=>j<a.length-1&&t<=a[j+1].t);if(i<0)i=a.length-2;const k=a[i],b=a[i+1],q=ease(Math.max(0,Math.min(1,(t-k.t)/(b.t-k.t))));return Object.fromEntries(Object.keys(k).map(f=>[f,k[f]+(b[f]-k[f])*q]));}
function actor(l,t){
 const p=pose(l.body,l.walk==="stand"?"normal":l.walk,l.walk==="stand"?0:t*4);
 if(l.walk==="stand"){p.legs.forEach((v,i)=>{v.ankle=[(i?15:-15)*p.r.height,-p.r.shoeH];v.knee=ik(v.a,v.ankle,p.r.thigh,p.r.shin,1);});}
 if(l.hands.length){const h=at(l.hands,t);[[h.lx,h.ly],[h.rx,h.ry]].forEach((w,i)=>{const a=p.arms[i].a,dx=w[0]-a[0],dy=w[1]-a[1],d=Math.hypot(dx,dy),distance=Math.max(Math.abs(p.r.upper-p.r.fore)+.1,Math.min(p.r.upper+p.r.fore-.1,d)),q=distance/Math.max(d,.0001),target=d<.0001?[a[0],a[1]+distance]:[a[0]+dx*q,a[1]+dy*q];p.arms[i]={a,e:ik(a,target,p.r.upper,p.r.fore,-1),w:target};});}
 return '<g transform="scale('+(l.mirror?-1:1)+' 1)">'+drawCharacter(p,{shirt:l.shirt,hat:false})+'</g>';
}
function artwork(l,t){if(l.kind==="actor")return actor(l,t);if(l.kind!=="vector")return documentaryProp(l.kind,t);return l.parts.map(p=>path(p.d,p.fill,p.stroke,p.width)).join("");}
function matrices(s,t){const m=new Map(),byId=new Map(s.layers.map(l=>[l.id,l]));function get(l){if(m.has(l.id))return m.get(l.id);const k=at(l.keys,t),a=k.a*Math.PI/180,local=[k.s*Math.cos(a),k.s*Math.sin(a),-k.s*Math.sin(a),k.s*Math.cos(a),k.x,k.y],parent=l.parent?get(byId.get(l.parent)):null,p=parent?.m||[1,0,0,1,0,0],q=local;const v=[p[0]*q[0]+p[2]*q[1],p[1]*q[0]+p[3]*q[1],p[0]*q[2]+p[2]*q[3],p[1]*q[2]+p[3]*q[3],p[0]*q[4]+p[2]*q[5]+p[4],p[1]*q[4]+p[3]*q[5]+p[5]];const out={m:v,opacity:k.opacity*(parent?.opacity??1)};m.set(l.id,out);return out;}for(const l of s.layers)get(l);return m;}
export function render2D(s,t){t=Math.max(0,Math.min(1,t));const m=matrices(s,t),c=at(s.camera,t),f=m.get(s.follow)?.m||[0,0,0,0,0,0],x=c.x+f[4],y=c.y+f[5];const b=s.layers.map(l=>{const v=m.get(l.id);return '<g opacity="'+n(v.opacity)+'" transform="matrix('+v.m.map(n).join(" ")+')">'+artwork(l,t)+'</g>';}).join("");return svg(rect(0,0,540,960,s.bg)+'<g transform="translate(270 440) scale('+n(c.z)+') translate('+n(-x)+' '+n(-y)+')">'+b+'</g>');}
// Semantic chunks: sentence / clause boundaries, no rewritten narration.
export function beats2D(script){const words=script.trim().split(/\s+/),out=[];let a=[];for(const w of words){a.push(w);if((a.length>=4&&/[.!?;:]$/.test(w))||(a.length>=10&&/[,–—]$/.test(w))||a.length>=18){out.push(a.join(" "));a=[];}}if(a.length){if(a.length<4&&out.length)out[out.length-1]+=" "+a.join(" ");else out.push(a.join(" "));}if(out.length<4||out.length>24)err("script outside short pilot");return out;}
export function compile2D(plan,script){const exact=script.trim().replace(/\s+/g," ");const single=plan?.mode==="single-shot";if(single&&(exact.split(" ").length<4||exact.split(" ").length>30||exact.length>220))err("single-shot narration length");const beats=single?[exact]:beats2D(script);if(plan?.revision!==REVISION||!Array.isArray(plan.scenes)||plan.scenes.length!==beats.length)err("narration coverage");plan.scenes.forEach(validate2D);return {plan:()=>beats.map((b,i)=>["scene"+i,b]),frame:(key,t)=>{const s=plan.scenes[Number(key.slice(5))];if(!s)err("shot key");return render2D(s,t);}};}
export const guide2D="Design an ORIGINAL 2D animated shot, as the approved hair/ocean documentary: luminous ocean blue #71c9dd / #59bbd1, warm yellow #f6ce80, light cream #fff8eb, green #a9d1ab, outlines #344e60. Rich detailed vector art, not infographic icons. Canvas 540x960, visible center (270,440), reserve bottom 130 for captions. Layers in BACK TO FRONT paint order, each layer ID is a unique short string; parent and follow are EXACT layer IDs or the empty string \"\"; children move/rotate/scale with parent, parent references may point forward but never form a cycle. For vector layers draw arbitrary multi-part detailed original objects via SVG path d only, local coordinates relative to layer origin, with filled silhouettes, shadows, highlights, details and clear outlines. Use M L H V C Q A Z commands; fill/stroke RGB hex or none. No text. Use 6–16 meaningful layers, each 2–6 keyframes, t=0..1, x/y position, s scale, a degrees rotation, opacity 0..1. Motion is interpolated: use intermediate keys for falls, collisions, pickup, pour, progressive reveal; animate distinct parts as parented layers. Reusable objects tanker, truck, bin, hair, mat, bag, wheel, rubbish from approved documentary; truck/bin origins are ground, tanker origin waterline, actor origin feet (height ~280 at s1). Actor uses approved articulated rig with body, shirt, walk, mirror, hands optional local wrist keyframes lx/ly/rx/ry (negative y up, shoulders near y=-190). All non-actor layers set body slim, walk stand, mirror false, hands []; non-vector layers set parts []. Camera keys x/y,z are world center if follow empty; otherwise offsets from named moving layer's origin. For following an actor's face use y=-230*s. Follow same protagonist across connected shots when narratively useful; preserve positions/scale/direction, change camera with purpose, use different framing or new action at each beat. Use wide shots when justified. Never 3D. No text, numbers, labels, logos or extra narration in the image. Use visual cause and effect, physically plausible contact and visible action. Set focus to hero layer id.";
if(process.argv.includes("--self-test")){
 const k=(t,x,y,s=1,a=0)=>({t,x,y,s,a,opacity:1}),l=(id,kind,parent,parts,keys)=>({id,kind,parent,parts,keys,body:"slim",shirt:"#f6ce80",walk:"stand",mirror:false,hands:[]});
 const scene={name:"truck pickup",bg:"#71c9dd",focus:"bin",follow:"truck",camera:[{t:0,x:0,y:-130,z:1},{t:1,x:20,y:-160,z:1.2}],layers:[l("land","vector","",[{d:"M-1000 -100 H1000 V300 H-1000 Z",fill:"#a9d1ab",stroke:"none",width:0}],[k(0,270,660),k(1,270,660)]),l("truck","truck","",[],[k(0,220,620),k(1,350,620)]),l("bin","bin","truck",[],[k(0,-160,0,.65),k(.5,-160,-90,.65,45),k(1,-80,-130,.65,100)]),l("worker","actor","",[],[k(0,115,620,.65),k(1,155,620,.65)])]};
 validate2D(scene);const a=render2D(scene,0),b=render2D(scene,1);if(a===b||!a.includes("matrix(")||/NaN|Infinity|undefined|<text\b/.test(a+b))err("motion");
 const s="Una persona camina por la calle. Luego recoge el objeto. Después lo deja en el camión. Finalmente el camión se aleja.";
 const beats=beats2D(s),m=compile2D({revision:REVISION,scenes:beats.map(()=>scene)},s);if(m.plan().map(x=>x[1]).join(" ")!==s)err("script");
 let rejected=false;try{validate2D({...scene,layers:[{...scene.layers[0],parts:[{d:'M0 0 <script>',fill:"#aabbcc",stroke:"none",width:0}]},...scene.layers.slice(1)]})}catch{rejected=true}if(!rejected)err("unsafe path");
 const reorder=normalize2D({...scene,focus:"Bin A",follow:"Truck A",layers:[{...scene.layers[0],id:"Ground",parent:"none"},{...scene.layers[2],id:"Bin A",parent:"Truck A"},{...scene.layers[1],id:"Truck A",parent:"root"},{...scene.layers[3],id:"Worker A",parent:"",shirt:"#fc8"}]});if(reorder.layers[1].parent!==reorder.layers[2].id||reorder.layers[3].shirt!=="#ffcc88"||!render2D(reorder,.5).includes("matrix("))err("normalization regression");let cycle=false;try{normalize2D({...scene,layers:scene.layers.map((l,i)=>i===1?{...l,parent:"bin"}:l)})}catch{cycle=true}if(!cycle)err("cycle accepted");
 console.log("VMV 2D scene validation passed");
}
