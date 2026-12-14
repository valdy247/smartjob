import {camera as cinematicCamera,smooth,zoom,curve,samplePath,mix} from "./vmv-cinematic-camera.mjs";
import {pose,drawCharacter,ik} from "./vmv-narrative-character.mjs";
const I="#38565f",C="#fff5e2",B="#81cddc",G="#b5d8a6",T="#69b4aa",Y="#f5cb7c",P="#e2a78b",W="#e5f3ef",D="#c1e9e4";
const n=x=>Math.round(x*100)/100,c=x=>Math.max(0,Math.min(1,x)),s=smooth,l=(a,b,t)=>a+(b-a)*t;
const many=(k,f)=>Array.from({length:k},(_,i)=>f(i)).join("");
const r=(x,y,w,h,f,rx=0,st="none",sw=0)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+rx+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
const e=(x,y,rx,ry,f,st="none",sw=0)=>'<ellipse cx="'+n(x)+'" cy="'+n(y)+'" rx="'+n(rx)+'" ry="'+n(ry)+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
const p=(d,f="none",st=I,sw=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'" stroke-linejoin="round" stroke-linecap="round"/>';
const g=(x,y,k,b)=>'<g transform="translate('+n(x)+' '+n(y)+') scale('+n(k)+')">'+b+'</g>';
const a=(x,y,angle,b)=>'<g transform="translate('+n(x)+' '+n(y)+') rotate('+n(angle)+')">'+b+'</g>';
const txt=()=>"";
const drop=(x,y,k=1,fill="#9bdcd9")=>g(x,y,k,p("M0 -33 Q-26 -3 -23 10 Q-21 31 0 31 Q21 31 23 10 Q26 -3 0 -33Z",fill,"#659f9e",2)+p("M-11 0 Q-17 13 -8 19","none","#f1fcf8",3));
const wave=(x,y,w=50)=>p("M"+n(x)+" "+n(y)+" q"+n(w/4)+" -8 "+n(w/2)+" 0 t"+n(w/2)+" 0","none","#d7f3ef",3);
function sky(t){return r(0,0,540,960,W)+e(440,130,49,49,Y)+many(3,i=>g(60+i*180+10*t,110+i%2*64,.85,p("M-44 7 Q-65 -12 -38 -25 Q-29 -48 -6 -32 Q23 -48 41 -23 Q65 -6 42 11Z","#fffdf7","none")))}
function sea(t,top=350){return sky(t)+r(0,top,540,960-top,B)+r(0,top+180,540,960-top-180,"#68becf")+many(27,i=>wave((i*133+35*t)%620-50,top+24+Math.floor(i/3)*66,75))}
function room(){return r(0,0,540,960,"#e7f1e7")+r(0,700,540,260,"#cdded3")+r(34,90,205,242,"#a2c5c5",9,I,3)+r(43,99,187,224,"#d6eeee",4)+p("M137 100 V322 M44 210 H230","none","#96b8b7",4)+r(328,170,172,17,"#b59a7d",4)+many(4,i=>r(340+i*39,121+i%2*12,26,49-i%2*12,[T,P,Y,B][i],6))+many(5,i=>p("M0 "+(721+i*49)+" H540","none","#b4c9bc",1))}
function person(x,y,k,t,variant=0,target=null){const body=variant%2?"slim":"robust",pp=pose(body,"normal",0);pp.r={...pp.r,skin:["#d6a580","#a87556","#e4b393","#94674e"][variant%4],hair:["#514038","#392c29","#77543e","#463831"][variant%4]};pp.legs.forEach((leg,j)=>{leg.ankle=[(j?15:-15)*pp.r.height,-pp.r.shoeH];leg.knee=ik(leg.a,leg.ankle,pp.r.thigh,pp.r.shin,1)});if(target){const ar=pp.arms[0],w=[(target[0]-x)/k,(target[1]-y)/k],dx=w[0]-ar.a[0],dy=w[1]-ar.a[1],len=Math.hypot(dx,dy),q=Math.min(1,(pp.r.upper+pp.r.fore-.5)/Math.max(len,1)),v=[ar.a[0]+dx*q,ar.a[1]+dy*q];pp.arms[0]={a:ar.a,e:ik(ar.a,v,pp.r.upper,pp.r.fore,-1),w:v}}return g(x,y,k,drawCharacter(pp,{shirt:[T,"#d5a276","#88acc7","#a5be96"][variant%4]}))}
function glass(x,y,k,t){let q=s(t);return g(x,y,k,p("M-66 -95 L-50 94 Q0 109 50 94 L66 -95Z","#e2f5ef",I,3)+p("M-55 "+n(75-145*q)+" Q0 "+n(64-145*q)+" 55 "+n(75-145*q)+" L48 90 Q0 101 -48 90Z","#a5dfd8","none")+e(0,-95,66,12,"#eaf8f3",I,3)+p("M-43 -73 L-34 74","none","#fffef4",5))}
function face(t,mode){let q=s(t),skin=mode===1?"#a77357":"#dcaa86",b=r(0,0,540,960,C)+e(270,465,228,228,"#f0e7d5");return b+g(270,448,1.42,p("M-97 120 L-111 208 H111 L91 120Z",skin,I,3)+e(0,-7,116,145,skin,I,3)+p("M-113 -43 Q-135 -156 -34 -161 Q80 -180 110 -83 L114 -32 Q50 -119 -29 -104 Q-83 -106 -113 -43Z","#584239",I,3)+e(-44,-28,23,17,"#fff9e8",I,2)+e(44,-28,23,17,"#fff9e8",I,2)+e(-42,-28,7,10,I)+e(42,-28,7,10,I)+p("M0 -20 Q-18 21 2 25","none","#ac765c",2)+e(0,65,43,13+12*Math.sin(Math.PI*q),"#85564c",I,2)+p("M-32 60 Q0 48 32 60","none","#fff5dc",4))+drop(279,570+80*q*q,.68)+ (mode===2?txt(270,810,"Saliva humana",34):"")}
function daily(t,mode){let q=s(t);if(mode===1)return room()+person(145,804,1.7,t,1,[275,570])+glass(330,565,1.1,q)+drop(330,380+90*q,.5)+txt(270,220,"≈ 1 litro al día",42);return room()+r(0,650,540,310,"#e3c5a4")+glass(270,520,1.6,q)+many(4,i=>drop(270,230+((t+i*.23)%1)*135,.4))+txt(270,760,"1 litro",49)}
function globe(t,mode){return sky(t)+e(270,430,185,185,B,I,3)+p("M119 354 L158 306 220 292 246 342 219 388 173 405 136 391Z M222 432 L278 468 268 544 244 598 212 542Z M291 294 L366 304 418 354 429 383 386 418 348 395 325 443 302 399 275 339Z M376 491 L420 501 438 543 405 568 361 551Z",G,"none")+many(17,i=>{let aa=i*Math.PI*2/17+t;return drop(270+185*Math.cos(aa),430+185*Math.sin(aa),.24)})+txt(270,765,mode===0?"Más de 8.000 millones":"Toda la humanidad",36)}
function skyline(t,mode){let q=s(t),b=sea(t,645);return b+many(13,i=>{let h=80+(i*79)%280,x=i*45-15,y=645-h;return r(x,y,39,h,["#a2bbc1","#bdc9c1","#8eb4b8","#c6d2bc"][i%4],2,I,1.5)+many(4,j=>r(x+8,y+13+j*21,8,10,"#f3e6b7",1))})+g(265,640,1,p("M-27 0 V-295 H-16 V-334 H16 V-295 H27 V0Z","#b7c9c5",I,2)+p("M0 -334 V-370","none",I,3)+many(8,i=>r(-12,-280+i*29,24,11,"#e1ece4",2)))+many(10,i=>wave(i*67%540,680+i%3*57,65))+txt(270,192,mode===0?"Nueva York":"2 días de suministro",40)}
function faucet(t,mode){let q=s(t),b=room()+r(0,625,540,335,"#dbc7a9")+e(270,675,185,88,"#f9f5e8",I,3)+e(270,672,148,60,"#b5d7d5",I,2)+e(270,672,18,10,"#789a9e",I,2);let tap=p("M160 545 V335 Q160 280 215 280 H309 Q354 280 354 330 V368","none",I,31)+p("M160 545 V335 Q160 280 215 280 H309 Q354 280 354 330 V368","none","#a6bdc0",24)+r(130,526,64,22,"#aac3c3",7,I,2)+a(160,330,-45*q,r(-48,-8,96,16,"#7faaa9",6,I,2));return b+tap+p("M354 375 Q354 480 326 632","none","#b1e4db",15+8*q)+p("M354 375 Q354 480 326 632","none","#e3f9ef",4)+many(4,i=>drop(354-28*((t+i*.2)%1),390+240*((t+i*.2)%1),.18))+e(326,635,30+18*q,10,"none","#e7f8f3",3)}
function shower(t,mode){let b=r(0,0,540,960,"#e3f0e8")+many(8,i=>p("M0 "+(120+i*102)+" H540","none","#b9d1c8",2))+many(5,i=>p("M"+(i*135)+" 0 V960","none","#b9d1c8",2));return b+p("M397 172 V116 H313 V195","none",I,18)+p("M397 172 V116 H313 V195","none","#9eb8be",12)+e(310,202,64,17,"#8caeb5",I,3)+many(10,i=>{let v=(t*1.8+i*.12)%1;return p("M"+n(255+i*12+(i-4.5)*v*8)+" "+n(215+v*340)+" l0 27","none","#91d2cc",5)})+r(110,575,330,165,"#e6ded0",42,I,3)+r(121,598,308,52,"#b6dfd7",16)+e(245,516,44,51,"#bc8764",I,2)+p("M203 506 Q187 446 243 456 Q292 459 290 507 Q254 478 203 506Z","#4e3b35",I,2)+p("M218 532 Q244 549 268 532","none",I,2)}
function bath(t,mode){let q=s(t);return room()+r(65,420,410,280,"#f4efe0",64,I,3)+e(270,459,196,62,"#bddfd9",I,3)+e(270,465,184,45+7*q,"#a9dfd5")+r(87,523,366,176,"#eee4d2",35,I,2)+p("M125 701 V739 M415 701 V739","none",I,12)+p("M426 406 V337 Q426 306 392 306 H367 V345","none",I,19)+p("M426 406 V337 Q426 306 392 306 H367 V345","none","#a4bbc1",13)+p("M367 352 V452","none","#a3ded5",17)+many(8,i=>e(110+i*44,466+8*Math.sin(i+t*5),19,6,"#e4f9f0"))}
function timeline(t,mode){let q=s(t);return sky(t)+p("M0 650 Q180 520 270 645 T540 610 V960 H0Z",G,"none")+p("M70 700 Q150 420 270 480 T470 290","none","#8fae99",8)+many(4,i=>person(80+i*123,690-i*67,1.02,t,i))+many(6,i=>drop(65+i*82,780-40*q*Math.sin(i),.42))+txt(270,190,"Desde nuestra aparición",30)}
function niagara(t,mode){let q=s(t),b=sky(t)+p("M0 315 Q125 230 270 315 T540 293 V960 H0Z","#b5d2a1","none")+p("M0 468 Q120 402 210 454 L210 773 0 830Z","#b8ad8b",I,2)+p("M540 443 Q440 400 335 455 L335 800 540 833Z","#b8ad8b",I,2)+p("M0 370 Q160 338 270 370 T540 370 L540 490 Q400 454 270 490 T0 490Z","#79cdd0","none");b+=p("M115 446 Q270 483 425 446 L391 780 Q270 833 148 780Z","#b6e9e1",I,2)+many(15,i=>{let x=123+i*20,z=(t*1.8+i*.13)%1;return p("M"+n(x)+" "+n(473+z*249)+" q-7 24 -5 52","none",i%2?"#f4fcf4":"#8fcfcf",6)});b+=r(0,792,540,168,B)+many(17,i=>e((i*49)%540,783+19*Math.sin(i+t*7),35,18,"#e5f8f1"));return b+txt(270,160,mode===0?"Cataratas del Niágara":"Casi 10 años",35)}
const islandPath="M62 421 Q95 407 134 412 L197 396 245 403 291 395 348 408 389 403 436 423 479 434 481 470 452 493 396 499 353 510 313 500 259 512 217 504 160 516 105 503 72 481 60 452Z";
function ice(t,mode){let q=s(t),b=sea(t,360);if(mode===1)return b+g(270,490,1.18,p("M-183 -22 L-147 -55 -61 -70 59 -65 152 -49 180 -17 146 37 86 66 -26 78 -113 55Z","#c9eeed",I,3)+p("M-183 -22 L-113 55 -26 78 86 66 146 37 180 -17 161 193 75 241 -34 252 -131 190Z","#9fcfd5",I,3)+p("M-151 43 L-77 127 -29 98 56 176 123 99","none","#e0f4f1",6))+p("M480 506 V775 M465 506 H495 M465 775 H495","none",I,4)+txt(273,832,"Más de 100 metros",32);
 return b+p(islandPath,"#d7f1ee",I,3)+many(12,i=>p("M"+(90+i*32)+" "+(431+14*Math.sin(i))+" l22 14 -14 24","none","#9dced3",2))+e(270,535,180,13,"#d1eeee")+txt(270,232,mode===2?"Saliva congelada":"Tamaño de Puerto Rico",34)}
function counter(t,mode){let q=s(t);return r(0,0,540,960,C)+e(270,450,225,225,"#e9f2df")+many(22,i=>drop(35+(i*97)%470,230+(i*71+q*70)%420,.25+(i%4)*.12))+r(50,421,440,130,"#b6dfd4",20,I,2)+txt(270,504,Math.floor(6000000*q).toLocaleString("es-US"),56)+txt(270,595,"litros adicionales",32)}
// Continuous camera shot: follow a droplet from the open faucet down to the basin.
function follow(t,mode){let q=s(t),base=faucet(t,0),zoom=1+.45*q,fx=354-28*q,fy=375+235*q;return g(270-fx*zoom,460-fy*zoom,zoom,base)+drop(270,460,.72+q*.14)}
// A single moving camera travels from the river to the falling water.
function waterfallTrack(t){let q=s(t),zoom=1+.38*q;return g(270-270*zoom,455-(410+155*q)*zoom,zoom,niagara(t,0))}
function swallow(t){let q=s(t),base=face(0,1);return base+e(270,543,48,8,"#87584c",I,2)+p("M257 637 Q270 "+n(637+22*q)+" 283 637","none","#ac785d",3)+drop(270,590+78*q,.22,"#c6e7dc")}

// Shared camera transform: world coordinates are tracked in one continuous shot.
function camera(world,x,y,z=1){return cinematicCamera(world,x,y,z)}
const roadCar=(x,y,k,color)=>g(x,y,k,r(-36,-13,72,22,color,7,I,1.7)+p("M-22 -13 L-12 -29 H15 L28 -13Z",color,I,2)+r(-9,-25,20,11,"#cde9e7",2)+e(-23,10,8,8,I)+e(23,10,8,8,I));
function cityWorld(t){let b=r(-500,-400,2000,1800,W)+e(835,110,55,55,Y)+r(-500,610,2000,760,B);
 b+=many(25,i=>{let h=100+(i*73)%255,x=-170+i*57;return r(x,610-h,48,h,["#a6c4c4","#c6d2c0","#91b4bc","#d4c2ad"][i%4],3,I,1.4)+many(5,j=>many(2,k=>r(x+8+k*19,620-h+j*25,10,13,"#f9e6b2",1)))});
 b+=g(515,610,1,p("M-35 0 V-310 H-20 V-352 H20 V-310 H35 V0Z","#b4c9c8",I,2)+p("M0 -352 V-400","none",I,3)+many(10,i=>r(-17,-295+i*26,34,11,"#deeeeb",2)));
 b+=r(-500,615,2000,100,"#9eafb2")+p("M-500 666 H1500","none","#fff5d7",3)+many(10,i=>roadCar(-200+(i*150+t*320)%1600,647+(i%2)*43,.76,[T,P,Y,B][i%4]));
 b+=many(19,i=>wave((i*137+t*100)%1700-300,750+i%4*66,85));
 b+=g(100+t*250,817,.7,p("M-65 0 H67 L49 22 H-48Z","#f4e9d5",I,2)+r(-15,-40,37,40,"#e5f1e9",3,I,2)+r(-9,-34,25,15,B,2));
 return b}
function cityFly(t){let q=s(t);return camera(cityWorld(t),l(250,670,q),l(490,455,q),l(1.05,.82,q))}
function crowdWorld(t){let b=r(-300,-400,1150,1800,"#e6f2e9")+r(-300,240,1150,1120,"#b5d4b5");
 b+=many(48,i=>{let xx=-100+(i%8)*104+(Math.floor(i/8)%2)*28,yy=250+Math.floor(i/8)*113,k=.75+Math.floor(i/8)*.06;return person(xx,yy,k,t,i%4,[xx+30,yy-53])});return b}
function crowdZoom(t){let q=s(t);return camera(crowdWorld(t),l(238,275,q),l(495,570,q),l(1.25,.77,q))}
function dropWorld(t){let b=r(-300,-300,1140,1900,"#e7f1e7")+r(-300,1000,1140,600,"#c9d8cb");
 b+=g(270,180,1.1,e(0,0,116,140,"#dba984",I,3)+p("M-113 -50 Q-125 -156 -30 -153 Q83 -173 113 -59 Q26 -108 -113 -50Z","#594137",I,3)+e(-40,-25,20,15,C,I,2)+e(40,-25,20,15,C,I,2)+e(-40,-23,6,8,I)+e(40,-23,6,8,I)+p("M0 -11 Q-14 14 2 20","none","#a97660",2)+e(0,67,35,11,"#925f52",I,2));
 b+=r(105,725,330,320,"#d2e7dd",26,I,4)+r(118,872,304,159,"#9edbd2",14)+e(270,725,165,24,"#e5f6ef",I,3)+e(270,725,148,14,"#bbded6")+e(270,873,150,13,"#b1e5da");
 let q=s(t),y=l(265,875,q);return camera(b+drop(270,y,.61),270,l(330,765,q),l(1,1.1,q))}
function networkWorld(t){let b=r(-500,-500,2700,2200,"#e5eee3")+r(-500,900,2700,800,"#c7d6c8")+many(17,i=>p("M-500 "+(i*100-300)+" H2200","none","#d0dfd3",1));
 b+=r(100,210,360,470,"#b4cecc",25,I,4)+r(117,370,326,291,"#a5dfd5",16)+e(280,210,180,26,"#d8e9e2",I,3)+e(280,370,162,18,"#d6f1e6");
 const pipe="M280 680 V790 H940 Q1000 790 1000 730 V410 Q1000 350 1060 350 H1530 V520";
 b+=p(pipe,"none",I,56)+p(pipe,"none","#9dbcbf",46)+p(pipe,"none","#cce9df",28);
 b+=many(9,i=>{let v=(t+i*.11)%1,x=v<.45?280+720*v/.45:v<.7?1000:1000+530*(v-.7)/.3,y=v<.45?790:v<.7?790-440*(v-.45)/.25:350;return drop(x,y,.23)});
 b+=r(1300,690,530,140,"#e0c4a2",8,I,2)+e(1560,710,180,53,"#f9f3e4",I,2)+e(1560,709,145,31,"#c5ded9")+p("M1530 520 Q1530 610 1560 683","none","#a9e2d6",17);
 return b}
function network(t){let q=s(t),x,y;if(q<.22){x=280;y=l(430,790,q/.22)}else if(q<.6){x=l(280,1000,(q-.22)/.38);y=790}else if(q<.77){x=1000;y=l(790,350,(q-.6)/.17)}else{x=l(1000,1530,(q-.77)/.23);y=350}
 return camera(networkWorld(t)+drop(x,y,.36),x,y,1.05)}
function windowFly(t){let q=s(t),b=cityWorld(t);const win=r(-65,-120,670,1190,"#cdded2")+r(83,154,374,522,"#6f959a",10,I,4)+r(99,170,342,490,"#c6e8e5",3); // window surrounds moving exterior
 let inner='<clipPath id="windowClip"><rect x="99" y="170" width="342" height="490" rx="3"/></clipPath><g clip-path="url(#windowClip)">'+camera(b,310,490,.67)+'</g>';
 let world=win+inner+p("M270 170 V660 M99 415 H441","none","#6f959a",8)+r(66,675,408,25,"#bca486",4);
 // Zoom passes through the open window; the city fills the frame at the end.
 return q<.58?camera(world,270,415,l(1,4.1,q/.58)):camera(b,l(310,535,(q-.58)/.42),l(490,450,(q-.58)/.42),l(1.25,.95,(q-.58)/.42))}
function volume(t){let q=s(t);return r(0,0,540,960,C)+e(270,450,235,235,"#e3f1df")+many(13,i=>glass(72+(i%4)*132,290+Math.floor(i/4)*155,.36,Math.min(1,q*1.5+i*.04)))+many(6,i=>drop(70+i*80,790+20*Math.sin(i+t*5),.3))}
function sphere(t){let q=s(t);return r(0,0,540,960,"#e1eef1")+e(270,430,192,192,B,I,3)+a(270,430,12+q*35,p("M-151 -62 L-115 -135 -42 -144 -10 -77 -45 -30 -100 -20Z M-43 14 L15 49 3 116 -27 159 -63 85Z M29 -141 L103 -128 153 -61 133 -8 82 -27 55 20 25 -25Z M100 73 L145 67 170 113 119 139Z",G,"none"))+many(25,i=>{let a0=i*2*Math.PI/25+t*1.5;return drop(270+210*Math.cos(a0),430+210*Math.sin(a0),.22)})}
function timeWalk(t){let q=s(t),b=r(-200,-200,1100,1500,"#e8f1df")+r(-200,630,1100,650,"#c7d6ab")+p("M-200 760 Q170 670 330 760 T900 720 V1300 H-200Z","#d7bf93","none");b+=many(6,i=>person(45+i*145,690-i%2*24,1.35,t,i%4));return camera(b,l(170,660,q),480,1.05)}
function riverTravel(t){let q=s(t),b=r(-400,-500,1400,1900,"#dcefe9")+p("M-400 80 Q170 160 240 470 T950 900 L950 1400 H-400Z","#b8d4a8","none")+p("M-220 80 Q360 200 270 510 T780 1080","none","#76c7d1",245)+p("M-220 80 Q360 200 270 510 T780 1080","none","#b2e5e0",185)+many(18,i=>wave(-130+i*50,160+i*45+30*t,90));return camera(b,l(75,480,q),l(280,795,q),1.06)}
function freeze(t){let q=s(t),b=sea(t,230);b+=p("M30 470 Q130 355 270 390 T510 480 Q430 600 270 610 T30 470Z",q<.4?"#a9dfd9":"#d7f1ed",I,3)+many(20,i=>{let x=60+i*23,y=460+35*Math.sin(i*1.7);return p("M"+n(x)+" "+n(y)+" l"+n(24*q)+" "+n(-20*q)+" l"+n(12*q)+" "+n(34*q),"none","#8fc9d1",2)})+many(10,i=>drop(50+i*48,190+((t+i*.12)%1)*160,.25));return b}
function islandFly(t){let q=s(t),b=sea(t,260)+g(270,455,1.17,p(islandPath,"#d7f1ee",I,3)); // side-to-side ocean-level view
 b=sea(t,300)+p("M-40 520 Q120 410 300 440 T590 510 L590 575 Q280 625 -40 575Z","#b9e2e5",I,3)+p("M-40 520 Q120 410 300 440 T590 510 Q280 570 -40 520Z","#e1f3ed",I,2)+many(9,i=>p("M"+(i*65-20)+" "+(499-35*Math.sin(i))+" l26 -11 18 16","none","#a2cfd4",3))+g(70+q*390,700,.55,p("M-90 0 H90 L61 29 H-61Z","#ecdac5",I,3)+r(-20,-42,54,42,"#f6f3df",4,I,2));return camera(b,270,480,1+.12*q)}
function islandAerial(t){let q=s(t),b=r(-250,-400,1040,1760,B)+many(26,i=>wave((i*113+30*t)%900-180,80+i*42,88))+a(270,470,-18+35*q,p(islandPath,"#d9f2ed",I,3)+many(13,i=>p("M"+(90+i*29)+" "+(440+12*Math.sin(i))+" l16 17 -9 21","none","#9bcbd0",2)));return camera(b,270,470,l(.9,1.55,q))}
function iceDepth(t){let q=s(t),b=sea(t,350)+g(270,455,1.23,p("M-210 -20 L-155 -65 -42 -85 90 -63 205 -22 153 36 47 55 -70 66 -158 32Z","#e3f5ef",I,3)+p("M-210 -20 L-158 32 -70 66 47 55 153 36 205 -22 170 211 61 267 -65 279 -172 203Z","#a2d1d9",I,3)+p("M-165 75 L-97 142 -54 112 35 213 95 145 144 180","none","#d3eceb",5))+many(8,i=>e(60+i*63,820+14*Math.sin(i+t),4,5,"#e2f5ef"));return camera(b,270,l(410,560,q),1.07)}
function finish(t){let q=s(t);return room()+person(267,825,2.12,t,2,[270,530-7*Math.sin(q*Math.PI)])+e(270,360,14,4,"#d7a98c")}
function tally(t){let q=s(t);return r(0,0,540,960,C)+many(44,i=>{let x=45+(i*73)%450,y=170+(i*59+q*250)%580;return drop(x,y,.22+(i%4)*.1)})+glass(270,530,1.65,q)}

const H="#533d36",H2="#805b40",H3="#a77b54";
function strand(x,y,w,h,k=0,col=H,sw=2){return p("M"+n(x)+" "+n(y)+" Q"+n(x+w*.34)+" "+n(y-h)+" "+n(x+w*.62)+" "+n(y+h*.45)+" T"+n(x+w)+" "+n(y+k),"none",col,sw)}
function head(x,y,k,t){let b=g(0,0,1,e(0,8,110,135,"#dbab86",I,3)+e(-111,13,15,25,"#dba984",I,2)+e(111,13,15,25,"#dba984",I,2)+p("M-111 -20 Q-130 -141 -25 -153 Q99 -170 113 -45 L94 -10 Q45 -81 -24 -69 Q-75 -66 -111 -20Z",H,I,3)+many(28,i=>p("M"+n(-100+i*7)+" "+n(-28-50*Math.sin(i/27*Math.PI))+" Q"+n(-90+i*7)+" "+n(-117-32*Math.sin(i/27*Math.PI))+" "+n(-59+i*4)+" "+n(-123-20*Math.sin(i/27*Math.PI)),"none",i%3?H2:H3,2))+e(-40,4,8,10,I)+e(40,4,8,10,I)+p("M0 7 Q-13 38 5 39 M-25 69 Q0 82 25 69","none","#9e6954",3));return g(x,y,k,b)}
function scissors(x,y,k,t){let q=14*Math.sin(t*Math.PI*8);return g(x,y,k,a(0,0,-20,a(0,0,q,p("M0 0 L-102 -10 L-120 3 L0 12Z","#d9e8e4",I,2)+e(53,8,25,20,"none",I,9)+p("M0 5 L30 8","none",I,12))+a(0,0,-q,p("M0 0 L-102 10 L-120 -3 L0 -12Z","#b7ced0",I,2)+e(53,-8,25,20,"none",I,9)+p("M0 -5 L30 -8","none",I,12))+e(0,0,6,6,Y,I,2)))}
function salon(t){let q=s(t),b=r(-400,-300,1400,1800,"#e7efe4")+r(-400,720,1400,780,"#c9d4c5")+r(50,75,440,510,"#a4bfc0",28,I,3)+r(65,90,410,480,"#cde7e5",20)+r(160,690,220,55,"#b78e70",16,I,3)+r(252,740,36,113,"#98aeb1",4,I,2)+e(270,855,105,16,"#96a9a4",I,2)+r(160,490,220,220,T,48,I,3)+p("M157 515 Q270 450 383 515 L429 715 H111Z","#90bab1",I,3)+head(270,350,1.12,t)+scissors(420-65*q,240+15*q,.85,t);
 b+=many(12,i=>{let v=(t+i*.08)%1;return strand(235+i*7+v*20,260+v*450,22+v*12,12,4,i%2?H:H2,2)});
 return camera(b,270,l(360,670,q),l(1.07,.93,q))}
function floorTrack(t){let q=s(t),b=r(-500,-300,1700,1600,"#e4d3b8")+many(18,i=>p("M-500 "+(i*90-300)+" H1200","none","#c4b294",2))+many(13,i=>p("M"+(i*130-500)+" -300 V1300","none","#c4b294",2));
 b+=many(85,i=>{let x=100+(i*41)%400,y=380+(i*67)%240;return strand(x,y,20+i%25,7+i%13,i%8-4,i%3?H:H2,1.8)});
 b+=g(150+q*350,400,.9,a(0,0,-25,r(-10,-410,20,390,"#a27e59",5,I,2)+r(-80,-8,160,49,"#caa879",6,I,2)+many(25,i=>p("M"+(-75+i*6)+" 33 l-5 42","none",H2,2))));
 return camera(b,l(240,435,q),480,1.1)}
function macro(t){let q=s(t),b=r(0,0,540,960,"#f7ecda")+e(270,450,220,220,"#ead7bb")+many(65,i=>{let x=50+(i*83)%440,y=180+(i*59)%510;return strand(x,y,35+i%28,14+i%11,7,i%3?H:H2,2.3)});return camera(b,270,450,l(.94,1.55,q))}
function follicles(t){let q=s(t),b=r(-300,-400,1140,1800,"#f9e8d5")+p("M-300 430 Q0 370 270 430 T840 430 V1300 H-300Z","#e2b392","none")+p("M-300 470 Q0 410 270 470 T840 470","none","#bc8f72",4);
 b+=many(9,i=>{let x=-90+i*90,y=430+26*Math.sin(i);return e(x,y+104,25,83,"#c99278",I,1.5)+p("M"+x+" "+(y+130)+" Q"+(x-30)+" "+(y-60)+" "+(x+45)+" "+(y-200-70*q),"none",i%2?H:H2,11)+p("M"+(x+2)+" "+(y+99)+" Q"+(x-22)+" "+(y-66)+" "+(x+48)+" "+(y-200-70*q),"none",H3,2)});
 return camera(b,l(230,350,q),l(450,350,q),1.1)}
function measure(t){let q=s(t),b=r(0,0,540,960,C)+r(30,320,480,105,"#edcf90",10,I,2)+many(51,i=>p("M"+(40+i*9.2)+" 320 v"+(i%10===0?45:i%5===0?33:18),"none",I,i%10===0?2:1))+strand(40,280,460,25*(1-q),0,H,4)+e(40,280,6,6,H)+e(500,280,6,6,H);return camera(b,270,405,l(.95,1.08,q))}
function joinLine(t){let q=s(t),b=r(-500,-400,2400,1800,"#e8f0e2")+many(14,i=>r(-300+i*150,640,120,200,["#d4dfbc","#c3d3af","#e0d5b2"][i%3],10))+p("M-500 580 Q300 520 800 580 T1900 580","none","#b7c4b0",65);
 b+=many(9,i=>{let x=-150+i*210;return strand(x,460,210,30*(1-q),0,i%2?H:H2,4)})+many(8,i=>e(60+i*210,460,4,4,Y,I,1));return camera(b,l(100,1300,q),480,.96)}
function spool(t){let q=s(t);return r(0,0,540,960,C)+g(270,460,1.05,a(0,0,t*240,e(0,0,186,186,"#d9b78d",I,3)+many(28,i=>e(0,0,165-i*4.8,165-i*4.8,"none",i%3?H:H2,2.6))+e(0,0,32,32,"#f0d9b3",I,3)+e(0,0,13,13,I)))+p("M270 278 Q430 "+n(230+q*100)+" 540 120","none",H,4)}
function historyHair(t){let q=s(t),b=r(-500,-400,2300,1800,"#e9efdb")+r(-500,720,2300,600,"#c9d5a8")+p("M-500 790 Q320 680 700 790 T1800 740 V1400 H-500Z","#d7bd91","none");b+=many(10,i=>person(-150+i*190,720,1.36,t,i%4));b+=many(60,i=>strand(-200+(i*61)%1900,820+(i*27)%90,30,8,4,H,1.5));return camera(b,l(80,1450,q),490,1.0)}
const land="M-155 -72 L-125 -122 -62 -152 -4 -126 -14 -85 -55 -41 -98 -30 -139 -45Z M-49 6 L10 37 16 78 -19 145 -47 162 -73 86Z M23 -140 L96 -139 155 -89 164 -36 113 -8 67 -22 44 28 21 -15Z M98 77 L146 63 175 110 134 145 91 120Z";
function earthHair(t){let q=s(t),b=r(-300,-400,1140,1800,"#e0edf0")+e(270,455,195,195,B,I,3)+a(270,455,20+q*70,p(land,G,"none"))+many(36,i=>{let yy=440+i*.85;return e(270,yy,200+i*.25,61+i*.18,"none",i%3?H:H2,1.8)});return camera(b,270,455,l(.88,1.18,q))}
function belt(t){let q=s(t),b=r(-300,-400,1140,1800,"#e3eff0")+e(270,570,385,385,B,I,3)+g(270,570,1.85,a(0,0,15,p(land,G,"none")))+many(55,i=>p("M-300 "+n(448+i*2.4)+" Q270 "+n(387+i*2.4)+" 840 "+n(448+i*2.4),"none",i%4?H:H2,1.7));return camera(b,l(170,370,q),510,l(.88,1.22,q))}
const mexico="M-180 -95 L-143 -112 -109 -66 -72 -41 -32 -50 9 -28 30 12 82 18 116 50 146 66 170 52 193 72 161 105 120 114 76 89 44 65 4 66 -30 28 -68 8 -88 -31 -114 -48 -130 -22 -155 -57Z";
function mexicoCover(t){let q=s(t),b=r(0,0,540,960,"#9fd5dc")+g(270,470,1.12,p(mexico,"#c3d4a7",I,3));b+='<clipPath id="mx"><g transform="translate(270 470) scale(1.12)">'+p(mexico,"white","none")+'</g></clipPath><g clip-path="url(#mx)">'+''+'</g>'; // use whole paths only
 b+='<g clip-path="url(#mx)">'+many(Math.floor(115*q),i=>strand(45+(i*37)%460,330+(i*23)%285,65,13,6,i%3?H:H2,1.8))+'</g>';return camera(b,270,470,l(.92,1.12,q))}
function space(t){return r(-1000,-1200,3000,3400,"#314b64")+many(90,i=>e(-800+(i*211)%2600,-900+(i*137)%2800,i%7===0?3:1.5,i%7===0?3:1.5,"#e7efe9"))}
function earthOrbit(t){let q=s(t),b=space(t)+g(270,710,.82,e(0,0,195,195,B,I,3)+p(land,G,"none"))+p("M270 710 Q430 440 270 50","none","#b18865",4)+e(270+110*Math.sin(q*Math.PI),710-660*q,8,8,Y);return camera(b,270,l(590,230,q),l(1,.86,q))}
function solar(t){let q=s(t),b=space(t)+e(270,170,135,135,"#f5c56b","#fbe7ad",10)+many(18,i=>{let ang=i*Math.PI*2/18+t*.1;return p("M"+n(270+145*Math.cos(ang))+" "+n(170+145*Math.sin(ang))+" L"+n(270+160*Math.cos(ang))+" "+n(170+160*Math.sin(ang)),"none","#f7d797",4)})+g(270,770,.27,e(0,0,195,195,B,I,3)+p(land,G,"none"))+many(12,i=>p("M"+n(270+i*2)+" 714 Q"+n(100-i*6)+" 490 "+n(260+i*2)+" 300","none",i%3?"#b88f71":"#ecd2a7",1.5))+e(270-120*Math.sin(q*Math.PI),714-414*q,7,7,"#fff4c8");return camera(b,270,l(560,390,q),.91)}
function light(t){let q=s(t),b=space(t)+many(16,i=>p("M-250 "+(330+i*13)+" Q250 "+(420+i*12)+" 950 "+(350+i*13),"none","#947e74",1.5));let x=l(-60,700,q),y=390+30*Math.sin(q*Math.PI);b+=p("M"+n(x-150)+" "+n(y)+" H"+n(x),"none","#f4d990",7)+e(x,y,14,14,"#fff6d7")+e(x,y,32,32,"none","#f3d58b",2);return camera(b,x,470,1.1)}
function closing(t){let q=s(t),b=r(0,0,540,960,"#e5eee4")+r(0,730,540,230,"#c5d2c4")+head(270,375,1.26,t)+scissors(405-55*q,245,.8,t)+strand(270+20*q,230+420*q,46,17,5,H,2.8);return camera(b,270,l(370,630,q),1.03)}

// Continuous growth and scale transitions use the same visible amber filament.
// All segments of each take share one frame clock, with no reset at subtitles.
const filament="#8d5b36",shine="#d7ad70";
const rootPath=curve([[270,560],[265,480],[295,375],[330,270],[470,210],[660,265],[880,390],[1100,410],[1350,300],[1620,310]],250);
function drawFilament(points,width=6){const d=points.map((a,i)=>(i?"L":"M")+a[0].toFixed(3)+" "+a[1].toFixed(3)).join(" ");return p(d,"none",filament,width)+p(d,"none",shine,width*.25)}
function growthJourney(t){const q=smooth(t),tr=samplePath(rootPath,q),[x,y]=tr.point;
 let b=r(-650,-550,3100,2050,"#f4e9d5")+p("M-650 470 Q-180 390 270 470 T600 470 V1500 H-650Z","#e0b293","none")+p("M-650 470 Q-180 390 270 470 T600 470","none","#b98d74",4);
 b+=many(7,i=>{let xx=-55+i*93;if(i===3)return "";return e(xx,557+12*Math.sin(i),24,70,"#c9947e",I,2)+p("M"+xx+" 609 Q"+(xx-28)+" 445 "+(xx+39)+" 300","none",H2,8)});
 b+=e(270,560,28,74,"#bd8972",I,2)+e(270,560,13,23,"#e8bfa3");
 b+=many(12,i=>{let xx=640+i*115;return r(xx,500,93,180,["#d1d9bb","#dfe1c5","#bfd2b7"][i%3],6)+p("M"+xx+" 500 L"+(xx+45)+" 465 "+(xx+93)+" 500Z","#c0cead","none")});
 b+=drawFilament(tr.visible,7)+e(x,y,4,4,shine);
 return cinematicCamera(b,x,y+40,zoom(1.65,.68,t),[225,380])}
const orbitLead=curve([[-1100,860],[-770,800],[-400,530],[-80,510],[65,450]],150);
function orbitPoint(a){return [270+205*Math.cos(a),475+74*Math.sin(a)]}
function wrapJourney(t){let q=smooth(t),b=space(t)+e(270,475,190,190,B,"#d8e9e4",3)+a(270,475,12+22*q,p(land,G,"none"));
 // The approach and orbit share the same path endpoint and camera position.
 const wind=Math.max(0,(q-.30)/.70),theta=Math.PI+wind*Math.PI*6;
 const lead=samplePath(orbitLead,Math.min(1,q/.30));
 const connect=curve([...orbitLead.slice(-4),[65,475]],30);
 let points=lead.visible;
 if(q>=.30){points=[...orbitLead,...connect.slice(1)];let count=Math.max(2,Math.ceil(wind*270));for(let i=0;i<=count;i++){let u=i/count,a0=Math.PI+wind*Math.PI*6*u,pt=orbitPoint(a0);pt[1]+=wind*u*22;points.push(pt)}}
 const tip=points.at(-1),[x,y]=tip;
 // Render far side behind planet, near side in front for spatial depth.
 if(q>=.30){let rings="";for(let i=0;i<Math.min(36,Math.floor(wind*36));i++){let yy=475+i*.65;rings+=p("M65 "+yy+" A205 74 0 0 0 475 "+yy,"none",i%3?filament:shine,2)}b+=rings;}
 b+=drawFilament(points,4.5)+e(x,y,4,4,shine);
 let blend=smooth(Math.min(1,Math.max(0,(q-.15)/.6)));
 return cinematicCamera(b,mix(x,270,blend),mix(y,475,blend),zoom(1.55,.89,t),[270,470])}
export function frame(key,t){let b;switch(key){case"growthjourney":b=growthJourney(t);break;case"wrapjourney":b=wrapJourney(t);break;case"salon":b=salon(t);break;case"floor":b=floorTrack(t);break;case"macro":b=macro(t);break;case"follicles":b=follicles(t);break;case"measure":b=measure(t);break;case"join":b=joinLine(t);break;case"spool":b=spool(t);break;case"history":b=historyHair(t);break;case"earth":b=earthHair(t);break;case"belt":b=belt(t);break;case"mexico":b=mexicoCover(t);break;case"orbit":b=earthOrbit(t);break;case"solar":b=solar(t);break;case"light":b=light(t);break;case"closing":b=closing(t);break;default:throw Error("Unknown hair shot "+key)}
return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 540 960">'+r(0,0,540,960,W)+b+'</svg>'}
