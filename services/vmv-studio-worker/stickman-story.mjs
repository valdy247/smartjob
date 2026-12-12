// Original vector acting library. Pure SVG, no paid providers, no generated assets.
import {renderSVGClip,FPS} from "./stickman-vector.mjs";
import {solveLimb,gaitFoot,gazeVector} from "./stickman-kinematics.mjs";
import {writeFile,stat} from "node:fs/promises";
import {createReadStream} from "node:fs";
import {createHash} from "node:crypto";
import path from "node:path";
export const STORY_MARKER="VMV-SILENT-STORY-V1:";
const BG=["bedroom","table","shop","path","cemetery","sunset","clinic","maternity","nursery","classroom","playground","familyroom"];
const POSE=["stand","sit","walk","kneel","offer","lean","count","cradle","write","stack","hug","mouthwrite","footdraw","kick"];
const MOOD=["sad","neutral","kind","tender","grief","hope","joy","focus"];
const ROLE=["elder","seller","adult","mother","doctor","child"];
const PROPS=["photo","flower","jar","coin","grave","bouquet","ultrasound","newborn","blocks","book","pencil","ball","drawing","backpack","newbornNoArms","football","artpaper","notebook"];
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
const ease=n=>{n=clamp(n);return n*n*(3-2*n)};
const mix=(a,b,t)=>a+(b-a)*t;
const f=n=>Number(n.toFixed(2));
const ink="#30303c", paper="#fff4df";
const ellipse=(x,y,rx,ry,fill,stroke="none",w=0)=>'<ellipse cx="'+f(x)+'" cy="'+f(y)+'" rx="'+f(rx)+'" ry="'+f(ry)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>';
const rect=(x,y,w,h,fill,r=0,stroke="none",sw=0)=>'<rect x="'+f(x)+'" y="'+f(y)+'" width="'+f(w)+'" height="'+f(h)+'" rx="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+sw+'"/>';
const line=(ps,c=ink,w=6)=>'<polyline points="'+ps.map(p=>p.map(f).join(",")).join(" ")+'" fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const P=(d,fill,stroke="none",w=0)=>'<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const group=(x,y,s,b,rot=0)=>'<g transform="translate('+f(x)+' '+f(y)+') scale('+f(s)+') rotate('+f(rot)+')">'+b+'</g>';
function num(v,min,max,def){if(v===undefined)return def;if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max)throw Error("Valor de escena muda inválido.");return v}
function en(v,options,def){if(v===undefined)return def;if(!options.includes(v))throw Error("Elemento de escena muda inválido.");return v}
function exact(o,keys){if(!o||typeof o!=="object"||Array.isArray(o)||Object.keys(o).some(k=>!keys.includes(k)))throw Error("Campo de escena muda inválido.");}
export function validateStoryScene(o){
 exact(o,["bg","seconds","actors","props","rain","camera","cameraTo","light"]);
 const seconds=num(o.seconds,2,10,5);if(Math.abs(seconds*FPS-Math.round(seconds*FPS))>1e-6)throw Error("Duración muda debe coincidir con fotogramas.");
 if(!BG.includes(o.bg)||!Array.isArray(o.actors)||o.actors.length<1||o.actors.length>4||!Array.isArray(o.props||[])||(o.props||[]).length>14)throw Error("Escena muda inválida.");
 const cam=c=>{if(!Array.isArray(c)||c.length!==3)throw Error("Cámara inválida.");return [num(c[0],0,720,360),num(c[1],0,1280,640),num(c[2],1,3,1)]};
 const actors=o.actors.map(a=>{exact(a,["role","x","y","s","toX","toY","pose","next","at","mood","hand","after","face","tear","tilt","look","reach","seat","contact","moodTo","moodAt","tearAt","missingArm","pregnant","reachTo","reachAt"]);
  const x=num(a.x,-180,900,360),y=num(a.y,250,1450,950);
  const point=v=>{if(v===undefined)return null;if(!Array.isArray(v)||v.length!==2)throw Error("Objetivo de actuación inválido.");return [num(v[0],-180,900,360),num(v[1],0,1450,950)]};
  return {role:en(a.role,ROLE,"elder"),x,y,s:num(a.s,.25,2.2,1),toX:num(a.toX,-180,900,x),toY:num(a.toY,250,1450,y),pose:en(a.pose,POSE,"stand"),next:en(a.next,POSE,a.pose||"stand"),at:num(a.at,.1,.95,.5),mood:en(a.mood,MOOD,"sad"),hand:en(a.hand,[...PROPS,"none"],"none"),after:en(a.after,[...PROPS,"none"],a.hand||"none"),face:en(a.face,[-1,1],1),tear:a.tear===true,tilt:num(a.tilt,-35,35,0),look:point(a.look),reach:point(a.reach),seat:point(a.seat),contact:point(a.contact),moodTo:en(a.moodTo,MOOD,a.mood||"sad"),moodAt:num(a.moodAt,0,1,.6),tearAt:num(a.tearAt,0,1,0),missingArm:en(a.missingArm,["none","left","right","both"],"none"),pregnant:a.pregnant===true,reachTo:point(a.reachTo),reachAt:num(a.reachAt,.1,.95,.5)};
 });
 const props=(o.props||[]).map(a=>{exact(a,["kind","x","y","s","toX","toY","from","until","turn","rot","fromActor","toActor"]);
  const x=num(a.x,-200,920,360),y=num(a.y,0,1420,800),from=num(a.from,0,1,0),until=num(a.until,0,1,1);if(!PROPS.includes(a.kind)||until<=from)throw Error("Objeto de escena inválido.");
  return {kind:a.kind,x,y,s:num(a.s,.15,4,1),toX:num(a.toX,-200,920,x),toY:num(a.toY,0,1420,y),from,until,turn:num(a.turn,.05,1,1),rot:num(a.rot,-180,180,0),fromActor:a.fromActor===undefined?null:num(a.fromActor,0,actors.length-1,0),toActor:a.toActor===undefined?null:num(a.toActor,0,actors.length-1,0)};
 });
 if(props.some(p=>[p.fromActor,p.toActor].some(i=>i!==null&&!Number.isInteger(i))))throw Error("Índice de actor inválido.");
 return {bg:o.bg,seconds,actors,props,rain:o.rain===true,camera:cam(o.camera||[360,640,1]),cameraTo:cam(o.cameraTo||o.camera||[360,640,1]),light:en(o.light,["warm","cool","dusk"],"cool")};
}
function flower(t){return line([[0,30],[-2,7],[0,-25]],"#627f65",4)+P("M0 12 Q-28 -7 -24 13 Q-12 24 0 12","#6d956f")+P("M-1 2 Q22 -18 22 0 Q10 10 -1 2","#769e74")+[0,1,2,3,4].map(i=>ellipse(Math.cos(i*Math.PI*2/5)*9,-29+Math.sin(i*Math.PI*2/5)*9,10,9,"#d96f80",ink,1)).join("")+ellipse(0,-29,5,5,"#f4ce78")}
function photo(){return rect(-37,-29,74,58,"#f4e6c9",4,ink,2)+rect(-31,-23,62,42,"#b8c8ba",2)+ellipse(-14,-9,11,12,paper,ink,1.8)+ellipse(12,-9,11,12,paper,ink,1.8)+P("M1 -11 Q2 -26 15 -22 Q29 -20 23 -6 L19 -13 Q13 -11 7 -15Z","#6b4e56")+P("M-25 17 Q-25 3 -14 3 Q0 3 0 17Z","#718993")+P("M0 17 Q0 3 12 3 Q26 3 26 17Z","#bc7d8b")+line([[-18,-5],[-14,-2],[-10,-5]],ink,1.3)+line([[8,-5],[12,-2],[16,-5]],ink,1.3)+ellipse(-18,-11,1.4,2,ink)+ellipse(-10,-11,1.4,2,ink)+ellipse(8,-11,1.4,2,ink)+ellipse(16,-11,1.4,2,ink)}
function prop(k,t,p=1){
 if(k==="football")return ellipse(0,0,24,24,"#f6f2e6",ink,2.5)+P("M-8 -8 L8 -8 L13 6 L0 14 L-13 6Z","#48515b",ink,1)+line([[-8,-8],[-15,-19]],ink,1.5)+line([[8,-8],[15,-19]],ink,1.5)+line([[13,6],[23,10]],ink,1.5)+line([[-13,6],[-23,10]],ink,1.5)+line([[0,14],[0,24]],ink,1.5);
 if(k==="notebook")return rect(-48,-22,96,44,"#f8f1df",3,ink,1.5)+line([[-36,-12],[35,-12]],"#9eb6c0",1)+line([[-36,0],[35,0]],"#9eb6c0",1)+line([[-36,12],[35,12]],"#9eb6c0",1)+P("M-30 -8 l4 -4 l4 7 l5 -6 M-11 -8 l4 5 l4 -8 M4 -9 l7 4 l3 -7","none","#62697a",1.7)+ (p>.4?P("M-30 4 l4 -5 l6 7 l6 -6 M-10 4 l7 -6 l4 7 M8 3 l8 -5","none","#62697a",1.7):"");
 if(k==="artpaper"){let b=rect(-54,-34,108,68,"#faf2db",3,ink,1.5);if(p>.12)b+=ellipse(-19,-13,9,9,"#e2b29b",ink,1)+line([[-19,-3],[-19,17],[-28,27]],"#bb7e90",4)+line([[-19,2],[-34,12]],"#bb7e90",3);if(p>.35)b+=ellipse(18,-7,7,7,"#e2b29b",ink,1)+line([[18,0],[18,18],[10,27]],"#6395a8",4)+line([[18,18],[25,27]],"#6395a8",3);if(p>.57)b+=P("M-3 -17 C-16 -28 -24 -6 0 7 C24 -6 16 -28 3 -17Z","#cf7c90");return b;}
 if(k==="newbornNoArms")return P("M-50 -8 Q-52 -35 -24 -35 Q15 -34 51 -2 Q55 20 37 34 Q-5 43 -41 20Z","#79a8b5",ink,3)+ellipse(-29,-13,26,26,paper,ink,3)+P("M-43 -35 Q-28 -46 -17 -34","none","#66525a",3)+line([[-40,-13],[-32,-11],[-26,-14]],ink,2)+line([[-18,-13],[-11,-11]],ink,2)+P("M-33 -3 Q-29 2 -24 -3","none",ink,2)+P("M-7 -10 Q7 -17 18 -8 L33 12 Q18 31 -5 16Z",paper,ink,2)+P("M-8 15 Q9 27 27 32 M12 -16 Q28 -2 44 16","none","#4d8193",2);
 if(k==="ultrasound")return rect(-46,-35,92,70,"#f5f0e8",4,ink,2)+rect(-39,-28,78,49,"#323d4b",2)+P("M-25 12 Q-17 -22 0 -20 Q19 -26 26 -10 Q30 7 10 11 Q-1 25 -15 11Z","#aebac7")+ellipse(11,-11,11,10,"#e1e1da")+P("M-11 -6 Q10 3 -9 14","none","#e1e1da",4)+line([[-33,27],[-4,27]],"#aab5c0",2);
 if(k==="newborn")return group(0,0,1,P("M-52 -8 Q-52 -34 -24 -35 Q15 -34 51 -2 Q55 20 37 34 Q-5 43 -41 20Z","#79a8b5",ink,3)+ellipse(-29,-13,26,26,paper,ink,3)+P("M-43 -35 Q-28 -46 -17 -34","none","#66525a",3)+line([[-40,-13],[-32,-11],[-26,-14]],ink,2)+line([[-18,-13],[-11,-11]],ink,2)+P("M-33 -3 Q-29 2 -24 -3","none",ink,2)+P("M-7 -8 Q10 -19 20 -6 L27 4","none",ink,9)+P("M-7 -8 Q10 -19 20 -6 L27 4","none",paper,6)+ellipse(28,4,6,6,paper,ink,1)+P("M-6 7 Q0 26 25 32 M8 -20 Q12 0 45 16","none","#4d8193",2),0);
 if(k==="blocks")return rect(-33,-24,30,28,"#e0ae69",3,ink,2)+rect(3,-14,31,28,"#7ca6b0",3,ink,2)+rect(-13,-56,30,28,"#bb7a8f",3,ink,2);
 if(k==="book")return P("M0 -25 Q-19 -35 -40 -23 L-40 24 Q-19 13 0 25 Q20 12 40 24 L40 -23 Q20 -34 0 -25Z","#faf0d9",ink,2)+line([[0,-25],[0,24]],"#9b8c7b",2)+line([[-31,-11],[-7,-7]],"#b0a194",2)+line([[8,-7],[31,-11]],"#b0a194",2);
 if(k==="pencil")return group(0,0,1,rect(-4,-28,8,48,"#e3b85e",1,ink,1)+P("M-4 20 L0 30 L4 20Z","#b49a7d",ink,1)+rect(-4,-31,8,7,"#b67889",2),22);
 if(k==="ball")return ellipse(0,0,26,26,"#d88a65",ink,3)+P("M-25 0 Q0 -19 25 0 M0 -25 Q-17 0 0 25 M-18 -18 L18 18","none","#a45b4b",2);
 if(k==="drawing")return rect(-40,-31,80,62,"#fff4e2",3,ink,2)+ellipse(-14,-12,8,8,"#e5b39f",ink,1)+ellipse(13,-8,6,6,"#e5b39f",ink,1)+line([[-14,-4],[-14,15],[-22,25]],"#b67d8a",4)+line([[-14,1],[3,7],[13,-2],[13,17],[19,24]],"#7297a5",4)+P("M-3 -19 C-19 -29 -19 -7 0 -2 C19 -7 19 -29 3 -19Z","#d17c8b");
 if(k==="backpack")return rect(-25,-35,50,61,"#c8a16e",12,ink,3)+rect(-17,1,34,20,"#e4b976",4,ink,2)+P("M-10 -35 Q0 -51 10 -35","none",ink,3);

 if(k==="photo")return photo();
 if(k==="flower")return flower(t);
 if(k==="coin")return ellipse(0,0,12,8,"#e5bb70","#8d704c",2)+ellipse(0,0,7,4,"none","#ac8a53",1);
 if(k==="jar")return rect(-23,-43,46,49,"#d5dfd899",9,"#81969c",2)+rect(-25,-48,50,8,"#a48974",3)+ellipse(-8,-4,10,5,"#d7b066","#ac8a53",1)+ellipse(7,-10,9,5,"#e8c17a","#ac8a53",1)+line([[-17,-35],[-17,-18]],"#f6f2e3",3);
 if(k==="grave")return P("M-62 0 L-62 -107 Q-62 -163 0 -167 Q62 -163 62 -107 L62 0Z","#8e9ba2","#5a6773",4)+P("M-50 -6 L-50 -105 Q-50 -151 0 -153 Q50 -151 50 -105 L50 -6","#aab7b8")+rect(-76,-4,152,16,"#78858d",3)+group(0,-100,.62,photo())+line([[-22,-66],[22,-66]],"#75828c",3)+line([[-16,-54],[16,-54]],"#75828c",3);
 if(k==="bouquet")return group(-20,-5,.8,flower(t),-22)+group(0,-18,1,flower(t))+group(20,0,.8,flower(t),22)+P("M-23 5 L0 50 L23 5Z","#d8c5aa",ink,1);
 return "";
}
// Rig coordinates relative to the character's feet. Poses are interpolated, not hard-swapped.
const poses={
 mouthwrite:{hip:[0,-87],chest:[22,-143],head:[55,-190],feet:[[-26,0],[35,0]],knees:[[-25,-47],[35,-47]],elbows:[[-20,-120],[50,-120]],hands:[[-20,-95],[55,-95]]},
 footdraw:{hip:[-13,-27],chest:[-21,-100],head:[-12,-161],feet:[[-43,-1],[76,-1]],knees:[[-55,-24],[38,-22]],elbows:[[-40,-70],[25,-70]],hands:[[-45,-25],[35,-25]]},
 kick:{hip:[-5,-103],chest:[-13,-173],head:[-18,-236],feet:[[-24,0],[67,-12]],knees:[[-25,-52],[25,-55]],elbows:[[-35,-135],[38,-135]],hands:[[-40,-100],[42,-100]]},
 cradle:{hip:[0,-91],chest:[-5,-166],head:[-1,-228],feet:[[-35,0],[38,0]],knees:[[-34,-42],[38,-42]],elbows:[[-48,-131],[53,-131]],hands:[[-24,-113],[42,-108]]},
 write:{hip:[0,-87],chest:[11,-153],head:[29,-213],feet:[[-23,0],[36,0]],knees:[[-23,-47],[36,-47]],elbows:[[-30,-111],[46,-133]],hands:[[-9,-89],[70,-114]]},
 stack:{hip:[-9,-48],chest:[9,-114],head:[26,-176],feet:[[-57,0],[51,0]],knees:[[-22,-8],[28,-34]],elbows:[[-22,-80],[48,-75]],hands:[[8,-43],[67,-38]]},
 hug:{hip:[0,-49],chest:[13,-119],head:[31,-180],feet:[[-55,0],[42,0]],knees:[[-20,-5],[30,-38]],elbows:[[-10,-82],[57,-104]],hands:[[22,-68],[83,-114]]},
 stand:{hip:[0,-105],chest:[0,-174],head:[0,-237],feet:[[-30,0],[28,0]],knees:[[-17,-52],[18,-52]],elbows:[[-39,-138],[39,-138]],hands:[[-44,-100],[45,-100]]},
 sit:{hip:[-12,-66],chest:[-18,-143],head:[-25,-206],feet:[[-33,0],[48,0]],knees:[[20,-60],[48,-56]],elbows:[[-49,-109],[15,-115]],hands:[[-6,-80],[24,-89]]},
 kneel:{hip:[-8,-44],chest:[8,-117],head:[22,-178],feet:[[-62,0],[56,0]],knees:[[-25,0],[31,-42]],elbows:[[-10,-72],[43,-89]],hands:[[24,-38],[74,-40]]},
 lean:{hip:[-12,-43],chest:[12,-115],head:[30,-175],feet:[[-56,0],[42,0]],knees:[[-15,-10],[35,-35]],elbows:[[-17,-73],[47,-89]],hands:[[8,-42],[39,-56]]},
 offer:{hip:[0,-105],chest:[0,-174],head:[4,-237],feet:[[-30,0],[28,0]],knees:[[-17,-52],[18,-52]],elbows:[[-37,-139],[40,-155]],hands:[[-46,-100],[88,-148]]},
 count:{hip:[-10,-66],chest:[-16,-143],head:[-3,-203],feet:[[-30,0],[48,0]],knees:[[18,-60],[48,-56]],elbows:[[-35,-114],[30,-119]],hands:[[10,-106],[65,-109]]}
};
function rig(p,t){if(p!=="walk")return poses[p];const z=Math.sin(t*6),l=Math.max(0,Math.cos(t*6))*15,r=Math.max(0,-Math.cos(t*6))*15;return {...poses.stand,hip:[0,-105-Math.abs(z)*3],chest:[5,-174-Math.abs(z)*3],head:[8,-237-Math.abs(z)*3],knees:[[z*19-12,-54-l],[-z*19+12,-54-r]],feet:[[z*37-10,-l],[-z*37+10,-r]],elbows:[[-32-z*13,-138],[32+z*13,-138]],hands:[[-42-z*22,-102],[42+z*22,-102]]};}
function blend(a,b,q){const out={};for(const k of Object.keys(a))out[k]=typeof a[k][0]==="number"?a[k].map((n,i)=>mix(n,b[k][i],q)):a[k].map((p,i)=>p.map((n,j)=>mix(n,b[k][i][j],q)));return out;}
// Root motion, pose constraints and grip targets are shared by renderer and props.
export function actorRig(a,t,p,scene){
 const walk=a.pose==="walk"||a.next==="walk",moving=a.x!==a.toX||a.y!==a.toY;
 const u=walk&&moving?clamp(p/(a.next==="walk"?1:a.at)):ease(p),q=ease((p-a.at+.06)/.12);
 let x=mix(a.x,a.toX,u),y=mix(a.y,a.toY,u);
 const r=blend(rig(a.pose,t),rig(a.next,t),q);
 const hand=p>=a.at?a.after:a.hand;
 const seated=["sit","count","cradle","write","mouthwrite"].includes(a.pose),nextSeated=["sit","count","cradle","write","mouthwrite"].includes(a.next),sitWeight=seated?(nextSeated?1:1-q):nextSeated?q:0;
 const seat=a.seat||(scene?.bg==="bedroom"&&seated?[a.x,848]:scene?.bg==="table"&&seated?[a.x,858]:null);
 if(seat&&sitWeight>0){const sx=seat[0]-a.face*r.hip[0]*a.s,sy=seat[1]-r.hip[1]*a.s-9*a.s;x=mix(x,sx,sitWeight);y=mix(y,sy,sitWeight);}
 if(walk&&moving){
  const w=a.pose==="walk"?(a.next==="walk"?1:1-q):q;
  const travel=Math.abs(x-a.x)/a.s,dir=Math.sign(a.toX-a.x)||a.face;
  for(let i=0;i<2;i++){const foot=gaitFoot(travel,84,i*.5);r.feet[i]=[mix(r.feet[i][0],a.face*dir*foot.x,w),mix(r.feet[i][1],foot.y,w)];}
  const edge=smoothstep(Math.min(travel,Math.max(0,Math.abs(a.toX-a.x)/a.s-travel))/25);
  r.hip[1]-=2.5*Math.sin(travel/84*Math.PI*2)**2*edge*w;
 }
 if(a.contact){const contactWeight=a.pose==="lean"?1:a.next==="lean"?q:0;if(contactWeight){const hx=a.contact[0]-a.face*(r.head[0]+47)*a.s,hy=a.contact[1]-r.head[1]*a.s;x=mix(x,hx,contactWeight);y=mix(y,hy,contactWeight);}}
 if(["photo","flower","ultrasound","newborn","drawing","book","blocks"].includes(hand)){
  const photo=["photo","ultrasound","drawing","book","newborn"].includes(hand),holding=photo?[r.chest[0]+27,r.chest[1]+48]:[r.chest[0]+27,r.chest[1]+40];
  if(a.pose!=="offer"&&a.next!=="offer"){r.hands[1]=holding;r.hands[0]=[holding[0]-38,holding[1]+8];}
 }
 if(a.pose==="count"&&q<.9){r.hands[0][0]+=Math.sin(t*3.4)*10;r.hands[0][1]-=Math.max(0,Math.sin(t*3.4))*10;}
 const activeHand=a.missingArm==="right"?0:1;
 if(a.reach){const rq=a.reachTo?ease((p-a.reachAt+.24)/.48):0,tar=a.reach.map((n,i)=>mix(n,a.reachTo?.[i]??n,rq)),reach=[(tar[0]-x)/(a.s*a.face),(tar[1]-y)/a.s],w=a.pose==="offer"?1-q*.5:a.next==="offer"?q:1;r.hands[activeHand]=r.hands[activeHand].map((n,i)=>mix(n,reach[i],w));}
 if(a.pose==="write"){r.hands[activeHand][0]+=Math.sin(t*7)*5;r.hands[activeHand][1]+=Math.sin(t*11)*2;}
 if(hand==="newborn"||hand==="newbornNoArms"){const sway=Math.sin(t*1.8)*2.5;r.hands[0]=[-36,-112+sway];r.hands[1]=[44,-105+sway];r.head[0]+=Math.sin(t*.9)*2;r.head[1]+=Math.sin(t*1.8)*1.4;}
 if(a.missingArm==="right"&&!a.reach&&hand!=="none")r.hands[0]=[...r.hands[1]];
 if(a.pose==="mouthwrite"){r.head[0]+=Math.sin(t*5)*5;r.head[1]+=Math.sin(t*8)*1.3;r.chest[0]+=Math.sin(t*5)*1.8;}
 if(a.pose==="footdraw"){r.feet[1]=[72+Math.sin(t*3.5)*12,-4+Math.sin(t*5)*3];r.head[0]+=Math.sin(t*2)*2;}
 if(a.next==="kick"){const pulse=Math.max(0,1-Math.abs(p-.60)/.20);r.feet[1]=[mix(r.feet[1][0],76,ease(pulse)),mix(r.feet[1][1],-10,ease(pulse))];if(p>.8)r.feet[1]=[mix(r.feet[1][0],28,ease((p-.8)/.2)),mix(r.feet[1][1],0,ease((p-.8)/.2))];}
 for(let i=0;i<2;i++){
  const hip=[r.hip[0]+(i?6:-6),r.hip[1]],shoulder=[r.chest[0]+(i?15:-15),r.chest[1]+3];
  const bend=sitWeight>.5?(i?-1:1):(i?1:-1),leg=solveLimb(hip,r.feet[i],60,57,bend),arm=solveLimb(shoulder,r.hands[i],51,50,i?-1:1);
  r.knees[i]=leg.joint;r.feet[i]=leg.end;r.elbows[i]=arm.joint;r.hands[i]=arm.end;
 }
 const world=v=>[x+v[0]*a.s*a.face,y+v[1]*a.s];
 return {x,y,r,hand,activeHand,kickFoot:world([r.feet[1][0]+19,r.feet[1][1]]),grip:world([r.hands[activeHand][0]+5,r.hands[activeHand][1]-5]),head:world(r.head)};
}
const smoothstep=x=>ease(x);
function character(a,t,p,scene,index){
 const {x,y,r,hand,head,activeHand}=actorRig(a,t,p,scene);
 const old=a.role==="elder",mother=a.role==="mother",child=a.role==="child",doctor=a.role==="doctor",shirt=old?"#7c8d9c":a.role==="seller"?"#b88674":mother?"#bb7e90":child?"#6395a8":doctor?"#e7e9df":"#839783";
 let b=ellipse(0,4,58,11,"#26313b30");
 const seated=["sit","cradle","write","count"].includes(a.pose)&&["sit","cradle","write","count"].includes(a.next);
 let limbs="";
 for(let i=0;i<2;i++){const h=[r.hip[0]+(i?6:-6),r.hip[1]],k=r.knees[i],foot=r.feet[i];limbs+=line([h,k,foot],ink,child?13:15)+line([h,k,foot],"#596775",child?9:11)+ellipse(foot[0]+(i?5:-5),foot[1],17,8,a.pose==="footdraw"&&i===1?paper:"#4e4950",ink,2)+line([[foot[0]-8,foot[1]+4],[foot[0]+11,foot[1]+4]],"#a49da0",1.5);}
 for(let i=0;i<2;i++){if(a.missingArm==="both"||a.missingArm===(i?"right":"left"))continue;limbs+=line([[r.chest[0]+(i?15:-15),r.chest[1]+3],r.elbows[i],r.hands[i]],ink,9)+line([[r.chest[0]+(i?15:-15),r.chest[1]+3],r.elbows[i],r.hands[i]],shirt,6)+ellipse(...r.hands[i],7,7,paper,ink,2)}
 const [hx,hy]=r.hip,[cx,cy]=r.chest,[ex,ey]=r.head;
 limbs+=P("M"+f(cx-24)+" "+f(cy-7)+" Q"+f(cx)+" "+f(cy-18)+" "+f(cx+25)+" "+f(cy-7)+" L"+f(hx+23)+" "+f(hy+5)+" Q"+f(hx)+" "+f(hy+14)+" "+f(hx-23)+" "+f(hy+5)+"Z",shirt,ink,3);
 if(a.pregnant)limbs+=ellipse(cx+17,hy-15,35,34,shirt,ink,3);
 if(a.missingArm!=="none"){for(const side of a.missingArm==="both"?[-1,1]:[a.missingArm==="left"?-1:1])limbs+=ellipse(cx+side*21,cy+8,7,10,shirt,ink,2);}
 if(doctor)limbs+=line([[cx-17,cy+7],[cx,hy-9],[cx+17,cy+7]],"#8a9a9e",2)+rect(cx+8,cy+24,12,9,"#7b9eaa",1);
 if(old)limbs+=line([[cx-25,cy+1],[cx+26,cy+9]],"#c29879",11)+P("M"+f(cx+14)+" "+f(cy+7)+" l12 45 l-13 8 l-12 -48Z","#b77e69",ink,1);
 let face=ellipse(0,0,47,47,paper,ink,4);
 if(old){face+=P("M-43 -10 Q-50 -42 -24 -44 Q-17 -54 -8 -44 Q4 -51 11 -43 Q29 -48 41 -21 Q27 -30 16 -31 Q-3 -39 -22 -30Z","#c5c0b8",ink,2)+line([[-35,18],[-31,25]],"#aaa6a3",2)+line([[30,18],[33,25]],"#aaa6a3",2)}
 else if(mother){face+=ellipse(39,-30,17,20,"#68525b",ink,2)+P("M-44 -6 Q-51 -47 -13 -46 Q38 -57 46 -12 Q25 -22 12 -33 Q-11 -12 -44 -6Z","#68525b",ink,2)+ellipse(-30,29,3,4,"#e8bc74",ink,1);}
 else if(child)face+=P("M-43 -13 Q-40 -45 -18 -43 Q-7 -57 5 -43 Q28 -53 44 -20 Q14 -27 0 -33 Q-23 -18 -43 -13Z","#68525b",ink,2);
 else face+=P("M-44 -6 Q-51 -47 -13 -46 Q38 -57 46 -12 Q17 -32 -2 -22 Q-25 -15 -44 -6Z","#67535a",ink,2);
 const blink=(t%3.7)>3.57,em=ease((p-a.moodAt+.10)/.20),sad=mix(["sad","grief"].includes(a.mood)?1:a.mood==="tender"?.35:0,["sad","grief"].includes(a.moodTo)?1:a.moodTo==="tender"?.35:0,em),mood=p>=a.moodAt?a.moodTo:a.mood,g=a.look?gazeVector(head,a.look):hand==="photo"||hand==="flower"?[2,4]:[2,0];
 face+=ellipse(-16+g[0]*a.face,-2+g[1],4,blink?1:mood==="grief"?3:6,ink)+ellipse(16+g[0]*a.face,-2+g[1],4,blink?1:mood==="grief"?3:6,ink);
 face+=line([[-24,-17+sad*3],[-9,-17-sad*4]],ink,3)+line([[9,-17-sad*4],[24,-17+sad*3]],ink,3);
 if(old){face+=ellipse(-16,-1,12,10,"none","#807a76",2)+ellipse(16,-1,12,10,"none","#807a76",2)+line([[-4,-1],[4,-1]],"#807a76",2)}
 face+=P("M-12 19 Q0 "+f(28-18*sad)+" 12 19","none",ink,3);
 if(a.tear&&p>=a.tearAt){const d=((p-a.tearAt)*scene.seconds*.55)%1;face+=ellipse(24,9+d*23,3,5,"#92bdd3")}
 if(a.pose==="mouthwrite")face+=line([[8,20],[33,48]],ink,5)+line([[8,20],[31,45]],"#e0b15a",3)+P("M31 45 L34 50 L28 46Z","#725f50");
 limbs+=group(ex,ey,1,face,a.tilt+Math.sin(t*1.4)*1.5);
 if(a.pose==="footdraw"){const foot=r.feet[1];limbs+=line([[foot[0]+7,foot[1]-1],[foot[0]+27,foot[1]+22]],ink,5)+line([[foot[0]+7,foot[1]-1],[foot[0]+25,foot[1]+20]],"#d17c8b",3)+ellipse(foot[0]+5,foot[1],8,5,paper,ink,1);}
 if(a.missingArm!=="both"&&hand!=="none"&&!scene.props.some(o=>o.kind===hand&&(o.fromActor===index||o.toActor===index)&&p>=o.from&&p<=o.until)){
 if(hand==="newborn"||hand==="newbornNoArms"){const center=[(r.hands[0][0]+r.hands[1][0])/2,(r.hands[0][1]+r.hands[1][1])/2-17];limbs+=group(center[0],center[1],.99,prop(hand,t),-10+Math.sin(t*1.8)*2);for(let i=0;i<2;i++)limbs+=ellipse(...r.hands[i],9,6,paper,ink,2);}
 else {const h=r.hands[activeHand];limbs+=group(h[0]+5,h[1]-5,["photo","ultrasound","drawing","book"].includes(hand)?.95:hand==="flower"?1.1:.65,prop(hand,t),hand==="photo"?-8:0);limbs+=ellipse(h[0],h[1],6,6,paper,ink,1.5);}
 }
 return group(x,y,a.s,b+'<g data-role="'+a.role+'" data-missing-arm="'+a.missingArm+'" transform="scale('+a.face+' 1)">'+limbs+'</g>');
}
function windowShape(x,y,w,h){return rect(x,y,w,h,"#b9c5c7",5,"#6f777b",5)+rect(x+8,y+8,w-16,h-16,"#9dabb9",3)+P("M"+(x+10)+" "+(y+h*.75)+" Q"+(x+w*.35)+" "+(y+h*.45)+" "+(x+w-10)+" "+(y+h*.68)+" L"+(x+w-10)+" "+(y+h-10)+" L"+(x+10)+" "+(y+h-10)+"Z","#778995")+line([[x+w/2,y+3],[x+w/2,y+h-3]],"#e2d8c8",7)+line([[x+3,y+h*.5],[x+w-3,y+h*.5]],"#e2d8c8",7)}
function tree(x,y,s,t){return group(x,y,s,P("M-10 0 Q-14 -88 0 -156 Q8 -101 13 0Z","#766d6d")+line([[0,-100],[-47,-151]],"#766d6d",12)+line([[1,-115],[42,-162]],"#766d6d",10)+ellipse(-34,-161,62,54,"#899b91")+ellipse(25,-176,68,65,"#7f9289")+ellipse(2,-204,63,55,"#97a69a"),Math.sin(t*.6)*.8)}
function familyBackground(s,t,p){
 const hospital=["clinic","maternity"].includes(s.bg),outdoor=s.bg==="playground",school=s.bg==="classroom";
 let b=rect(0,0,720,1280,outdoor?"url(#sky)":hospital?"url(#hospitalWall)":"url(#homeWall)");
 if(outdoor){
  b+=ellipse(568,225,65,65,"#f4d291")+P("M0 640 Q185 492 360 645 Q550 505 720 600 L720 1280 L0 1280Z","#9eb6a1")+tree(88,710,1.4,t)+tree(625,735,1.2,t)+P("M0 915 Q380 830 720 925 L720 1280 L0 1280Z","#b1ad92");
  b+=P("M0 1030 Q380 1010 720 1030 L720 1280 L0 1280Z","#95ad92")+line([[0,1085],[720,1085]],"#e0e5d2",3)+line([[500,1040],[500,915],[690,915],[690,1040]],"#f5edda",7)+line([[500,915],[540,945],[690,945]],"#f5edda",3)+line([[540,945],[540,1040]],"#d9dfcf",2)+line([[440,848],[528,480],[610,848]],"#6d8790",15)+line([[528,480],[686,480]],"#6d8790",15)+line([[600,489],[600,720]],"#786e69",4)+line([[650,489],[650,720]],"#786e69",4)+rect(585,719,80,12,"#bb8d73",5);
  return b;
 }
 b+=rect(0,730,720,550,hospital?"#a9bac2":"#ac9787")+rect(0,720,720,13,hospital?"#89a5b0":"#b49c89");
 for(let i=0;i<9;i++)b+=line([[0,770+i*60],[720,770+i*60]],hospital?"#9bb0b9":"#9b897c",2);
 b+=windowShape(410,155,240,300)+P("M418 466 L648 466 L715 870 L370 870Z",hospital?"#f9f8e833":"#fff0cd44");
 if(hospital){
  b+=rect(44,188,246,320,"#f8f6ee",5,"#8fa7b0",4)+rect(63,207,208,210,"#a7c1ca",3)+rect(137,248,56,130,"#f3f5ed",3)+rect(100,285,130,56,"#f3f5ed",3)+line([[94,453],[240,453]],"#a3b7bc",5);
  if(s.bg==="clinic")b+=rect(36,684,325,142,"#9cb4c0",12,ink,3)+rect(55,658,308,58,"#f6f1e5",14,ink,2)+rect(55,824,306,17,"#6c8b98",4)+rect(65,841,15,87,"#718f9b",3)+rect(335,841,15,87,"#718f9b",3);
  if(s.bg==="maternity"){b+=rect(94,596,238,238,"#91aab5",18,"#657c88",3)+rect(106,611,213,212,"#aec5ce",15)+rect(98,828,236,24,"#7c9aa8",8,ink,2)+rect(118,852,15,126,"#657c88",3)+rect(299,852,15,126,"#657c88",3);}
  if(s.bg==="clinic"){b+=rect(456,546,184,137,"#748a96",10,ink,4)+rect(468,558,160,112,"#334651",5)+group(548,609,1.45,prop("ultrasound",t))+line([[548,686],[548,790]],"#718f9b",10)+rect(495,785,105,12,"#718f9b",5);}
  else b+=rect(458,604,195,153,"#bdcfd2",8,"#829ca7",3)+rect(470,614,171,96,"#eef0e8",10)+rect(482,753,12,140,"#829ca7",3)+rect(617,753,12,140,"#829ca7",3);
 }else if(school){
  b+=rect(35,205,320,250,"#668d86",5,"#8d7667",8)+line([[70,260],[180,260]],"#e2e3cf",4)+line([[70,300],[295,300]],"#e2e3cf",4)+line([[70,340],[245,340]],"#e2e3cf",4)+rect(93,766,498,28,"#b58d66",5,ink,2)+rect(117,793,16,180,"#896e5f",3)+rect(552,793,16,180,"#896e5f",3)+rect(176,835,125,18,"#947766",4)+rect(181,853,12,99,"#947766",2)+rect(280,853,12,99,"#947766",2);
 }else {
  b+=rect(50,285,180,237,"#b5977c",5)+rect(62,300,156,97,"#d8c4a8",2)+group(115,347,.9,prop("blocks",t))+group(184,345,.75,prop("book",t))+rect(62,412,156,97,"#d8c4a8",2)+group(133,461,.9,prop("ball",t));
  b+=ellipse(350,1060,294,117,"#cab1a9")+ellipse(350,1060,258,92,"none","#ae8f88",3);
  if(s.bg==="familyroom")b+=rect(44,656,222,190,"#9e8791",18,ink,3)+rect(54,799,205,54,"#b598a4",13)+rect(68,851,13,72,"#7a6467",2)+rect(229,851,13,72,"#7a6467",2);
 }
 return b;
}

function background(s,t,p){
 let b="",warm=s.light==="warm",dusk=s.light==="dusk";
 if(["clinic","maternity","nursery","classroom","playground","familyroom"].includes(s.bg))return familyBackground(s,t,p);
 if(s.bg==="bedroom"||s.bg==="table"){
  b=rect(0,0,720,1280,"#dfd6c6")+rect(0,0,720,735,"url(#room)")+rect(0,735,720,545,"#9b8d82");
  for(let i=0;i<9;i++)b+=line([[0,770+i*61],[720,770+i*61]],"#8d7f77",2);
  b+=windowShape(410,164,246,330)+P("M389 147 Q414 163 428 172 L428 511 Q401 488 374 514 L374 147Z","#9d8f88")+P("M662 147 L687 147 L687 515 Q669 488 642 515 L642 173Z","#9d8f88");
  b+=rect(35,215,166,112,"#776b65",4)+rect(45,225,146,92,"#c1b7a3",2)+group(118,274,.95,photo());
  if(s.bg==="bedroom"){b+=rect(35,585,320,286,"#827770",12,ink,3)+rect(48,649,366,207,"#9a9fa4",16,ink,3)+rect(60,652,158,62,"#ece3d1",15)+P("M204 715 L408 714 L408 849 L204 849Z","#7f8b97")+rect(62,850,330,25,"#6a6264",5)+rect(434,795,185,34,"#897263",3)+rect(444,825,18,135,"#74635c")+rect(590,825,18,135,"#74635c")+P("M500 795 L515 683 L565 683 L577 795Z","#a18e79")+P("M481 691 L495 635 L583 635 L599 691Z","#e2c7a1",ink,2)}
  else {b+=rect(112,767,510,33,"#947a65",4,ink,3)+rect(136,800,20,197,"#71615b")+rect(578,800,20,197,"#71615b")+rect(30,780,125,103,"#87796f",5)+rect(40,873,16,90,"#756860")+rect(133,873,16,90,"#756860")}
  b+=ellipse(360,1150,310,64,"#796c69");
  if(s.bg==="table"){for(const a of s.actors.filter(a=>a.pose==="sit"||a.pose==="count")){const [x,y]=a.seat||[a.x,858];b+=rect(x-40*a.s,y-58*a.s,16*a.s,58*a.s,"#71615b",4)+rect(x-43*a.s,y,86*a.s,10*a.s,"#8b7463",3)+rect(x-35*a.s,y+10*a.s,9*a.s,68*a.s,"#71615b",2)+rect(x+28*a.s,y+10*a.s,9*a.s,68*a.s,"#71615b",2);}}
 }else if(s.bg==="shop"){
  b=rect(0,0,720,1280,"#bdc5cb")+rect(0,760,720,520,"#8f9ca5")+rect(0,838,720,16,"#dae0dc");
  b+=rect(38,196,650,604,"#c3ae9b",4,ink,4)+rect(60,250,606,125,"#a07879",5);
  for(let i=0;i<8;i++)b+=rect(61+i*75,250,37,125,"#d6b6a5",5);
  b+=rect(78,390,267,350,"#778895",4,ink,4)+rect(94,411,235,310,"#a4b5bc",3)+rect(390,389,250,405,"#777a82",5,ink,4)+rect(407,410,215,368,"#a79a8c",3);
  for(let i=0;i<3;i++)b+=group(145+i*66,570,.9,prop("bouquet",t));
  b+=rect(105,620,211,18,"#82776f",3)+rect(446,714,170,21,"#81685d",3)+rect(460,735,142,61,"#a08b75",3);
  for(let i=0;i<5;i++)b+=ellipse(65+i*143,1060+(i%2)*55,67,8,"#c9d0d555");
 }else {
  b=rect(0,0,720,1280,dusk?"url(#dusk)":"url(#sky)");
  if(dusk)b+=ellipse(555,350,75,75,"#f4d09888");
  b+=P("M0 595 Q170 485 355 590 Q530 470 720 565 L720 1280 L0 1280Z",dusk?"#9a9a8d":"#a7b3a9")+P("M0 700 Q180 600 380 725 Q555 610 720 680 L720 1280 L0 1280Z",dusk?"#747f79":"#849991");
  b+=tree(87,751,1.2,t)+tree(634,777,1,t)+tree(280,652,.55,t);
  b+=P("M260 700 Q410 820 260 1280 L540 1280 Q470 1050 355 700Z",dusk?"#a89a89":"#b9b8ad");
  if(s.bg!=="path"){for(let i=0;i<5;i++){const x=65+i*145,y=765+(i%2)*57;b+=group(x,y,.40,prop("grave",t));}b+=P("M0 1055 Q350 992 720 1045 L720 1280 L0 1280Z",dusk?"#777f76":"#809189");}
  for(let i=0;i<34;i++){const x=(i*113+19)%720,y=830+(i*83)%440;b+=line([[x,y],[x-4,y-11],[x,y-3],[x+5,y-8]],dusk?"#65736c":"#6d877a",2)}
 }
 return b;
}
export function storyFrame(s,t,hd=false){
 const p=clamp(t/s.seconds),q=ease(p),[cx,cy,z]=s.camera.map((n,i)=>mix(n,s.cameraTo[i],q)),w=720/z,h=1280/z;
 const view=[clamp(cx-w/2,0,720-w),clamp(cy-h/2,0,1280-h),w,h].map(f).join(" ");
 let out='<svg xmlns="http://www.w3.org/2000/svg" width="'+(hd?1080:720)+'" height="'+(hd?1920:1280)+'" viewBox="'+view+'"><defs><linearGradient id="hospitalWall" x2="0" y2="1"><stop stop-color="#f1f5ef"/><stop offset="1" stop-color="#a8c1ce"/></linearGradient><linearGradient id="homeWall" x2="0" y2="1"><stop stop-color="#f5e9d4"/><stop offset="1" stop-color="#cdb4a1"/></linearGradient><linearGradient id="room" x2="0" y2="1"><stop stop-color="#d9d4c9"/><stop offset="1" stop-color="#b6aa9f"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#8196a9"/><stop offset=".8" stop-color="#d2d4c9"/></linearGradient><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#7b8da4"/><stop offset=".48" stop-color="#e3bd9a"/><stop offset="1" stop-color="#c2a99c"/></linearGradient><radialGradient id="v"><stop offset=".6" stop-color="#26313b" stop-opacity="0"/><stop offset="1" stop-color="#26313b" stop-opacity=".25"/></radialGradient></defs>';
 out+=background(s,t,p);
 const rigs=s.actors.map(a=>actorRig(a,t,p,s));
 const items=[...s.actors.map((a,i)=>({y:rigs[i].y,body:character(a,t,p,s,i)})),...s.props.filter(a=>p>=a.from&&p<=a.until).map(a=>{if(a.kind==="football"&&a.fromActor!==null){const release=.60,hit=actorRig(s.actors[a.fromActor],release*s.seconds,release,s).kickFoot,m=ease((p-release)/(1-release)),xx=mix(hit[0]+25*a.s,a.toX,m),yy=mix(hit[1],a.toY,m)-Math.sin(m*Math.PI)*45;return {y:yy+80,body:group(xx,yy,a.s,prop(a.kind,t),m*540)};}const m=ease((p-a.from)/((a.until-a.from)*a.turn)),start=a.fromActor===null?[a.x,a.y]:rigs[a.fromActor].grip,end=a.toActor===null?[a.toX,a.toY]:rigs[a.toActor].grip;return {y:Math.max(a.fromActor===null?0:rigs[a.fromActor].y,a.toActor===null?0:rigs[a.toActor].y,mix(start[1],end[1],m))+1,body:group(mix(start[0],end[0],m),mix(start[1],end[1],m),a.s,prop(a.kind,t,p),a.rot)}})];
 for(const a of items.sort((a,b)=>a.y-b.y))out+=a.body;
 if(s.rain){for(let i=0;i<65;i++){const x=(i*103.7+t*54)%760-20,y=(i*211.3+t*390)%1320-40;out+=line([[x,y],[x-11,y+35]],"#e0ebf4a0",1.8)}}
 out+=rect(0,0,720,1280,"url(#v)");
 const fade=.22*(1-ease(t/.20))+.22*ease((t-s.seconds+.24)/.24);if(fade>.001)out+=rect(0,0,720,1280,"#30303c"+Math.round(fade*255).toString(16).padStart(2,"0"));
 return out+"</svg>";
}
export function validateSilentStory(a){
 if(a?.visualMode!=="stickman"||a.storyBible!==STORY_MARKER||typeof a.requestId!=="string"||!/^[a-f0-9-]{36}$/i.test(a.requestId)||typeof a.title!=="string"||a.title.trim().length<3||a.title.length>160||!Array.isArray(a.scenes)||a.scenes.length<3||a.scenes.length>10)throw Error("Solicitud muda inválida.");
 const scenes=a.scenes.map(s=>{if(typeof s.narration!=="string"||s.narration.length<8||s.narration.length>360||typeof s.imagePrompt!=="string"||s.imagePrompt.length>650)throw Error("Dirección de escena muda inválida.");let raw;try{raw=JSON.parse(s.imagePrompt)}catch{throw Error("JSON de escena muda inválido.");}return {speech:"",direction:s.narration,story:validateStoryScene(raw)}});
 const seconds=scenes.reduce((n,s)=>n+s.story.seconds,0);if(seconds<5||seconds>60)throw Error("Duración muda fuera de 5–60 segundos.");
 const caption=a.caption??"";if(typeof caption!=="string"||caption.length>2500)throw Error("Descripción inválida.");
 return {requestId:a.requestId.toLowerCase(),title:a.title.trim(),caption,visualMode:"stickman",silent:true,narration:"",voiceId:"silent",scenes};
}
export async function renderSilentStory(spec,dir,{command,duration,progress}){
 const clips=[],timeline=[];let total=0;
 for(let i=0;i<spec.scenes.length;i++){
  const s=spec.scenes[i].story,file=path.join(dir,"silent-"+i+".mp4");
  progress("Escena "+(i+1)+"/"+spec.scenes.length+": actuación vectorial sin audio");
  await renderSVGClip(t=>storyFrame(s,t,true),s.seconds,file,{width:1080,height:1920});
  clips.push(file);timeline.push({start:total,end:total+s.seconds});total+=s.seconds;
 }
 const list=path.join(dir,"silent-clips.txt"),video=path.join(dir,"directed.mp4");
 await writeFile(list,clips.map(p=>"file '"+p+"'").join("\n")+"\n");
 progress("Montando historia muda y verificando MP4");
 await command("ffmpeg",["-y","-f","concat","-safe","0","-i",list,"-map","0:v:0","-an","-c:v","copy","-movflags","+faststart",video],120000);
 await command("ffmpeg",["-v","error","-xerror","-i",video,"-map","0:v:0","-f","null","-"],120000);
 const size=(await stat(video)).size,actual=await duration(video);
 if(size<25000||size>50*1024*1024||Math.abs(actual-total)>.1)throw Error("MP4 mudo fuera del estándar.");
 const hash=createHash("sha256");for await(const chunk of createReadStream(video))hash.update(chunk);
 return {video,bytes:size,duration:actual,sha256:hash.digest("hex"),timeline,width:1080,height:1920};
}
