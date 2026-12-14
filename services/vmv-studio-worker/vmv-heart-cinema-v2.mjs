import {camera,smooth,zoom,curve,samplePath,mix} from "./vmv-cinematic-camera.mjs";
const I="#405963",C="#fff2db",W="#e4f0e7",R="#bd565d",D="#903d49",G="#a6c9a4",B="#8ecbd5",Y="#f5d384";
const n=x=>Number(x.toFixed(4)),many=(k,f)=>Array.from({length:k},(_,i)=>f(i)).join("");
const r=(x,y,w,h,f,rx=0,st="none",sw=0)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+rx+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
const e=(x,y,rx,ry,f,st="none",sw=0)=>'<ellipse cx="'+n(x)+'" cy="'+n(y)+'" rx="'+n(rx)+'" ry="'+n(ry)+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
const p=(d,f="none",st=I,sw=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"/>';
const g=(x,y,k,b,angle=0)=>'<g transform="translate('+n(x)+' '+n(y)+') rotate('+n(angle)+') scale('+n(k)+')">'+b+'</g>';
const pulse=t=>1+.095*Math.pow(Math.max(0,Math.sin(t*Math.PI*2)),2);
function heart(x,y,k,t){return g(x,y,k*pulse(t),p("M-10 -87 C-67 -121 -114 -60 -91 5 C-78 55 -25 89 7 118 C43 90 96 24 97 -27 C98 -77 49 -111 17 -72 Z",R,D,3)+p("M-21 -73 L-25 -130 Q-12 -149 5 -130 L15 -76 M29 -81 L40 -129 Q62 -142 71 -125 L62 -65","none",D,20)+p("M-68 -57 Q-85 -18 -52 35","none","#e69b91",9)+p("M22 -58 Q9 -15 42 37","none","#a54350",7))}
const humanPath="M-28 -175 Q-75 -170 -79 -125 L-115 -13 Q-121 8 -100 13 L-62 -65 L-48 25 L-45 159 Q-43 178 -20 170 L0 43 L21 170 Q47 177 48 158 L48 24 L62 -65 L100 13 Q121 8 115 -13 L79 -125 Q75 -170 28 -175Z";
function person(x,y,k,t,mode=0){let skin=["#d7a27f","#a7745b","#ecc29d","#b98a66"][mode%4];return g(x,y,k,p(humanPath,"#eed7c2",I,2)+e(0,-210,42,46,skin,I,2)+p("M-40 -220 Q-48 -265 7 -261 Q46 -258 43 -211 L24 -237 Q-15 -230 -40 -220Z","#59483f",I,2)+p("M-55 -170 Q0 -150 55 -170 L70 -95 L43 -79 L43 12 H-43 L-43 -79 L-70 -95Z",["#7cb8b1","#d5ad80","#9cb4cf","#93b99a"][mode%4],I,2)+heart(13,-107,.19,t))}
const cable=(d)=>p(d,"none","#607a7c",15)+p(d,"none","#d8d9c0",6);
function signal(x,y,k=1){return g(x,y,k,e(0,0,11,11,"#fff2ad","#e0a64e",2)+e(0,0,4,4,"#fffdf1"))}
function chest(t){let q=smooth(t),b=r(-450,-450,1440,1900,W)+e(270,470,235,310,"#d1e3d5")+person(270,550,1.82,t*8);return camera(b,270,mix(480,358,q),zoom(.83,2.0,t))}
function sleeping(t){let q=smooth(t),b=r(-400,-450,1340,1900,"#dce8e4")+r(-400,660,1340,700,"#bccfcb")+r(75,210,180,215,"#a7c6cc",8,I,3)+e(165,295,45,45,"#fff4c8")+r(-50,540,630,215,"#a9b9b5",28,I,3)+r(-35,470,620,135,"#f5e8d5",25,I,3)+g(160,510,.92,person(0,0,.56,t*8,1),90)+r(210,493,350,115,"#8abbb6",14,I,2)+heart(250,520,.19,t*8);return camera(b,mix(270,250,q),mix(470,520,q),zoom(.92,1.28,t))}
function mechanism(t){let q=smooth(t),b=r(-500,-450,1540,1900,C)+heart(185,435,1.32,t*9)+r(340,360,130,175,"#a6c8be",18,I,3)+e(405,445,48,48,"#e6dfb9",I,3)+g(405,445,1,many(6,i=>g(0,0,1,r(-4,-44,8,30,"#6d9193",2),i*60+t*720)))+cable("M205 335 Q265 250 340 390")+signal(245+q*110,310+q*60);return camera(b,mix(175,405,q),445,zoom(1.15,1.02,t))}
const powerPath=curve([[-150,520],[110,620],[350,610],[620,415],[890,440],[1120,640],[1450,640]],180);
function generator(t){let q=smooth(t),b=r(-500,-500,2500,2200,W)+r(-500,860,2500,1100,"#c8d4b3")+many(12,i=>person(-120+(i%6)*145,360+Math.floor(i/6)*230,.46,t*7+i*.1,i%4));
 b+=r(900,310,410,390,"#b0c9c6",36,I,4)+e(1090,505,112,112,"#e2e8ce",I,3)+g(1090,505,1,many(10,i=>g(0,0,1,r(-13,-101,26,73,"#6b959a",8),i*36+t*640)))+e(1090,505,30,30,"#f5d991",I,2)+r(1330,430,100,250,"#91b1b5",12,I,3);
 const d=powerPath.map((a,i)=>(i?"L":"M")+n(a[0])+" "+n(a[1])).join(" ");b+=cable(d);for(let i=0;i<5;i++){let a=samplePath(powerPath,(q+i*.07)%1).point;b+=signal(a[0],a[1])}let a=samplePath(powerPath,q).point;return camera(b,a[0],a[1]-25,zoom(.87,.8,t))}
function bulb(x,y,k,on){return g(x,y,k,(on?e(0,-20,80,80,"#f9e7a5"):"")+e(0,-30,45,51,on?"#fff4a3":"#d9e3df",I,3)+p("M-17 2 L-11 28 H11 L17 2 M-17 8 L0 -8 L17 8","none",I,2)+r(-22,25,44,33,"#9aafb1",5,I,2)+p("M-19 34 H19 M-19 45 H19","none",I,2))}
function bulbs(t){let q=smooth(t),b=r(-500,-500,2300,2100,"#dce9e4")+many(55,i=>{let x=-80+(i%11)*135,y=210+Math.floor(i/11)*170;return bulb(x,y,.77,i/55<q+.12)});return camera(b,mix(40,1050,q),510,zoom(.9,.75,t))}
function house(x,y,k,on){return g(x,y,k,r(-67,-10,134,110,"#e9cfad",3,I,2)+p("M-83 -10 L0 -87 L83 -10Z","#ab8070",I,3)+r(-50,10,35,35,on?"#fff2a1":"#b9d7d8",2,I,2)+r(17,10,35,35,on?"#fff2a1":"#b9d7d8",2,I,2)+r(-15,52,30,48,"#8caeac",2,I,2))}
function homes(t){let q=smooth(t),b=r(-500,-500,2300,2100,"#dbe9e0")+r(-500,650,2300,1100,"#adc69f")+many(27,i=>house(-50+(i%9)*175,360+Math.floor(i/9)*205,.85,i/27<q+.18));return camera(b,mix(70,1270,q),510,zoom(.9,.75,t))}
function timeline(t){let q=smooth(t),b=r(-500,-500,2600,2000,"#e7eddb")+r(-500,680,2600,900,"#b8c9a0")+many(12,i=>person(-100+i*160,470,.8,t*8+i*.3,i%4))+many(12,i=>heart(-100+i*160,760,.20,t*8+i*.3));return camera(b,mix(60,1570,q),530,zoom(.92,.74,t))}
const us="M-210 -80 L-180 -130 -110 -115 -85 -92 -45 -115 5 -95 70 -100 120 -68 190 -68 200 -15 155 20 130 55 115 105 92 85 70 43 40 58 12 37 -33 78 -55 49 -105 35 -125 10 -180 -5Z";
function america(t){let q=smooth(t),b=r(-400,-500,1340,1900,"#9dced5")+g(270,475,1.18,p(us,"#a8c59b",I,3));let dots=many(130,i=>e(40+(i*61)%460,310+(i*39)%320,4,4,i/130<q?"#fff4a1":"#8fba9e"));b+='<clipPath id="us"><g transform="translate(270 475) scale(1.18)">'+p(us,"white","none")+'</g></clipPath><g clip-path="url(#us)">'+dots+'</g>';return camera(b,270,475,zoom(.85,1.12,t))}
function beats(t){let q=smooth(t),b=r(-500,-500,3100,2100,C)+many(42,i=>heart(-90+i*61,460,.23,t*11-i*.09));let x=mix(-90,2400,q);b+=signal(x,460,.75)+p("M-400 560 H2600","none","#b1c3bc",3);return camera(b,x,465,zoom(1.45,.75,t),[320,480])}
function ages(t){let q=smooth(t),b=r(-500,-500,2700,2100,"#dce8e0")+many(15,i=>{let x=-50+i*150;return e(x,440,60,60,"#f1e6c8",I,3)+p("M"+x+" 440 l"+n(36*Math.sin(t*35+i))+" "+n(-36*Math.cos(t*35+i))+" M"+x+" 440 v-28","none",I,4)+heart(x,570,.25,t*8+i)});return camera(b,mix(40,1900,q),480,zoom(.9,.72,t))}
function finish(t){let b=r(-400,-400,1340,1800,W)+e(270,460,230,300,"#d6e6d6")+person(270,530,1.66,t*9);return camera(b,270,mix(350,485,smooth(t)),zoom(1.7,.87,t))}

import {makeRoute,routeView,routeAudit} from "./vmv-camera-director-v2.mjs";
const gridRoute=makeRoute([[120,300],[340,275],[580,410],[810,365],[960,490],[940,690],[1120,890],[970,1100],[720,1150],[505,1000],[280,1050],[170,900],[250,760]]);
export const routeQuality=routeAudit(gridRoute);
const gridD=gridRoute.map((a,i)=>(i?"L":"M")+n(a[0])+" "+n(a[1])).join(" ");
function pole(x,y){return g(x,y,1,p("M0 0 V-138 M-34 -118 H34 M-24 -127 V-110 M24 -127 V-110","none","#566c74",6)+e(0,4,18,5,"#829b92"))}
function cityHouse(x,y,k,on){return g(x,y,k,e(25,96,86,24,"#a9b9a2")+house(0,0,1,on)+p("M67 -10 L96 -30 L96 73 L67 100Z","#baaa91",I,2)+p("M0 -87 L29 -106 L113 -30 L83 -10Z","#966f65",I,2)+p("M-4 100 L-29 145 H18 L27 100Z","#c4b49d","none"))}
function gridWorld(t,q){let b=r(-850,-850,3200,2900,"#e4eee2")+r(-850,700,3200,1500,"#a9c59e");
 b+=many(20,i=>e(-250+i*90,100+(i*43)%130,75,35,"#d1e3da"));
 b+=r(-100,140,650,410,"#c8d7c9",25,I,2)+r(-70,165,590,52,"#e3e9d6",8)+many(8,i=>person(30+(i%4)*132,340+Math.floor(i/4)*145,.35,t*7+i*.15,i%4));
 b+=r(710,180,520,510,"#a9c0c0",15,I,3)+p("M710 180 L755 128 H1268 L1230 180Z","#d3e0d8",I,3)+p("M1230 180 L1268 128 V644 L1230 690Z","#7f9fa5",I,3)+r(751,232,416,350,"#536e78",22,I,3)+e(960,400,130,130,"#d7e6d8",I,3)+g(960,400,1,many(12,i=>g(0,0,1,p("M-15 -108 L22 -105 L43 -30 L-22 -25Z","#789da2",I,1),i*30+t*640)))+e(960,400,34,34,Y,I,3);
 b+=r(800,746,500,330,"#d9d4c3",20,I,2)+p("M800 746 L850 705 H1340 L1300 746Z","#eae4d2",I,2);
 b+=many(6,i=>{let x=872+(i%3)*150,y=830+Math.floor(i/3)*135;return bulb(x,y,.69,q>.51+i*.028)});
 b+=p("M-400 1290 H1700 M-400 1380 H1700","none","#889e99",70)+p("M-400 1290 H1700 M-400 1380 H1700","none","#d4dac1",3);
 b+=many(12,i=>cityHouse(80+(i%4)*177,790+Math.floor(i/4)*165,.84,q>.74+i*.013));
 b+=many(5,i=>pole(150+i*140,1180));b+=p("M150 1062 Q220 1090 290 1062 Q360 1090 430 1062 Q500 1090 570 1062 Q640 1090 710 1062","none","#566c74",3);
 b+=cable(gridD);b+=p(gridD,"none","#d4bb75",2);
 for(let j=0;j<7;j++){let u=Math.max(0,q-j*.018),a=samplePath(gridRoute,u).point;b+=signal(a[0],a[1],j? .55:1)}
 return b;
}
// A single continuous world, with the same energy pulse crossing all three narration beats.
function powerNetwork(t){let q=smooth(t);return routeView(gridWorld(t,q),gridRoute,t,{from:1.22,to:.54,anchor:[270,390],anchorEnd:[270,480]})}
function bedNew(t){let q=smooth(t),b=r(-400,-450,1340,1900,"#dce8e4")+r(-400,690,1340,900,"#b8c9c1")+r(70,110,240,230,"#496a83",12,I,4)+e(238,180,30,30,"#f5e7bb")+many(8,i=>e(90+i*24,140+i*13%120,2,2,"#f6efc9"))+r(30,545,480,180,"#9daca6",18,I,3)+r(32,485,476,120,"#f5ebd8",22,I,3)+e(135,490,67,39,"#e8d7c5")+e(137,473,45,36,"#dba986",I,2)+p("M94 467 Q91 421 144 433 Q178 439 178 459 Q130 441 94 467Z","#65524a",I,2)+p("M120 480 q7 5 14 0 M146 479 q7 5 14 0","none",I,2)+p("M176 480 Q240 435 414 475 L486 567 H170Z","#7daea9",I,3)+e(235,491+3*Math.sin(t*12),38,24,"#a4cac1")+heart(235,493,.17,t*8)+p("M260 530 Q330 520 415 548","none","#61938d",3);return camera(b,mix(235,165,q),mix(400,480,q),zoom(.85,1.25,t))}
function mechanicalNew(t){let q=smooth(t),b=r(-450,-450,1440,1900,C)+heart(220,410,1.1,t*8)+p("M220 510 V585 H370 V480","none","#879c9a",16)+r(300,355,150,154,"#b5c8c1",12,I,3)+e(375,430,50,50,"#e0dbb8",I,3)+g(375,430,1,many(8,i=>g(0,0,1,r(-5,-44,10,31,"#75979a",2),i*45+t*700)))+p("M375 480 L"+n(375+35*Math.sin(t*18))+" 585","none","#607f83",8)+signal(220+150*q,585,.7);return camera(b,mix(220,380,q),mix(370,530,q),zoom(1.15,1.04,t))}
function historyNew(t){let q=smooth(t),b=r(-600,-600,2500,2200,"#e5eedc")+r(-600,670,2500,850,"#aabf9c")+p("M-500 660 L-250 230 0 660 L230 330 480 660Z","#b6c7a9","none")+p("M-140 680 Q320 530 670 690 T1700 640","none","#c2b49a",105);
 b+=g(95,560,.9,p("M-100 80 L-60 -65 Q0 -145 60 -65 L100 80Z","#aa9981",I,3)+e(0,20,41,60,"#6b665d"))+many(7,i=>person(280+i*170,520+i%2*60,.67,t*8+i*.2,i%4))+many(6,i=>r(850+i*116,640-(100+i*27%180),82,100+i*27%180,"#a8bfb9",3,I,2));
 return routeView(b,makeRoute([[140,480],[450,550],[770,410],[1300,490]]),t,{from:.94,to:.74})}
function countryNew(t){let q=smooth(t),b=r(-700,-650,1940,2300,"#a1c9d1")+g(270,480,1.32,p(us,"#a9c5a1",I,3));
 b+=many(45,i=>{let x=100+(i*71)%340,y=425+(i*29)%105;return e(x,y,6+i%3,5+i%2,i/45<q+.2?"#f9df87":"#759e89",i/45<q+.2?"#e6b95e":"none",1.3)});
 b+=many(7,i=>g(100+i*59,560-i%2*16,.29,cityHouse(0,0,1,q>i*.1)));
 return camera(b,mix(340,260,q),mix(550,465,q),zoom(1.45,.72,t))}
function cityYears(t){let q=smooth(t),b=r(-500,-500,2400,2000,"#d8e5e0")+r(-500,690,2400,900,"#a5b9a1");b+=many(12,i=>{let x=-130+i*135,h=135+i*67%240;return r(x,690-h,100,h,"#9db8b9",6,I,2)+many(5,j=>many(3,k=>r(x+12+k*26,702-h+j*24,13,13,i/12<q+.15?"#fce7a1":"#d1dfd8",2)))});
 b+=p("M-500 765 H1900","none","#849997",74)+many(5,i=>g(-80+i*270+t*65,765,.62,r(-48,-14,96,28,"#cbab80",8,I,2)+e(-25,12,8,8,I)+e(25,12,8,8,I)));
 return routeView(b,makeRoute([[1150,550],[780,425],[420,530],[65,455]]),t,{from:.82,to:1.06})}
function timeSpiral(t){let q=smooth(t),b=r(-550,-600,1640,2200,"#e7ebd7");let points=Array.from({length:180},(_,i)=>{let a=i/179*Math.PI*5,rad=30+i*1.9;return [270+rad*Math.cos(a),480+rad*Math.sin(a)]});let d=points.map((a,i)=>(i?"L":"M")+n(a[0])+" "+n(a[1])).join(" ");b+=p(d,"none","#afbeb0",12);
 b+=many(31,i=>{let u=i/30,a=samplePath(points,u).point;return heart(a[0],a[1],.17,t*12+i*.14)});let tip=samplePath(points,q).point;b+=signal(tip[0],tip[1],1);return routeView(b,points,t,{from:1.35,to:.68})}
function clockYears(t){let q=smooth(t),b=r(-500,-500,1540,1960,C)+e(270,460,210,210,"#d7dfd0",I,4)+e(270,460,192,192,"#f7edce",I,2)+many(60,i=>g(270,460,1,p("M0 -185 V"+(i%5===0?-163:-176),"none",I,i%5===0?4:2),i*6))+g(270,460,1,p("M0 0 V-145","none","#bb6760",5),t*3600)+g(270,460,1,p("M0 0 V-105","none",I,7),t*780)+e(270,460,9,9,I)+heart(270,725,.38,t*9);return camera(b,mix(270,285,q),mix(465,495,q),zoom(1.32,.88,t))}
function endingNew(t){let q=smooth(t),b=r(-400,-400,1340,1900,"#e4efe3")+r(-400,680,1340,900,"#b4c9ae")+e(270,390,210,210,"#d4e4cc")+person(270,520,1.57,t*8)+e(207,190,5,7,I)+e(333,190,5,7,I)+p("M250 230 Q270 245 290 230","none","#a46f58",4);return camera(b,mix(285,270,q),mix(350,460,q),zoom(1.52,.89,t))}
export function frame(key,t){const f={chest,bedNew,mechanicalNew,powerNetwork,historyNew,countryNew,cityYears,timeSpiral,clockYears,endingNew}[key];if(!f)throw Error("Unknown V2 shot "+key);return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 540 960">'+r(0,0,540,960,W)+f(t)+'</svg>'}
