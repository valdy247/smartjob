// Cinematic composition presets and articulated assets, independent of any particular script.
import {ink,n,many,rect,ellipse,path,group,paper,person} from "./vmv-overnight-art.mjs";
export const ENVIRONMENTS=["bathroom","pipe_tunnel","treatment_plant","laboratory","city","landscape","space","prehistoric","interior","microscopic","historical","farmland","waterway"];
export const HERO_ASSETS=["human_chain","handshake","pipe_cutaway","water_filter","water_tank","digester","power_station","tap","eiffel","planet_chain","water_molecule","human_signal"];
const C="#304651",L="#f6e5c6",B="#68bdd1",G="#80a98e";
const hue=(v,scale)=>"#"+[1,3,5].map(i=>Math.round(Math.min(255,parseInt(v.slice(i,i+2),16)*scale)).toString(16).padStart(2,"0")).join("");
const floor=(y,c)=>rect(-1,y,542,960-y,c);
const tiles=(x,y,w,h,c)=>rect(x,y,w,h,c)+many(Math.ceil(w/72),i=>path("M"+(x+i*72)+" "+y+" v"+h,"none",hue(c,.85),1.4))+many(Math.ceil(h/75),i=>path("M"+x+" "+(y+i*75)+" h"+w,"none",hue(c,.85),1.4));
const cloud=(x,y,k)=>group(x,y,k,ellipse(-23,2,37,23,"#f3f3e3")+ellipse(0,-18,40,32,"#f7f5e8")+ellipse(31,4,33,20,"#f3f3e3"));
function facade(x,y,w,h,c){return rect(x,y,w,h,c,2,C,1.4)+rect(x+w*.8,y,w*.2,h,hue(c,.8))+many(Math.min(6,Math.floor(h/45)),i=>many(Math.max(1,Math.floor(w/30)),j=>rect(x+7+j*27,y+13+i*43,14,23,i%3===1?"#e7d6a0":"#6b9da9",2,C,.6)))}
function hills(y,c,d){return path("M0 "+y+" Q110 "+(y-110*d)+" 230 "+(y-20*d)+" T540 "+(y-10*d)+" V960 H0Z",c,"none")}
export function environment(name,bg,cam,t){
 const p=(cam[0]-270)*.06,sky=rect(0,0,540,960,bg);
 let s=sky;
 if(name==="space"){return rect(0,0,540,960,"#10233c")+many(92,i=>ellipse(((i*137-p+5400)%540),((i*193+cam[1]*.03+9600)%960),i%13===0?2:0.8,i%13===0?2:0.8,i%7===0?"#b6d2e4":"#f3efcd"))+ellipse(490,10,210,170,"#172e48")}
 if(name==="bathroom"||name==="interior"||name==="laboratory"){
  const wall=name==="bathroom"?"#c9d9d9":name==="laboratory"?"#c3d1cb":"#e0d2bd";s=tiles(0,0,540,625,wall)+floor(625,"#9aaea9")+many(8,i=>path("M270 625 L"+(i*150-260)+" 960","none","#859d99",1.6))+many(5,i=>path("M0 "+(625+i*i*17)+" H540","none","#829a95",1.5));
  if(name==="bathroom")s+=rect(350-p,95,142,220,"#9ab8c4",6,C,3)+rect(360-p,105,122,200,"#dceced",3)+path("M421 "+105+" v200 M"+(360-p)+" 205 h122","none","#a2bbbf",4)+rect(0,590,540,35,"#7da09e");
  else if(name==="laboratory")s+=rect(0,355,540,25,"#8aa4a5")+many(7,i=>group(28+i*81-p,305,1,rect(-17,-45,34,62,"#d5e6df",5,C,1)+rect(-13,-9,26,22,i%2?"#8dbbc6":"#92b59c",3)))+rect(0,620,540,25,"#5d8189");
  else s+=rect(40-p,110,130,185,"#acb7a9",4,C,2)+rect(50-p,120,110,165,"#c4d9d7")+rect(390-p,295,150,220,"#abbdad",4)+rect(0,600,540,25,"#aa987e");
  return s;
 }
 if(name==="pipe_tunnel"){
  return rect(0,0,540,960,"#7e6856")+many(9,i=>path("M0 "+(i*125+40)+" Q160 "+(i*125+75)+" 360 "+(i*125+15)+" T540 "+(i*125+42),"none",i%2?"#9f8569":"#604f47",12))+many(110,i=>ellipse((i*137+p+5400)%540,(i*197)%960,i%5+1,i%3+1,i%2?"#aa8d71":"#665448"))+path("M-150 630 Q220 120 700 490","none","#4c4b4a",175)+path("M-150 630 Q220 120 700 490","none","#737d7a",146)+path("M-150 603 Q220 93 700 463","none","#94a4a0",12);
 }
 if(name==="microscopic"){return rect(0,0,540,960,"#284e61")+many(46,i=>ellipse((i*103+p+5400)%540,(i*137+t*19)%960,9+i%6*5,7+i%5*3,i%2?"#3b6878":"#416c77"))+many(15,i=>ellipse((i*179+5400-p)%540,(i*217)%960,19,19,"none","#69949a",1.3));}
 if(name==="waterway"){s=rect(0,0,540,960,"#83bbcc")+cloud(120-p,100,.8)+hills(420,"#7fa5a1",1.2)+hills(520,"#729889",.8)+floor(530,"#478da6")+many(18,i=>path("M0 "+(550+i*26)+" Q130 "+(540+i*26+Math.sin(t*5+i)*9)+" 270 "+(550+i*26)+" T540 "+(550+i*26),"none",i%3===0?"#a6d8d9":"#66aec0",2.4));return s;}
 s=rect(0,0,540,960,name==="prehistoric"?"#d8b985":"#a8d2df")+cloud(120-p,105,.8)+cloud(430-p,173,.65)+hills(445,name==="prehistoric"?"#b8a680":"#a0bab0",1.2)+hills(570,"#88aa94",.7)+floor(620,name==="city"?"#8fa39e":"#a6b68d");
 if(name==="city"||name==="treatment_plant"){
  s+=many(8,i=>facade(i*83-60-p,365+(i*41)%130,72,255-(i*41)%130,name==="city"?"#94aeb2":"#b2c1b7"))+floor(620,"#8d9d98")+path("M0 735 H540","none","#e5d9a9",4)+many(7,i=>rect(i*91-15,732,47,4,"#f0e6ce"));
 }else if(name==="historical"){s+=many(6,i=>group(i*105-30-p,530,1,path("M-50 20 L0 -70 50 20Z","#b69b76",C,2)+rect(-42,20,84,68,"#c4af86",2,C,2)+rect(-12,42,24,46,"#876f59")));}
 else if(name==="prehistoric"){s+=many(7,i=>group(i*90-p,560,1,path("M0 35 Q-12 -30 4 -85","none","#617b60",8)+many(6,j=>group(0,-85,1,path("M0 0 Q40 -50 80 -3 Q35 -9 0 0Z","#557b60","none"),j*60))));}
 else if(name==="farmland"){s+=many(11,i=>path("M270 610 L"+(i*110-280)+" 960","none","#819770",9))+many(12,i=>path("M0 "+(640+i*26)+" H540","none","#bdc7a1",2));}
 else s+=many(9,i=>group(i*85-55-p,590,.55,rect(-6,-35,12,105,"#7e8065")+ellipse(0,-65,53,76,"#709b7e",C,1)));
 return s;
}
function human(x,y,k,mode,t,linked=true){
 const skin=["#cf9875","#9a6c50","#e7b98f","#b58260"][mode%4],shirt=["#328c9d","#d0a24f","#b36f6e","#617eae"][mode%4],shade=hue(shirt,.72);
 const a=2*Math.sin(t*7+mode);
 return group(x,y,k,ellipse(0,95,42,7,"#6b8179")+path("M-23 22 L-27 70 -33 91 H-9 L0 42 10 91 H35 L25 70 23 22Z","#3b596b",C,1.5)+path("M-29 -54 Q-18 -68 0 -68 Q20 -68 29 -54 L36 26 H-36Z",shirt,C,2)+path("M-29 -50 L-34 18 -21 24 L-15 -53Z",shade,"none")+path("M-24 -46 L-49 "+(-40+a)+" -74 -44 M24 -46 L49 "+(-40-a)+" 74 -44","none",skin,15)+ellipse(-75,-44,9,8,skin,C,1)+ellipse(75,-44,9,8,skin,C,1)+ellipse(0,-87,29,34,skin,C,2)+path("M-28 -87 Q-34 -130 0 -122 Q34 -123 29 -87 L10 -105 -9 -98Z","#4b423c",C,1)+ellipse(-9,-85,2.2,3,C)+ellipse(9,-85,2.2,3,C)+path("M-7 -72 Q0 -67 7 -72","none","#8a5f4d",1.5)+path("M0 -86 l-3 7 h5","none","#a9785f",1.3));
}
export function hero(type,t,fill){
 switch(type){
 case "human_chain":case "human_signal":{
  // Adjacent wrists share the same world-space anchor; the wave lights connected hands, not a separate line.
  const count=5,phase=t*(count-1);
  return many(count,i=>human((i-2)*150,0,.92,i,t))+many(count-1,i=>{let x=(i-1.5)*150;return ellipse(x,-40.5,9,8,"#ce9974",C,1.5)+(type==="human_signal"?ellipse(x,-40.5,7+Math.max(0,1-Math.abs(phase-i))*13,7+Math.max(0,1-Math.abs(phase-i))*13,"none","#f6d36f",Math.max(1,4-2*Math.abs(phase-i))):"")})
 }
 case "handshake":{
  return path("M-110 12 L-44 -35 -16 -28 22 -49 47 -31 62 -10 45 18 3 45 -24 31 -43 32 -91 67Z","#d1a07d",C,2)+path("M110 -25 L58 -45 31 -34 -10 -11 -23 7 -16 19 -1 21 18 8 40 23 56 15 110 44Z","#a8795d",C,2)+path("M-35 12 L-15 30 M-24 1 L-2 21 M-9 -10 L13 9 M28 8 L42 18","none","#805b4c",2.4)+path("M-135 13 L-92 -3 -72 55 -118 80Z","#388d9b",C,3)+path("M82 -52 L135 -42 128 58 83 43Z","#647fa5",C,3);
 }
 case "pipe_cutaway":{
  return path("M-150 -64 H150 V64 H-150Z","#758f96",C,3)+path("M-150 -43 H150 V43 H-150Z","#31576a",C,2)+path("M-150 2 Q-90 -12 -30 1 T90 1 T150 2 V43 H-150Z","#55a9c5","none")+many(13,i=>ellipse(-150+(i*27+t*160)%300,17+Math.sin(i*4+t*10)*12,4+i%4,3+i%3,"#a5dce0"))+many(6,i=>path("M"+(-145+i*60)+" -64 v21 M"+(-145+i*60)+" 43 v21","none","#a5b9b9",4))+path("M-150 -50 H150","none","#bccccc",3);
 }
 case "water_tank":case "digester":{
  return rect(-95,-35,190,115,type==="digester"?"#829a86":"#a8bdba",7,C,3)+ellipse(0,-35,95,35,"#e2e7d7",C,3)+ellipse(0,-33,82,27,type==="digester"?"#7f765c":"#62b6cc",C,2)+path("M-80 -32 Q0 -5 80 -32","none","#bbd8d1",2)+many(9,i=>ellipse(-65+(i*23+t*20)%130,-33+Math.sin(i*3+t*8)*11,5+i%4,3+i%3,type==="digester"?"#d8bc7f":"#c6ebdf"))+rect(-95,37,190,22,"#728b8b")+rect(-104,60,208,14,"#506e73",3,C,2)+rect(-105,-17,21,62,"#869d9c",2,C,2)+many(5,i=>path("M-106 "+(-8+i*11)+" h23","none",C,1.4))+path("M95 5 H140 V65","none","#768d91",15)+path("M95 5 H140 V65","none","#b6cccc",8);
 }
 case "water_filter":{
  return rect(-95,-75,190,150,"#baccc8",6,C,3)+rect(-79,-61,158,122,"#507b8b",3,C,2)+many(9,i=>rect(-73+i*17,-59,5,118,i%2?"#c5d6c5":"#8fb7bb"))+many(15,i=>ellipse(-70+(i*21+t*170)%140,-51+(i*19)%102,3,3,"#bde7e6"))+path("M-145 0 H-95 M95 0 H145","none","#79999d",26)+path("M-145 0 H-95 M95 0 H145","none","#afd1d3",15)+rect(-85,69,170,12,"#547379",3);
 }
 case "power_station":{
  return rect(-95,-50,190,115,"#a1b4ae",4,C,3)+ellipse(-30,4,43,43,"#3a6976",C,2)+group(-30,4,1,many(7,i=>group(0,0,1,path("M-5 -32 L10 -32 15 -7 -5 -5Z","#c8d7ca",C,1),i*360/7)),t*720)+ellipse(-30,4,8,8,"#d7ca8a")+rect(35,-28,42,65,"#476873",4,C,2)+many(4,i=>ellipse(48,-16+i*13,4,4,"#e7d28b"))+path("M95 2 H125 V-66 H157","none","#e3c16d",6)+path("M-107 66 H108","none",C,9);
 }
 case "tap":return path("M-50 80 V-30 Q-50 -60 -15 -60 H35 Q65 -60 65 -25 V-5","none",C,30)+path("M-50 80 V-30 Q-50 -60 -15 -60 H35 Q65 -60 65 -25 V-5","none","#c0d1d0",24)+path("M-50 -45 H-85 M-50 -45 H-15","none","#829b9d",12)+many(5,i=>ellipse(65,5+(i*18+t*90)%88,4,8,"#79cde0"));
 case "eiffel":return path("M-75 91 Q-26 8 -17 -65 L-4 -65 -2 -105 H2 L4 -65 H17 Q26 8 75 91 H48 L0 -5 -48 91Z","#998565",C,2)+path("M-28 -30 H28 M-36 5 H36 M-55 48 H55 M-26 4 L26 45 M26 4 L-26 45 M-45 48 L45 85 M45 48 L-45 85","none","#ddcba1",3);
 case "planet_chain":return ellipse(0,0,75,75,"#5dabc0",C,2)+path("M-48 -40 L-15 -57 10 -25 -6 -5 -42 -11Z M-4 8 L21 22 5 63 -13 44Z M25 -48 L58 -27 45 3 15 -8Z","#80ad8b","none")+many(38,i=>{let a=i*Math.PI*2/38+t*.4;return group(88*Math.cos(a),88*Math.sin(a),.08,person(0,0,1,0,i,false),a*180/Math.PI+90)})+ellipse(0,0,88,88,"none","#e0c279",1.2);
 case "water_molecule":return path("M-42 31 L0 -8 42 31","none","#d8e7df",12)+ellipse(0,-8,33,33,"#5eb4cc",C,2)+ellipse(-42,31,22,22,"#e6eadf",C,2)+ellipse(42,31,22,22,"#e6eadf",C,2)+ellipse(-9,-20,8,6,"#b8e0e4");
 default:throw Error("Unknown cinematic hero "+type);
 }
}
