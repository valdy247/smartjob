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

function sceneSvg(t,states,camera="wide",story="lottery"){
 const fmt=n=>Number(n.toFixed(2));
 const palette=[{skin:"#efb17b",shade:"#c97e57",hair:"#302833",shirt:"#287b91",dark:"#19596d",pants:"#29384d",shoe:"#25303d"},{skin:"#efb17f",shade:"#cb815c",hair:"#49302f",shirt:"#e77766",dark:"#ba4f52",pants:"#514663",shoe:"#78475b"}];
 const defs=`<defs>
 <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f9e5c9"/><stop offset="1" stop-color="#e8c39b"/></linearGradient>
 <linearGradient id="sofa" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#548e88"/><stop offset="1" stop-color="#30645f"/></linearGradient>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#90cddd"/><stop offset="1" stop-color="#f9e4af"/></linearGradient>
 <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b87a5d"/><stop offset="1" stop-color="#7c5045"/></linearGradient>
 <radialGradient id="roomLight" cx=".72" cy=".22" r=".82"><stop stop-color="#fff6db" stop-opacity=".42"/><stop offset="1" stop-color="#915d49" stop-opacity=".07"/></radialGradient>
 <linearGradient id="skin0" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd1a1"/><stop offset=".62" stop-color="#efb17b"/><stop offset="1" stop-color="#d99265"/></linearGradient><linearGradient id="skin1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffd3a6"/><stop offset=".65" stop-color="#efb17f"/><stop offset="1" stop-color="#df9b70"/></linearGradient>
 <linearGradient id="shirt0" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#4197a5"/><stop offset=".62" stop-color="#287b91"/><stop offset="1" stop-color="#246477"/></linearGradient><linearGradient id="shirt1" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f79583"/><stop offset=".6" stop-color="#e77766"/><stop offset="1" stop-color="#c65955"/></linearGradient>
 <clipPath id="windowClip"><rect x="390" y="120" width="242" height="316" rx="10"/></clipPath>
 </defs>`;
 const bg=`<g id="background">
 <rect width="720" height="1280" fill="#d7c7aa"/>
 <path d="M0 0H720V985H0Z" fill="#e7d7bb"/>
 <path d="M0 0H126V950L0 1030Z" fill="#c8b49b"/>
 <path d="M720 0H635V950L720 1030Z" fill="#c3ad94"/>
 <path d="M126 0H635V950H126Z" fill="url(#wall)"/>
 <path d="M0 985L126 950H635L720 985V1280H0Z" fill="#95664d"/>
 <path d="M0 1040L720 1040M0 1130H720M0 1250H720M60 1280L242 950M315 1280L350 950M630 1280L490 950" stroke="#c49a74" stroke-width="3" opacity=".55"/>
 <path d="M0 984L126 942H635L720 984" stroke="#906b52" stroke-width="14" fill="none"/>
 <rect x="148" y="190" width="272" height="770" rx="5" fill="#59483d"/>
 <rect x="160" y="202" width="248" height="750" fill="#a87650" stroke="#75533e" stroke-width="4"/>
 <rect x="181" y="229" width="206" height="314" rx="6" fill="#8e6148" stroke="#c59b71" stroke-width="5"/>
 <rect x="195" y="243" width="178" height="286" rx="3" fill="#a97b57" stroke="#75543e" stroke-width="3"/>
 <rect x="181" y="565" width="206" height="350" rx="6" fill="#8e6148" stroke="#c59b71" stroke-width="5"/>
 <rect x="195" y="579" width="178" height="322" rx="3" fill="#aa7c59" stroke="#75543e" stroke-width="3"/>
 <circle cx="365" cy="603" r="16" fill="#d7b877" stroke="#8f713d" stroke-width="3"/><path d="M365 603h-30" stroke="#e8d19b" stroke-width="9" stroke-linecap="round"/>
 <rect x="454" y="217" width="157" height="252" rx="78" fill="#9f7853" stroke="#755b47" stroke-width="4"/>
 <rect x="465" y="228" width="135" height="230" rx="68" fill="#a8b9b7"/>
 <path d="M480 382L563 249M484 417L590 254" stroke="#dce7df" stroke-width="12" opacity=".55"/>
 <path d="M453 757H635V776H453Z" fill="#b7845d" stroke="#77553f" stroke-width="3"/>
 <path d="M468 776V959M620 776V959" stroke="#6f5141" stroke-width="14"/><path d="M465 866H623" stroke="#906a50" stroke-width="7"/>
 <path d="M548 715Q535 665 555 626M563 715Q587 667 584 638" stroke="#557b60" stroke-width="5" fill="none"/>
 <path d="M550 665Q519 644 529 626Q559 628 550 665M579 664Q604 637 594 619Q568 631 579 664" fill="#73977b"/>
 <path d="M533 706H583L575 754H542Z" fill="#b97059" stroke="#8e5543" stroke-width="3"/>
 <path d="M470 744Q495 737 518 744L511 754H477Z" fill="#d2b06e"/>
 <ellipse cx="365" cy="1080" rx="286" ry="85" fill="#704b43" opacity=".36"/>
 <path d="M115 1025L600 1025L667 1178H55Z" fill="#667d79" stroke="#405b58" stroke-width="5"/>
 <path d="M143 1044H579L622 1158H98Z" fill="none" stroke="#a4b5a1" stroke-width="5"/>
 <path d="M340 0V117" stroke="#826b50" stroke-width="5"/>
 <path d="M296 117H384L405 170H275Z" fill="#edc888" stroke="#a58051" stroke-width="3"/>
 <ellipse cx="340" cy="170" rx="65" ry="9" fill="#f4dba0"/>
 <path d="M0 0H720V985H0Z" fill="url(#roomLight)" opacity=".35"/>
 </g>`;
 function actor(k,a){
  const p=palette[k],female=k===1,active=!!a.active,energy=Math.max(0,Math.min(1,a.energy||0)),accent=Math.max(0,Math.min(1,a.accent||0));
  const surprise=Math.max(0,Math.min(1,a.reaction||0)), anger=Math.max(0,Math.min(1,a.anger||0)), talking=Math.max(0,Math.min(1,a.talking||0));
  const reading=female?1-smooth(2.65,3.1,t):0;const headAngle=fmt(Math.sin(t*2.6+k)*.65+talking*(Math.sin(t*5.4)*1.15+accent*2.5)+(female?7*surprise:-3*surprise)+reading*7);
  const torsoAngle=fmt(Math.sin(t*1.8+k)*.35+talking*(Math.sin(t*3.1)*.65+accent*1.15)+surprise*(female?2.5:-1));
  const breath=fmt(Math.sin(t*2.5+k)*1.4);
  const blink=Math.max(0,Math.min(1,a.blink||0)),eyeH=fmt(Math.max(1.2,(female?16:15)*(1-blink)+surprise*3*(1-blink)));
  const brow=fmt(talking*accent*4+surprise*11-anger*5);
  const shape=a.shape||"X",next=a.next||shape,blend=Math.max(0,Math.min(1,a.blend||0));
  const vis={A:[25,1.8],B:[25,7],C:[26,12],D:[27,19],E:[19,14],F:[11,14],G:[23,8],H:[24,12],X:[22,2]};
  const v=vis[shape]||vis.X,vn=vis[next]||v,rx=fmt(v[0]*(1-blend)+vn[0]*blend),ry=fmt(v[1]*(1-blend)+vn[1]*blend+surprise*8*(1-talking));
  const mouth=ry<3.4?`<path d="M${-rx} 40Q0 ${fmt(49-surprise*10-anger*16)} ${rx} 40" fill="none" stroke="#6c3c3d" stroke-width="3.5" stroke-linecap="round"/>`:`<ellipse cy="42" rx="${rx}" ry="${ry}" fill="#592e39" stroke="#773b3e" stroke-width="2"/><ellipse cx="0" cy="${fmt(42-ry*.42)}" rx="${fmt(rx*.77)}" ry="${fmt(Math.max(1,ry*.29))}" fill="#fff5e4"/><ellipse cx="0" cy="${fmt(42+ry*.54)}" rx="${fmt(rx*.50)}" ry="${fmt(Math.max(1,ry*.21))}" fill="#d88483"/>`;
  const headHair=female?`<path d="M-83 32Q-117 8-99-27Q-111-67-80-89Q-52-122-13-103Q30-126 61-99Q108-100 105-58Q132-15 102 19Q119 51 91 77L65 97Q55 60 66 11L-65 8Q-72 59-59 89Q-101 86-102 51Z" fill="${p.hair}" stroke="#352a32" stroke-width="3"/>`:`<path d="M-79-19Q-94-50-69-80Q-59-98-26-91Q-13-118 16-97Q59-115 80-85Q98-65 83-26L65-45Q42-62 8-65Q-32-56-66-48Z" fill="${p.hair}" stroke="#332a30" stroke-width="3"/>`;
  const frontHair=female?`<path d="M-80-32Q-77-90-30-87Q-53-54-68-22L-80 10ZM-29-87Q15-108 57-80Q78-66 86-31Q61-42 42-57Q21-79-4-74Z" fill="${p.hair}" stroke="#352a32" stroke-width="2"/><path d="M-73-59Q-55-85-33-82M32-85Q62-77 76-54" fill="none" stroke="#79504a" stroke-width="4" stroke-linecap="round"/><g transform="translate(81 -44)"><circle r="15" fill="#e8ac5c"/><circle cx="-8" cy="-9" r="8" fill="#eec16e"/><circle cx="9" cy="-8" r="8" fill="#eec16e"/><circle cy="2" r="5" fill="#bd7950"/></g>`:`<path d="M-80-23Q-95-58-69-82Q-48-104-22-87Q-3-109 18-96Q43-110 66-88Q94-65 80-33Q60-50 50-61Q12-44-17-64Q-46-48-66-48L-70-16Z" fill="${p.hair}" stroke="#332a30" stroke-width="3"/><path d="M-64-72Q-42-93-22-80M-8-90Q15-101 35-87M42-88Q67-86 77-62" stroke="#695259" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  const gaze=fmt((female?-1:1)*(5.5-2.8*talking)+Math.sin(t*1.8+k)*.65+reading*3);const gazeY=fmt(reading*6); const eyes=[-30,30].map((x,i)=>`<g transform="translate(${x} -13)"><ellipse rx="18" ry="${eyeH}" fill="#fff6e8" stroke="#594144" stroke-width="2"/><ellipse cx="${gaze}" cy="${1+gazeY}" rx="${fmt(7.2*(1-blink)+.4)}" ry="${fmt(Math.max(.7,eyeH*.8))}" fill="#483c35"/><circle cx="${gaze-2}" cy="${-4+gazeY}" r="${blink>.7?0:2.8}" fill="#fff"/>${female?`<path d="M${i?-15:15}-5L${i?-20:20}-11" stroke="#4d3236" stroke-width="2.5" stroke-linecap="round"/>`:""}</g><path d="M${x-17} ${fmt(-39-brow)}Q${x} ${fmt(-47-brow+anger*4)} ${x+17} ${fmt(-39-brow+surprise*3+(i?1:-1)*anger*12)}" fill="none" stroke="${p.hair}" stroke-width="${female?5:7}" stroke-linecap="round"/>`).join("");
  const hand=(x,y,side,lift)=>`<g transform="translate(${x} ${y}) scale(${side} 1) rotate(${fmt(-lift*20)})"><path d="M-10-11Q-13-5-15 1Q-18 7-14 11Q-11 13-7 8L-6 18Q-5 23-1 20L1 9L3 22Q7 25 9 20L8 8L12 18Q16 19 16 15L14 5Q20 12 22 8Q23 5 18-1L10-11Z" fill="${p.skin}" stroke="#6f4a43" stroke-width="2" stroke-linejoin="round"/><path d="M-6 2Q0 0 6 4M-2 10L-2 16M7 9L9 15" stroke="${p.shade}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`;
  // Shoulder and elbow are independent rotations; their entire SVG group moves, not scene pixels.
  const arm=(side,raise)=>{
   const sx=side*61,angle=fmt(side*(9-raise*(22+energy*10+accent*7))+Math.sin(t*2.4+k+side)*.7);
   const elbow=fmt(side*(30-raise*(85+accent*14)));
   return `<g transform="translate(${sx} 112) rotate(${angle})"><path d="M-17-6Q0-18 18-6L22 55Q0 68-22 55Z" fill="${p.dark}" stroke="#51454b" stroke-width="2.5"/><path d="M-12 54L-10 83Q0 94 12 83L12 54Z" fill="${p.skin}" stroke="#6f4a43" stroke-width="2"/><g transform="translate(0 82) rotate(${elbow})"><path d="M-11-5L-12 61Q0 71 12 61L11-5Z" fill="${p.skin}" stroke="#6f4a43" stroke-width="2"/>${female&&side===-1?phone:""}${hand(0,67,side,raise)}</g></g>`;
  };
  const raiseLeft=female?.90-.25*smooth(3,3.5,t)+.15*smooth(4.45,4.8,t):talking*(.48+accent*.22),raiseRight=female?Math.min(.9,talking*(.65+accent*.20)+surprise*.35):.16+talking*.28;const phone=`<g transform="translate(3 66) rotate(13)"><rect x="-15" y="-42" width="30" height="56" rx="5" fill="#323c47" stroke="#202a34" stroke-width="2"/><rect x="-12" y="-38" width="24" height="44" rx="3" fill="#bdd5dc"/><rect x="-8" y="-30" width="16" height="8" rx="3" fill="#fff"/><rect x="-3" y="-18" width="12" height="8" rx="3" fill="#779f99"/><circle cy="10" r="2" fill="#9ba7ad"/></g>`;
  const bill=story==="lottery"&&active&&!female&&t>5.05?`<g transform="translate(0 62) rotate(-10)"><rect x="-27" y="-13" width="54" height="26" rx="3" fill="#c4db9d" stroke="#50765a" stroke-width="2"/><rect x="-21" y="-8" width="42" height="16" rx="2" fill="none" stroke="#72936b"/><circle r="7" fill="#8eac77"/><path d="M-16-4V4M16-4V4" stroke="#50765a" stroke-width="2"/></g>`:"";
  const step=female?0:20*(1-smooth(0,.65,t)),lean=female?8*surprise:0;
  return `<g id="actor-${k}" transform="translate(${fmt((k?505:212)-step+lean)} 465)">
   <g id="contact-${k}"><ellipse cx="0" cy="580" rx="90" ry="15" fill="#382d2d" opacity=".28"/></g>
   <g id="legs-${k}" stroke="#3b3946" stroke-width="3" stroke-linejoin="round">
   <path d="M-67 248Q-75 305-65 390L-66 554Q-44 564-20 554L-13 392L0 275Z" fill="${p.pants}"/>
   <path d="M67 248Q75 305 65 390L66 554Q44 564 20 554L13 392L0 275Z" fill="${p.pants}"/>
   <path d="M-53 296L-42 388L-47 530M53 296L42 388L47 530" stroke="#e4d8cd" opacity=".22" stroke-width="3" fill="none"/>
   <path d="M-66 548Q-77 562-91 570Q-100 583-81 586H-19L-20 550Z" fill="${p.shoe}"/>
   <path d="M66 548Q77 562 91 570Q100 583 81 586H19L20 550Z" fill="${p.shoe}"/>
   <path d="M-87 581H-23M23 581H87" stroke="#d8c4a8" stroke-width="2" opacity=".7"/>
   </g>
   <g id="torso-${k}" transform="translate(0 ${breath}) rotate(${torsoAngle} 0 260)">
   <path d="M-66 98Q-40 78-26 76H26Q40 78 66 98L78 242Q70 277 0 278Q-70 277-78 242Z" fill="url(#shirt${k})" stroke="#4a4149" stroke-width="3.5"/>
   <path d="M-54 120Q-62 151-54 169M52 122Q60 154 53 178M-43 238Q-19 248 0 244M28 250Q46 246 55 235" fill="none" stroke="${p.dark}" opacity=".45" stroke-width="2" stroke-linecap="round"/><path d="M-56 131Q-45 205-52 250M56 131Q45 205 52 250" stroke="${p.dark}" stroke-width="3" opacity=".55" fill="none"/>
   <rect x="-23" y="53" width="46" height="48" rx="15" fill="${p.shade}" stroke="#6f4a43" stroke-width="2"/>
   ${female?`<path d="M-37 88Q0 122 37 88" fill="none" stroke="#f9ccaa" stroke-width="5"/><path d="M-24 102Q0 131 24 102" stroke="#edc66f" stroke-width="2.5" fill="none"/><circle cy="125" r="5" fill="#f4d074"/>`:`<path d="M-40 88L-9 109L-26 123L-48 100M40 88L9 109L26 123L48 100" fill="#4598a8" stroke="${p.dark}" stroke-width="2.5"/><path d="M0 108V264" stroke="${p.dark}" stroke-width="2.5"/><g fill="#ebdcc5"><circle cy="134" r="3"/><circle cy="164" r="3"/><circle cy="194" r="3"/><circle cy="224" r="3"/></g>`}
   ${arm(-1,raiseLeft)}${arm(1,raiseRight)}
   
   <g id="head-${k}" transform="translate(0 1) rotate(${headAngle} 0 68)">
   ${female?headHair:""}<ellipse cx="-77" cy="4" rx="15" ry="23" fill="${p.skin}" stroke="#67443e" stroke-width="3"/><ellipse cx="77" cy="4" rx="15" ry="23" fill="${p.skin}" stroke="#67443e" stroke-width="3"/>
   <path d="M-76-38Q-72-82 0-84Q72-82 76-38L77 13Q73 62 36 78Q0 93-36 78Q-73 62-77 13Z" fill="url(#skin${k})" stroke="#67443e" stroke-width="3.4"/>
   <path d="M-67 17Q-56 53-32 65" stroke="${p.shade}" stroke-width="3" fill="none" opacity=".58" stroke-linecap="round"/>
   <ellipse cx="-49" cy="27" rx="12" ry="6" fill="#d97e76" opacity=".36"/><ellipse cx="49" cy="27" rx="12" ry="6" fill="#d97e76" opacity=".36"/>
   ${frontHair}${eyes}
   <path d="M-3 0Q-13 18 1 20Q9 20 10 15" stroke="${p.shade}" stroke-width="3" fill="none" stroke-linecap="round"/>
   ${female?`<ellipse cx="-78" cy="29" rx="7" ry="12" fill="none" stroke="#e8bd66" stroke-width="4"/><ellipse cx="78" cy="29" rx="7" ry="12" fill="none" stroke="#e8bd66" stroke-width="4"/>`:""}
   ${mouth}
   </g></g></g>`;
 }
 const view=camera==="left"?"68 295 288 512":camera==="right"?"352 298 306 544":camera==="two"?"56 285 612 1088":camera==="reaction"?"387 330 234 416":"0 0 720 1280";
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="${view}">${defs}${bg}${actor(0,states[0])}${actor(1,states[1])}<g id="foreground"><path d="M0 0H23V1280H0Z" fill="#6d5245" opacity=".75"/><path d="M697 0H720V1280H697Z" fill="#6d5245" opacity=".75"/></g></svg>`;

}
function shapeAt(cues,t){return cues.find(c=>t>=c.start&&t<c.end)?.value||'X'}
function energyAt(samples,t){const center=Math.floor(t*16000);let sum=0,n=0;for(let i=Math.max(0,center-640);i<Math.min(samples.length,center+640);i++){sum+=(samples[i]/32768)**2;n++}return Math.min(1,Math.sqrt(sum/Math.max(1,n))*4.5)}
function blinkAt(t,d){const centers=d<1.2?[]:d<4?[d*.49]:Array.from({length:Math.floor(d/3.1)},(_,i)=>1.25+i*3.1);return Math.max(0,...centers.map(c=>Math.max(0,1-Math.abs(t-c)/.105)))}
const W=720,H=1280,FPS=24,MAX=50_000_000;
sharp.concurrency(1);sharp.cache(false);
const args=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf("=");return i<0?[s,true]:[s.slice(0,i),s.slice(i+1)]}));
const manifest=[{"source":"dbdef4e3-095a-456d-af59-efc5da34df81","key":"lottery","title":"La loteria","segments":[[0,2.16,0],[2.16,4.28,1],[4.28,7.12,0]],"reaction":6.1,"caption":"Cuando ganar la lotería cambia los planes de pareja… 😂 El remate te va a sorprender. Etiqueta a tu pareja. #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"8f20b782-e90c-400e-abbf-9d195f03cdd7","key":"exnovio","title":"El exnovio","segments":[[0,3.04,1],[3.04,4.56,0],[4.56,5.6,1],[5.6,7.52,0]],"reaction":6.1,"caption":"Cuando tu ex vuelve a escribirte y tu pareja tiene una respuesta que nadie esperaba. 😂 ¿Te reirías o te molestarías? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"e34cc7d9-26c3-4aa0-8566-82c564ec25c4","key":"amiga","title":"La mejor amiga","segments":[[0,2.88,1],[2.88,4.16,0],[4.16,5.04,1],[5.04,7.44,0]],"reaction":4.16,"caption":"Hay preguntas de pareja que parecen inocentes… hasta que respondes con demasiada sinceridad. 😂 ¿Cómo habrías salido de esta? #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"},{"source":"7f3bd6cf-0203-4737-9634-e2fd65de5f59","key":"vecino","title":"El vecino","segments":[[0,4.48,1],[4.48,6.32,0]],"reaction":5.35,"caption":"Cuando tu mujer te compara con el vecino y tú entiendes las cosas de otra manera… 😂 ¿Quién salió perdiendo con esa respuesta? Etiqueta a tu pareja. #HumorDePareja #HumorCubano #Comedia #Parejas #Reels"}];
const source=String(args["--source"]||"");
const story=manifest.find(m=>m.source===source&&m.key==="exnovio")||(args["--self-test"]?manifest[1]:null);if(!story)throw Error("Unknown owner-only story");if(typeof story.caption!=="string"||story.caption.trim().length<40)throw Error("Missing useful social caption");
const pilotKey="couple-studio-v7-entry-"+story.key+"-01";
const turns=story.segments.map(([start,end,speaker])=>({start,end,speaker}));
function speakerAt(t){return turns.find(q=>t>=q.start&&t<q.end)?.speaker??-1;}
function smooth(a,b,t){const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)}
if(args["--self-test"]){const a=sceneSvg(0,[{shape:"D",active:true},{shape:"X"}]),b=sceneSvg(3,[{shape:"X"},{shape:"E",active:true}]);const bg=x=>x.slice(x.indexOf('<g id="background">'),x.indexOf('<g id="actor-0"'));if(bg(a)!==bg(b)||a===b||speakerAt(3)!==1||speakerAt(5)!==1||speakerAt(6)!==0)throw Error("Layer self-test failed");for(const c of ["wide","left","right","two","reaction"]){const r=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).metadata();if(r.width!==720||r.height!==1280)throw Error("Bad dimensions");const pixels=await sharp(Buffer.from(sceneSvg(3,[{shape:"X"},{shape:"D",active:true}],c))).removeAlpha().raw().toBuffer();if(pixels.length!==720*1280*3)throw Error("Bad pixels");}if(manifest.length!==4||manifest.some(m=>m.segments.some((q,i)=>q[1]<=q[0]||q[2]<0||q[2]>1||(i&&Math.abs(q[0]-m.segments[i-1][1])>.01))))throw Error("Story segment validation failed");console.log("Studio v7 entryway, rig, camera and story self-test passed");process.exit(0);}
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
 if(!Number.isFinite(duration)||duration<4||duration>15||Math.abs(duration-turns.at(-1).end)>.65)throw Error("Unsupported audio duration");
 console.log("Analizando fonemas con Rhubarb (CPU)...");
 const rhubarb=await installRhubarb();
 run("ffmpeg",["-y","-v","error","-i",file("voice.mp3"),"-ac","1","-ar","16000",file("voice.wav")]);
 run(rhubarb,["-r","phonetic","-f","json","-o",file("cues.json"),file("voice.wav")],180000);
 const cues=JSON.parse(await readFile(file("cues.json"),"utf8")).mouthCues;
 if(!Array.isArray(cues)||!cues.length||cues.some(c=>!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.end<c.start||!/^[A-HX]$/.test(c.value)))throw Error("Invalid phonetic cues");
 if(new Set(cues.map(c=>c.value)).size<2)throw Error("No meaningful speech animation cues");
 const totalDuration=duration+.68;
 const pcm=run("ffmpeg",["-v","error","-i",file("voice.mp3"),"-f","s16le","-ac","1","-ar","16000","pipe:1"]);
 const samples=new Int16Array(Math.floor(pcm.length/2));for(let i=0;i<samples.length;i++)samples[i]=pcm.readInt16LE(i*2);
 const states=[{energy:0,accent:0,talking:0},{energy:0,accent:0,talking:0}];
 async function renderFrame(t){
  const current=speakerAt(t),e=energyAt(samples,t),cue=cues.find(c=>t>=c.start&&t<c.end);
  for(let k=0;k<2;k++){const a=states[k],active=k===current,target=active?e:0,rise=Math.max(0,target-a.energy);a.energy=a.energy*.76+target*.24;a.accent=Math.min(1,a.accent*.83+rise*.95);a.active=active;a.talking=a.talking*.73+(active?1:0)*.27;a.reaction=k===1?smooth(story.reaction,story.reaction+.3,t):story.key==="amiga"?smooth(4.15,4.5,t)*.6:0;a.anger=k===1&&story.key==="amiga"?smooth(4.16,4.42,t):0;a.shape=active?cue?.value||"X":"X";a.next=active&&cue&&speakerAt(cue.end+.001)===k?shapeAt(cues,cue.end+.001):"X";a.blend=active&&cue?Math.max(0,Math.min(1,1-(cue.end-t)/.045)):0;a.blink=blinkAt(t+k*.74,duration);}
  const camera=t<.80?"wide":t<3.04?"right":t<4.56?"left":t<5.60?"right":t<duration+.02?"left":"reaction";
  return sharp(Buffer.from(sceneSvg(t,states,camera,story.key))).removeAlpha().raw().toBuffer();
 }
 console.log("Renderizando personajes articulados y planos...");
 const output=file("pilot.mp4");
 const encoder=spawn("ffmpeg",["-y","-v","error","-f","rawvideo","-pix_fmt","rgb24","-s",W+"x"+H,"-r",String(FPS),"-i","pipe:0","-i",file("voice.mp3"),"-map","0:v:0","-map","1:a:0","-c:v","libx264","-preset","veryfast","-crf","18","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-af","apad","-t",String(totalDuration),"-movflags","+faststart",output],{stdio:["pipe","ignore","pipe"]});
 let stderr="";encoder.stderr.on("data",b=>{stderr=(stderr+b).slice(-4000)});const finished=once(encoder,"close");encoder.stdin.on("error",()=>{});
 try{for(let i=0;i<Math.ceil(totalDuration*FPS);i++){if(encoder.exitCode!==null||encoder.stdin.destroyed)throw Error("Encoder exited");if(!encoder.stdin.write(await renderFrame(i/FPS)))await Promise.race([once(encoder.stdin,"drain"),finished.then(()=>{throw Error("Encoder stopped")})])}encoder.stdin.end();const [exit]=await finished;if(exit!==0)throw Error(stderr)}catch(e){encoder.kill();throw e}
 const probe=JSON.parse(run("ffprobe",["-v","error","-show_streams","-show_format","-of","json",output]).toString());const v=probe.streams.find(s=>s.codec_type==="video"),d=Number(probe.format.duration);
 if(!v||v.width!==W||v.height!==H||!probe.streams.some(s=>s.codec_type==="audio")||Math.abs(d-totalDuration)>.2)throw Error("Invalid rendered video");
 run("ffmpeg",["-v","error","-xerror","-threads","1","-i",output,"-f","null","-"]);
 if((await stat(output)).size>MAX)throw Error("Output too large");
 const buffer=await readFile(output),id=randomUUID(),sha=createHash("sha256").update(buffer).digest("hex");
 const up=await media.upload(id+".mp4",buffer,{contentType:"video/mp4"});if(up.error)throw up.error;
 const reg=await sb.rpc("register_chat_video",{p_id:id,p_sha:sha,p_topic:story.title+" - VMV Studio 7.0 (recibidor)",p_caption:story.caption,p_metadata:{source:"chatgpt",provider:"local-cpu",model:"rhubarb-1.14.0-layered-v7",scene:"entryway-standing-phone",pilotKey,motionMode:"independent-svg-joints",eyeCount:[2,2],cameraShots:["wide",...turns.map(q=>q.speaker===0?"left":"right"),"reaction"],category:"Cinema Engine",duration:d,width:W,height:H,bytes:buffer.length,requiresHumanReview:true,lipSyncVerified:false,sourceVideoId:source,voiceSegments:turns,cueCount:cues.length},p_download_key:randomUUID()+randomUUID()});
 if(reg.error)throw reg.error;
 if(reg.data.duplicate)await media.remove([id+".mp4"]);
 console.log("VIDEO GUARDADO:",JSON.stringify(reg.data));
}finally{await rm(dir,{recursive:true,force:true})}
