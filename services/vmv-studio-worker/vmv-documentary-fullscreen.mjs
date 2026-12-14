import {stage,narrativeProp} from "./vmv-narrative-renderer.mjs";
import {pose,drawCharacter,ik} from "./vmv-narrative-character.mjs";
const I="#344e60",SKY="#e3f3f2",CREAM="#fff8eb",BLUE="#71c9dd",GREEN="#a9d1ab",TEAL="#509e91",GOLD="#f6ce80",CORAL="#e2a283";
const N=x=>Math.round(x*100)/100,C=x=>Math.max(0,Math.min(1,x)),S=x=>C(x)**2*(3-2*C(x)),L=(a,b,t)=>a+(b-a)*t;
const R=(x,y,w,h,f,r=0,s="none",sw=0)=>'<rect x="'+N(x)+'" y="'+N(y)+'" width="'+N(w)+'" height="'+N(h)+'" rx="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const E=(x,y,rx,ry,f,s="none",w=0)=>'<ellipse cx="'+N(x)+'" cy="'+N(y)+'" rx="'+N(rx)+'" ry="'+N(ry)+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'"/>';
const P=(d,f="none",s=I,w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const G=(x,y,k,b)=>'<g transform="translate('+N(x)+' '+N(y)+') scale('+N(k)+')">'+b+'</g>';
const A=(x,y,a,b)=>'<g transform="translate('+N(x)+' '+N(y)+') rotate('+N(a)+')">'+b+'</g>';
const T=(x,y,s,k=28,f=I)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="DejaVu Sans" font-weight="700" font-size="'+k+'" fill="'+f+'">'+s+'</text>';
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join("");
const shadow=(x,y,w)=>E(x,y,w,9,"#344e6025");
function hair(x,y,w,h,n=48,k=1){return many(n,i=>{const u=Math.sin(i*97.3),v=Math.cos(i*37.2);return A(x+u*w,y+v*h,i*39,P("M-8 3 Q-19 -9 0 -11 T12 -21","none",["#594137","#90644b","#c29267","#42322d"][i%4],2*k));});}
const mat=(x,y,k=1,dark=0)=>G(x,y,k,P("M-112 -39 L99 -51 119 38 -97 52Z",dark?"#594a3e":"#b58d65",I,2)+hair(0,0,93,32,60,.8));
const bag=(x,y,k=1)=>G(x,y,k,P("M-10 -60 Q-43 -55 -52 8 Q-37 24 5 23 Q45 26 52 8 Q46 -49 10 -60 L17 -73 H-20Z","#526c68",I,3)+P("M-18 -61 H18 M-32 0 Q-24 -33 -13 -44","none","#90b0a6",3));
function sky(t){return R(0,0,540,960,SKY)+E(426,122,53,53,GOLD)+many(3,i=>G(90+i*170+8*Math.sin(t*3+i),95+i*42,.8,P("M-40 15 Q-65 -15 -32 -19 Q-22 -56 4 -31 Q42 -39 45 -9 Q66 14 37 22 H-35Z","#fffdf8","none"))); }
function sea(t,top=340){return sky(t)+R(0,top,540,960-top,BLUE)+R(0,top+220,540,960-top-220,"#59bbd1")+many(40,i=>{const x=(i*137+45*t)%630-70,y=top+30+Math.floor(i/4)*63;return P("M"+N(x)+" "+N(y)+" q20 -9 40 0 t40 0","none",i%2?"#dff6f0":"#a4dfe6",3);});}
function land(t){return sky(t)+P("M0 440 Q90 340 200 450 Q310 310 540 437 V960H0Z","#c1ddba","none")+R(0,565,540,395,GREEN)+many(4,i=>G(60+i*150,560,1,R(-7,-82,14,85,"#a68f6e",3)+E(0,-100,43,63,"#90c2a5")+E(-16,-107,23,46,"#b4d6b5"))); }
function soil(t,y=610){return land(t)+R(0,y,540,960-y,"#d9ad83")+R(0,y,540,18,"#94bf80")+R(0,y+120,540,960-y-120,"#bf8f6c")+many(52,i=>E(i*157%540,y+40+i*61%250,3,2,"#efc8a4"));}
function plant(x,y,k,t){const h=k*(.18+.82*S(t));return P("M"+x+" "+y+" Q"+(x-12*h)+" "+(y-62*h)+" "+(x+3*h)+" "+(y-156*h),"none","#548c66",7*k)+many(6,i=>{const a=(i+1)/7,xx=x+(i%2?-1:1)*38*h,yy=y-150*h*a;return A(xx,yy,i%2?25:-25,E(0,0,31*h,15*h,["#7eb77b","#4d8e69","#b2cb77"][i%3]));});}
function tanker(x,y,k,t){return G(x,y,k,P("M-223 3 H194 L234 -35 183 -60 H-210 L-241 -30Z","#c47c57",I,3)+P("M-230 -12 H199 L234 -35 183 -60 H-210 L-241 -30Z","#365667",I,3)+P("M-206 -61 H182 L151 -86 H-193Z","#b7cabb",I,2)+R(-192,-147,77,62,CREAM,4,I,2)+R(-185,-139,61,18,"#508897",2)+R(-202,-153,96,9,"#96b5b6",2)+P("M-160 -153 V-176","none",I,3)+many(5,i=>R(-104+i*57,-78,42,14,"#6f9b99",3,I,1)));}
function slick(x,y,rx,ry,t){let p=many(35,i=>{const a=i/35*Math.PI*2,q=1+.10*Math.sin(a*5+t*4);return (i?" L":"M")+N(x+rx*Math.cos(a)*q)+" "+N(y+ry*Math.sin(a)*q)});return P(p+"Z","#243f45","#537d7b",2);}
function room(){return R(0,0,540,960,"#e6f1e9")+R(0,680,540,280,"#c8d6c8")+R(35,100,195,235,"#accbc8",8,I,4)+R(45,110,175,215,"#d5eced",3)+P("M132 110 V325 M45 218 H220","none","#8ab2b1",4)+R(330,150,175,20,"#bd9874",4)+R(344,115,26,34,"#92b4a7",5)+R(388,98,36,51,"#e2aa84",5)+R(446,124,29,25,"#92b4a7",3)+many(6,i=>P("M0 "+(690+i*52)+" H540","none","#aebfb2",1));}
function worker(x,y,k,t,role,targets=[],mirror=1){
 const variants={tech:["robust","#4f9e91","#8e6048","#382d2b"],helper:["slim","#c28a62","#d8a681","#3f302d"],farmer:["robust","#d2aa64","#ad7956","#533e32"],cleaner:["slim","#669cba","#e0af8b","#473830"]};
 const [body,shirt,skin,hairColor]=variants[role],p=pose(body,"normal",0);
 p.r={...p.r,skin,hair:hairColor};const h=p.r.height;
 p.legs.forEach((l,i)=>{l.ankle=[(i?15:-15)*h,-p.r.shoeH];l.knee=ik(l.a,l.ankle,p.r.thigh,p.r.shin,1)});
 targets.forEach((target,i)=>{if(!target)return;const a=p.arms[i].a,desired=[(target[0]-x)/k*mirror,(target[1]-y)/k],dx=desired[0]-a[0],dy=desired[1]-a[1],d=Math.hypot(dx,dy),q=Math.min(1,(p.r.upper+p.r.fore-.5)/Math.max(d,1));const w=[a[0]+dx*q,a[1]+dy*q];p.arms[i]={a,e:ik(a,w,p.r.upper,p.r.fore,-1),w}});
 return G(x,y,k,'<g transform="scale('+mirror+' 1)">'+drawCharacter(p,{shirt,hat:role==="farmer"||role==="cleaner"})+'</g>');
}
function actionFrame(action,t,camera=0,body="slim",color="blue"){
 const shop=["cut","sweep","bag"].includes(action),bg=shop?"#dfece0":action==="dispose"||action==="collect"?"#d9eae7":"#d5e9e4";
 const scale=camera===1?1.57:camera===2?1.28:1.12;
 const focus=action==="cut"?365:action==="collect"?255:action==="sweep"?300:270;
 const dx=270-focus*scale,dy=camera===1?45:180;
 const scene=stage({action,body,color,location:action==="decay"?"soil":"room"},t);
 return R(0,0,540,960,bg)+R(0,dy+610*scale,540,Math.max(0,960-dy-610*scale),shop?"#9cb9ae":"#91aea7")+G(dx,dy,scale,scene);
}
function workshop(t,close=false){
 const y=586,q=S(t);if(close){return R(0,0,540,960,"#e4f1e9")+P("M-30 220 H570 L540 850 H0Z","#e3c099",I,3)+R(60,300,420,400,"#b4c9bf",18,I,3)+R(80,325,380,350,"#f6e1bc",12,I,2)+hair(270,500,155*(1-.1*q),135,125,1)+A(270,460+40*q,0,R(-170,-32,340,64,"#87a8a0",10,I,3)+R(-24,-65,48,37,"#537e7b",6,I,2))+P("M-10 220 Q40 300 138 330 L191 370 Q211 389 186 407 L138 390 Q46 356 -10 301Z","#d5a681",I,2)+P("M550 210 Q490 282 405 322 L348 366 Q330 390 353 408 L405 392 Q498 340 550 300Z","#ad7956",I,2)+T(270,770,"Almohadillas de cabello",25);}
 const table=R(0,590,540,40,"#b99472",4,I,3)+R(28,630,21,165,"#ac896c",4,I,2)+R(491,630,21,165,"#ac896c",4,I,2);
 return room()+worker(153,797,1.72,t,"tech",[[225,566],[263,567]])+worker(404,797,1.62,t,"helper",[[346,555-65*q],[317,555-65*q]],-1)+table+hair(209,580,70,17,65,.6)+mat(340,552-65*q,.72)+mat(421,583,.54)+T(270,83,"Matter of Trust",32);
}
function lab(t,detail=false){const q=S(t);return room()+R(0,730,540,36,"#9fbfb8",3,I,2)+worker(detail?105:120,800,1.38,t,"cleaner",[[205,510]])+
 (detail?G(105,160,1.35,R(0,0,250,400,"#f5faf6",18,I,3)+R(12,170,226,215,"#766455",9)+mat(125,120+90*q,.78,q>.5)+many(7,i=>P("M210 "+(48+i*47)+" h25","none","#91b0a5",2))):R(160,323,150,380,"#f9fcf8",18,I,3)+R(172,480,126,208,"#b8dedd",8)+hair(235,570,52,55,58,.8)+R(342,323,165,380,"#f9fcf8",18,I,3)+R(355,480,140,208,"#796451",8)+mat(425,420+135*q,.55,q>.4)+T(235,804,"1 kg",45)+T(425,804,"9 kg",45))+T(270,112,detail?"Absorción en laboratorio":"Hasta 9 veces su peso",28)+T(270,871,"Máximo experimental con aceite",19);}
function topSea(t){return R(0,0,540,960,"#67c4d8")+many(22,i=>P("M"+(i*83%540)+" "+(i*73%960)+" q32 -14 64 0 t64 0","none","#c5edf0",4))+slick(270,470,203*(1-.3*S(t)),250*(1-.2*S(t)),t)+many(4,i=>A(110+i*104,430+65*Math.sin(i)+30*S(t),-18+i*8,mat(0,0,.5,t>.4)))+G(390,170,.75,A(0,0,-32,P("M-40 -100 Q0 -160 40 -100 L60 116 H-60Z","#e7f3e9",I,3)+R(-40,-60,80,90,"#557f91",8,I,2)+R(-25,-40,50,18,"#a3d6de",3)+R(-38,57,76,46,CORAL,6)));}
function ocean(t,variant){const q=S(t);if(variant===1)return topSea(t);return sea(t,335)+tanker(270+45*q,535,.94,t)+slick(270,650,180*(1-.2*q),83,t)+many(3,i=>mat(105+i*166,790-80*q+7*Math.sin(t*6+i),.59,q>.5));}
function globe(t){return sky(t)+E(270,475,193,193,BLUE,I,3)+P("M123 354 L168 306 226 324 246 392 194 439 139 415Z M225 462 L285 509 284 572 245 645 213 583Z M299 314 L373 324 425 388 404 459 345 448 309 496 285 404Z M360 534 L410 517 443 568 404 600 361 576Z",GREEN,"none")+many(8,i=>{const a=i*Math.PI/4+t;return E(270+193*Math.cos(a),475+193*Math.sin(a),7,7,GOLD);})+T(270,752,"800 toneladas / día",37)+T(270,789,"Estimación mundial no verificada",20);}
function field(t,detail=false){
 const q=S(t);if(detail)return soil(t,300)+hair(100,560,65,49,55,.7)+plant(340,320,1.5,q)+many(13,i=>{const a=1+i*.23;return P("M340 320 Q"+(340+Math.cos(a)*70*q)+" "+(440+20*q)+" "+(340+Math.cos(a)*135*q)+" "+(320+Math.sin(a)*230*q),"none","#f6e4b9",3)+E(340+Math.cos(a)*85*q,340+Math.sin(a)*144*q,4,4,GOLD);})+T(270,806,"16 % de nitrógeno",37);
 return land(t)+P("M0 685 Q270 625 540 685 V960H0Z","#c69f79","none")+many(4,i=>P("M"+(-100+i*190)+" 960 Q"+(80+i*120)+" 760 "+(125+i*85)+" 674","none","#e2be97",14))+worker(182,780,1.55,t,"farmer",[[252,600],[260,620]])+many(11,i=>{const a=(t*1.8+i*.09)%1;return A(252+25*a,610+115*a*a,i*19,P("M-4 0 q-7 -8 4 -16","none","#76533a",2));})+plant(370,762,1.13,q)+plant(455,834,1.0,q)+plant(65,875,.85,q);
}
function fiber(t){return R(0,0,540,960,"#e7f3e7")+E(270,455,207,207,"#f9f2da",I,4)+P("M110 300 Q237 400 195 550 T381 650","none","#8d644c",58)+P("M110 300 Q237 400 195 550 T381 650","none","#c9a37a",45)+many(11,i=>A(132+i*21,350+i*24,-35,P("M-21 0 Q0 12 21 0","none","#8d644c",3)))+hair(270,455,155,130,30,.5)+T(270,738,"Queratina",40)+T(270,779,"Proteína resistente",22);}
function comparison(t){return ocean(t,0)+T(270,134,"Un día de cabello",36)+T(270,181,"frente a un año de derrames",27)+R(65,219,410,18,"#e7ebe0",9)+R(65,219,410*S(t),18,"#78bda2",9)+T(270,271,"Comparación teórica · laboratorio",19);}
function end(t){return land(t)+many(5,i=>plant(55+i*112,760+(i%2)*78,1.1,S(t)))+E(270,395,150,150,"#d5edeb",I,2)+P("M130 430 Q220 390 270 430 T410 430 V520 H130Z",BLUE,"none")+P("M135 505 Q270 472 405 505 V545 H135Z","#a9d1ab","none")+plant(270,519,.8,t)+mat(200,452,.42)+T(270,161,"De residuo a recurso",35);}
export function frame(kind,t){const [key,v="0"]=kind.split(":"),mode=Number(v);let s;
 if(["cut","sweep","bag","dispose","collect","transport","unload","compact"].includes(key))s=actionFrame(key,t,mode,mode===2?"robust":"slim",key==="sweep"?"rust":key==="bag"?"green":"blue");
 else if(key==="work")s=workshop(t,mode===1);else if(key==="lab")s=lab(t,mode===1);else if(key==="ocean")s=ocean(t,mode);else if(key==="globe")s=globe(t);else if(key==="field")s=field(t,mode===1);else if(key==="fiber")s=fiber(t);else if(key==="compare")s=comparison(t);else if(key==="end")s=end(t);else throw Error("Unknown shot "+kind);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 540 960"><defs><linearGradient id="roomwall" x2="0" y2="1"><stop stop-color="#fff0d5"/><stop offset="1" stop-color="#d8e9df"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#d6e3d8"/><stop offset="1" stop-color="#a8c2b8"/></linearGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#b1d4d9"/><stop offset="1" stop-color="#e9f3ea"/></linearGradient><linearGradient id="cape" x2="1" y2="1"><stop stop-color="#e4ece3"/><stop offset="1" stop-color="#8fb2b2"/></linearGradient></defs>'+s+'</svg>';
}

// Reuse original artwork in new autonomous shots; no change to the approved film.
export function documentaryProp(kind,t){if(kind==="tanker")return tanker(0,0,1,t);if(kind==="hair")return hair(0,0,36,18,32);if(kind==="mat")return mat(0,0,1);if(kind==="bag")return bag(0,0,1);return narrativeProp(kind,t);}
