// Isolated CPU 3D mesh prototype. World coordinates, real surface normals, depth sorting,
// orthographic camera orbit. No GPU, external assets, provider calls or production renderer edits.
import {sample,geometry,validateMotion} from "./vmv-engine-motion-lab.mjs";
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,k)=>a.map(x=>x*k),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>mul(a,1/(Math.hypot(...a)||1));
const rgb=h=>h.match(/../g).map(x=>parseInt(x,16)),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fmt=v=>Number(v.toFixed(1));
const light=unit([-0.55,.85,.7]);
function mesh(center,radii,axis=[0,1,0],color="ffffff",segments=12,rings=8){
 const y=unit(axis),x=unit(cross(y,Math.abs(y[2])>.9?[1,0,0]:[0,0,1])),z=unit(cross(x,y));
 const vertices=[];
 for(let j=0;j<=rings;j++){const p=Math.PI*j/rings;for(let i=0;i<segments;i++){const a=2*Math.PI*i/segments;vertices.push(add(center,add(mul(x,radii[0]*Math.sin(p)*Math.cos(a)),add(mul(y,radii[1]*Math.cos(p)),mul(z,radii[2]*Math.sin(p)*Math.sin(a))))));}}
 const faces=[];
 for(let j=0;j<rings;j++)for(let i=0;i<segments;i++){
  const k=j*segments+i,n=j*segments+(i+1)%segments,q=n+segments,r=k+segments;
  for(const ids of [[k,n,q],[k,q,r]]){
   const pts=ids.map(i=>vertices[i]),cent=mul(pts.reduce(add,[0,0,0]),1/3);
   let normal=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]));if(Math.hypot(...normal)<1e-6)continue;normal=unit(normal);if(dot(normal,sub(cent,center))<0)normal=mul(normal,-1);
   faces.push({pts,cent,normal,color});
  }
 }
 return faces;
}
export function sceneGeometry(p){
 const g=geometry(p),hip=470-g.hipY,faces=[];
 const shape=(c,r,axis,col,seg=12,rings=8)=>faces.push(...mesh(c,r,axis,col,seg,rings));
 const bone=(a,b,r,col)=>shape(mul(add(a,b),.5),[r,Math.hypot(...sub(b,a))*.62,r],sub(b,a),col);
 const torso=[0,hip+70,0],neck=[0,hip+130,0],head=[0,hip+166,0];
 shape([0,hip+7,0],[35,24,24],[0,1,0],"30465d");
 shape(torso,[43,66,27],[Math.sin(p.lean*Math.PI/180),1,0],"c87735",16,10);
 shape(neck,[13,18,12],[0,1,0],"be805a");
 shape(head,[43,49,36],[0,1,0],"dba37a",18,12);
 shape([0,hip+190,-5],[44,29,36],[0,1,0],"392b30",16,8);
 for(const side of [-1,1]){
  const L=g.feet[side===-1?0:1],convert=(v,z)=>[v[0]-360,470-v[1],z];
  const a=convert(L.hip,0),b=convert(L.knee,15),c=convert(L.foot,4);
  bone(a,b,16,"415b77");bone(b,c,13,"3a506d");shape(add(c,[0,2,11]),[17,12,29],[0,1,0],"e5e8dc");
  const shoulder=[side*43,hip+105,0],angle=p.arm*Math.PI/180;
  const elbow=add(shoulder,[side*51*Math.sin(angle),-51*Math.cos(angle),8]);
  const hand=add(elbow,[side*33*Math.sin(angle+.3),-33*Math.cos(angle+.3),14]);
  shape(shoulder,[18,20,19],[0,1,0],"c87735");bone(shoulder,elbow,11,"dba37a");bone(elbow,hand,9,"dba37a");shape(hand,[11,14,9],[0,1,0],"e8b48b");
  shape([side*15,hip+173,32],[8,10,5],[0,1,0],"f9f6ed",10,6);shape([side*15+1,hip+173,36],[4,6,2],[0,1,0],"29343d",10,6);
  shape([side*41,hip+164,0],[8,13,10],[0,1,0],"ce946d");
 }
 shape([0,hip+157,36],[7,8,6],[0,1,0],"ca8d66",10,6);
 shape([0,hip+143,31],[13,3,3],[1,0,0],"713d40",10,6);
 return faces;
}
export function render3dSvg(m,t){
 const pose=sample(m,t),yaw=-.5+1*t,pitch=.15;
 const view=unit([Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)]),right=unit(cross([0,1,0],view)),up=unit(cross(view,right));
 const project=v=>[360+dot(v,right)*2.0,995-dot(v,up)*2.0];
 const polygons=sceneGeometry(pose).filter(f=>dot(f.normal,view)>0).sort((a,b)=>dot(a.cent,view)-dot(b.cent,view)).map(f=>{
  const shade=.48+.52*Math.max(0,dot(f.normal,light)),color="#"+rgb(f.color).map(c=>Math.round(clamp(c*shade+12,0,255)).toString(16).padStart(2,"0")).join("");
  return '<polygon points="'+f.pts.map(v=>project(v).map(fmt).join(",")).join(" ")+'" fill="'+color+'" stroke="'+color+'" stroke-width=".7"/>';
 }).join("");
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#152235"/><stop offset="1" stop-color="#4d6671"/></linearGradient><radialGradient id="floor"><stop stop-color="#73909a"/><stop offset="1" stop-color="#243848"/></radialGradient></defs><rect width="720" height="1280" fill="url(#bg)"/><ellipse cx="360" cy="990" rx="460" ry="215" fill="url(#floor)"/><ellipse cx="360" cy="995" rx="'+fmt(105-pose.foot*.4)+'" ry="22" fill="#132635" opacity=".42"/><text x="36" y="72" font-size="29" fill="#e8c395" font-family="DejaVu Sans">VMV / ENGINE LAB 002</text><text x="36" y="112" font-size="19" fill="#e1e9eb" font-family="DejaVu Sans">MALLA 3D · LUZ · CÁMARA</text>'+polygons+'</svg>';
}
export function validate3d(m){validateMotion(m);for(const t of [0,.2,.4,.6,.8,1]){const p=sample(m,t),faces=sceneGeometry(p);if(faces.length<1000||faces.some(f=>f.pts.flat().some(x=>!Number.isFinite(x))))throw Error("Invalid mesh");if(/NaN|Infinity/.test(render3dSvg(m,t)))throw Error("Invalid projection");}return true;}
