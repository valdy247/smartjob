import {pose,drawCharacter,ik} from "./vmv-narrative-character.mjs";
import {ACTIONS} from "./vmv-narrative-contract.mjs";
const ink="#26394a",colors={blue:"#3288b0",green:"#558b77",rust:"#bb7654",navy:"#44586f"};
const S=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},N=x=>Math.round(x*10)/10,L=(a,b,t)=>a+(b-a)*t;
const esc=x=>String(x).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const R=(x,y,w,h,f,r=0,s="none",sw=0)=>'<rect x="'+N(x)+'" y="'+N(y)+'" width="'+N(w)+'" height="'+N(h)+'" rx="'+r+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const E=(x,y,rx,ry,f,s="none",sw=0)=>'<ellipse cx="'+N(x)+'" cy="'+N(y)+'" rx="'+N(rx)+'" ry="'+N(ry)+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const P=(d,f="none",s=ink,w=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const T=(x,y,s,size=22,fill="#eaf1ed",weight=400)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="DejaVu Sans" font-size="'+size+'" font-weight="'+weight+'" fill="'+fill+'">'+esc(s)+'</text>';
const G=(x,y,s,b)=>'<g transform="translate('+N(x)+' '+N(y)+') scale('+s+')">'+b+'</g>';
const A=(x,y,angle,b)=>'<g transform="translate('+N(x)+' '+N(y)+') rotate('+N(angle)+')">'+b+'</g>';
const clamp01=t=>Math.max(0,Math.min(1,t));
const ease=(t,a,b)=>S((t-a)/(b-a));
const mix=(a,b,t)=>[L(a[0],b[0],t),L(a[1],b[1],t)];
const radians=a=>a*Math.PI/180;
const rotate=(p,a)=>[p[0]*Math.cos(radians(a))-p[1]*Math.sin(radians(a)),p[0]*Math.sin(radians(a))+p[1]*Math.cos(radians(a))];
const shadow=(x,y,rx,ry=7)=>E(x,y,rx,ry,"#213a4330");
const grain=(w,h,n=100)=>Array.from({length:n},(_,i)=>E((i*79.27)%w,(i*43.11)%h,1.2+(i%4)*.4,.8,"#243c4220")).join("");
const pile=(x,y,k=1,seed=0)=>Array.from({length:Math.round(42*k)},(_,i)=>{let a=Math.sin(i*91.7+seed)*42*k,b=Math.cos(i*47.2+seed)*8*k;return P("M"+N(x+a)+" "+N(y+b)+" q-5 -7 7 -9","none",["#4d322a","#302d2c","#8e6245"][i%3],2);}).join("");
const bag=(x,y,k=1)=>G(x,y,k,P("M-10 -50 Q-37 -43 -48 -6 Q-53 11 -20 16 Q40 19 49 2 Q43 -33 11 -50 L18 -63 -20 -63Z","#344752",ink,3)+P("M-12 -50 L12 -50 M-30 -20 Q-12 -33 -7 -44 M26 -16 L18 -37","none","#65717a",3));
const wheel=(x,y,r,a)=>G(x,y,1,E(0,0,r,r,"#273747",ink,3)+E(0,0,r*.54,r*.54,"#a1b1b2")+A(0,0,a,Array.from({length:5},(_,i)=>A(0,0,i*72,P("M0 0 L0 "+r*.44,"none","#536b76",3))).join("")));
const truck=(x,y,k,a,unload=0)=>G(x,y,k,R(-145,-125,188,93,"#558c72",11,ink,3)+P("M-140 -121 H33 L35 -35 H-140Z","#689d7f",ink,3)+P("M40 -112 H88 L125 -73 V-28 H40Z","#e5b76c",ink,3)+P("M50 -103 H83 L107 -76 H50Z","#bcdce2",ink,2)+R(-147,-33,280,13,"#41586b",4)+R(115,-49,14,13,"#f7df99",3)+Array.from({length:4},(_,i)=>R(-127+i*36,-110,23,63,"#4e7e67",5)).join("")+wheel(-94,-19,27,a)+wheel(87,-19,27,a)+A(-144,-78,-55*unload,R(-12,-42,19,81,"#86a194",5,ink,2)));
const bin=(x,y,k=1,open=0)=>G(x,y,k,P("M-46 -105 L43 -105 35 -6 H-35Z","#557465",ink,3)+R(-30,-87,12,62,"#739180",4)+R(8,-87,12,62,"#739180",4)+A(-46,-105,-open*45,R(0,-9,92,14,"#385c50",4,ink,2))+E(-28,-2,10,10,ink)+E(27,-2,10,10,ink));
const landfill=(u)=>R(0,0,540,610,"#cbdde2")+E(420,115,57,57,"#ffdc9c")+P("M0 375 Q100 270 210 370 Q360 250 540 370 V610H0Z","#9cb7a0","none")+P("M0 465 Q100 405 200 436 T540 440 V610 H0Z","#a18e70","none")+R(0,520,540,90,"#857764");
const rubbish=(x,y,k=1)=>G(x,y,k,Array.from({length:47},(_,i)=>{const a=Math.sin(i*75.3)*90,b=Math.cos(i*11.8)*28,f=["#6e7664","#9e8469","#bcc0a2","#82766e","#ae805e"][i%5];return A(a,b,i*31,i%4===0?P("M-13 -5 L8 -11 15 8 -9 12Z",f,ink,.8):i%4===1?R(-5,-13,10,24,f,4,ink,1):i%4===2?P("M-11 -8 Q-3 -17 11 -6 L14 9 H-12Z",f,ink,1):R(-14,-7,27,14,f,2,ink,.8));}).join(""));
const shop=()=>R(0,0,540,610,"url(#roomwall)")+R(0,0,540,38,"#456567")+R(0,427,540,183,"url(#floor)")+
 Array.from({length:6},(_,i)=>P("M0 "+(438+i*i*7)+" H540","none","#7c9a9a",1)).join("")+
 Array.from({length:7},(_,i)=>P("M270 427 L"+(-260+i*170)+" 610","none","#77918e",1)).join("")+
 R(22,78,155,210,"#466a6c",8)+R(28,84,143,198,"url(#glass)",5)+P("M100 85 V282 M28 179 H171","none","#668b8d",4)+P("M35 95 L98 95 L35 167Z","#f4faf3","none")+
 R(301,70,196,249,"#4e6d6b",12)+R(309,78,180,233,"url(#glass)",8)+P("M321 86 H410 L320 196Z","#eff6f0","none")+
 R(290,320,218,15,"#6b4e3a",4)+R(302,335,194,87,"#946c50",4,ink,1.5)+R(316,345,164,27,"#a88566",3)+R(316,379,164,31,"#a88566",3)+R(375,355,40,4,"#40565a",2)+R(375,390,40,4,"#40565a",2)+
 R(29,312,150,10,"#876c50",3)+R(43,274,20,38,"#75a7a7",4)+R(79,260,20,52,"#e1b078",3)+R(115,280,28,32,"#829b79",4)+R(153,287,12,25,"#5d7a8c",3)+
 R(30,49,480,8,"#efd9a0",4)+grain(540,427,65);
const street=()=>R(0,0,540,610,"#d0e3e4")+R(0,140,280,325,"#c2b29a")+R(32,205,190,215,"#436e73",7)+T(127,185,"BARBERÍA",23,ink,700)+R(44,217,80,193,"#b3d5d8",4)+R(132,217,78,193,"#b3d5d8",4)+R(0,465,540,36,"#a7b1aa")+R(0,501,540,109,"#667e88")+P("M0 566 H540","none","#eedaa5",4);
function person(s,x,y,scale,time,target=null,mirror=1,second=null){
 const p=pose(s.body,"normal",time),h=p.r.height;
 if(time===0){
  p.legs.forEach((l,i)=>{l.ankle=[(i?16:-18)*h,-p.r.shoeH];l.knee=ik(l.a,l.ankle,p.r.thigh,p.r.shin,1);});
 }
 for(const [i,w] of [[0,target],[1,second]])if(w){
  const a=p.arms[i].a,d=Math.hypot(w[0]-a[0],w[1]-a[1]);
  if(d>p.r.upper+p.r.fore-0.05||d<Math.abs(p.r.upper-p.r.fore)+.05)throw Error("Unreachable prop contact "+s.action+" "+d.toFixed(2));
  p.arms[i]={a,e:ik(a,w,p.r.upper,p.r.fore,-1),w};
 }
 return G(x,y,scale,'<g transform="scale('+mirror+' 1)">'+drawCharacter(p,{shirt:colors[s.color],hat:false})+'</g>');
}
function gripHand(x,y,angle,k=1,skin="#e8b28a"){
 return G(x,y,k,A(0,0,angle,P("M-9 -5 Q-4 -9 2 -6 L8 -3 Q11 0 7 3 Q8 6 4 7 L-4 7 Q-10 5 -9 -5Z",skin,ink,1.3)+P("M0 -3 l5 1 M0 0 l5 1 M-1 3 l5 1","none","#9e7158",.8)));
}
function carriedBag(x,y,k=1,angle=0){return A(x,y,angle,bag(0,62*k,k));}
function strand(x,y,i,k=1,angle=0){return A(x,y,angle,P("M0 0 q"+N(-6*k)+" "+N(-5*k)+" "+N(3*k)+" "+N(-13*k),"none",["#47342d","#78533d","#302c2c"][i%3],1.6*k));}
function sweptHair(t,headX,floorY){
 return Array.from({length:56},(_,i)=>{const born=(i%28)/32,dt=Math.max(0,t-born),x=headX+(i%11-5)*9+(i%2?1:-1)*Math.min(dt,.34)*22,y=Math.min(floorY+(i%4)*2,245+(i%7)*4+1800*dt*dt);return t>=born?strand(x,y,i,.8,i*19+dt*40):""}).join("");
}
export function stage(s,t){const q=S(t),phase=t*Math.PI*4,body=s.body, h=pose(body,"normal",0).r.height;
 switch(s.action){
 case "cut": {const work=ease(t,.10,.80),y=484,k=1.22/h,cx=378,cy=270,reach=ease(t,0,.12)*(1-ease(t,.86,1)),u=.15+.75*work,theta=Math.PI*(1+u),blade=[cx+46*Math.cos(theta),cy+53*Math.sin(theta)],angle=-12+70*work;
 const center=[blade[0]-25*Math.cos(radians(angle)),blade[1]-25*Math.sin(radians(angle))],x=Math.min(325,center[0]-45),grip=mix([x+36,cy+50],center,reach),w=[(grip[0]-x)/k,(grip[1]-y)/k];
 const hairTop=P("M-45 0 Q-51 -68 4 -59 Q51 -63 45 0 Q0 -27 -45 0Z","#49332d",ink,2.3);
 const clip='<clipPath id="remaining"><rect x="'+N(-47+96*work)+'" y="-70" width="'+N(96*(1-work))+'" height="85"/></clipPath>';
 return shop()+shadow(cx,490,67,10)+R(cx-58,cy+49,110,131,"#455a60",16,ink,2)+R(cx-9,cy+179,18,36,"#8daba7",4,ink,2)+E(cx,cy+218,57,9,"#405b61",ink,2)+
 person(s,x,y,k,0,w)+G(cx,cy,1,E(0,0,45,52,"#d8a37d",ink,2.6)+E(33,8,9,12,"#e4b38c",ink,1.4)+E(16,-3,3,5,ink)+P("M10 18 Q20 22 26 16","none","#8e594d",1.8)+P("M-16 43 V65 H15 V43","#d8a37d",ink,2)+clip+'<g clip-path="url(#remaining)">'+hairTop+'</g>'+P("M-32 57 Q0 73 33 57 Q53 62 65 110 L77 172 Q0 187 -73 172 L-61 104 Q-49 63 -32 57Z","url(#cape)",ink,2)+P("M-27 77 Q-18 116 -38 163 M25 77 Q38 128 46 164","none","#8aaca9",2))+
 A(grip[0],grip[1],angle,R(-13,-7,34,14,"#314b58",5,ink,2)+R(-9,-4,20,3,"#819a9d",1)+R(20,-9,7,18,"#dae5df",2,ink,1)+Array.from({length:5},(_,i)=>P("M25 "+(-6+i*3)+" h4","none","#748d90",1)).join(""))+gripHand(grip[0]-3,grip[1]+3,angle,.9)+sweptHair(work,cx,483);}
 case "sweep": {const x=171,y=488,k=1.22/h,stroke=Math.sin(t*Math.PI*6),sweep=ease(t,.06,.89),foot=[L(410,325,sweep)+18*stroke,478],top=[x+12,276],g1=mix(top,foot,.19),g2=mix(top,foot,.12),w=g1.map((v,i)=>(v-[x,y][i])/k),w2=g2.map((v,i)=>(v-[x,y][i])/k);
 return shop()+shadow(x,489,50)+pile(L(388,325,sweep),487,1)+person(s,x,y,k,0,w,1,w2)+P("M"+N(top[0])+" "+N(top[1])+" L"+N(foot[0])+" "+N(foot[1]),"none","#936c42",6)+G(foot[0],foot[1],1,R(-34,-9,68,12,"#bc925a",4,ink,2)+Array.from({length:19},(_,i)=>P("M"+(-29+i*3.2)+" 2 v10","none","#8d693d",1.9)).join(""))+gripHand(...g1,20,1)+gripHand(...g2,20,.85);
}
 case "bag": {const lift=ease(t,.24,.69),x=L(208,238,lift),y=489,k=1.22/h,pour=ease(t,.64,.88),pan=mix([324,467],[390,350],lift),g=[pan[0]-90,pan[1]-140],w=[(g[0]-x)/k,(g[1]-y)/k],angle=-42*pour;
 return shop()+shadow(419,489,52)+pile(324,487,1-ease(t,.03,.27))+person(s,x,y,k,0,w)+G(418,473,.86,P("M-39 -65 Q-49 -14 -43 9 Q0 23 46 7 L39 -65Z","#364b55",ink,2.8)+E(0,-65,39,12,"#172d38",ink,2)+P("M-32 -51 L-29 3 M27 -51 L23 4","none","#72848a",2))+P("M"+N(g[0])+" "+N(g[1])+" L"+N(pan[0])+" "+N(pan[1]),"none","#58757c",6)+A(pan[0],pan[1],angle,P("M-36 -6 H28 L39 8 H-39Z","#6d9190",ink,2)+pile(0,-6,Math.max(0,ease(t,.03,.27)*(1-pour))))+gripHand(...g,42)+Array.from({length:16},(_,i)=>{let u=clamp01((pour-i*.022)*1.6);return u>0&&u<1?strand(L(pan[0],418,u),L(pan[1],420,u*u),i,.8,i*17):""}).join("");
}
 case "dispose": {const walk=ease(t,0,.50),lift=ease(t,.46,.72),release=ease(t,.73,.87),x=L(100,305,walk),y=494,k=1.20/h;
 const grip=mix([x+44,y-166],[x+56,y-218],lift),w=[(grip[0]-x)/k,(grip[1]-y)/k],bagTop=mix(grip,[430,408],release);
 return street()+shadow(x,y,43)+person(s,x,y,k,t<.48?t*1.75:0,w)+bin(430,493,1.12,lift*(1-ease(t,.89,1)))+(release<1?carriedBag(bagTop[0],bagTop[1],.56,8*Math.sin(t*10)*(1-release)):"")+(t<.74?gripHand(...grip,0,1):"");
}
 case "collect": {const q1=ease(t,.15,.48),tip=ease(t,.43,.66),down=ease(t,.72,.96),lift=q1*(1-down),bx=L(110,226,lift),by=L(494,347,lift),angle=tip*105*(1-down),opening=[bx,by-105],pivot=[226,394];
 const b=G(bx,by,1,A(0,-50,angle,bin(0,50,1,tip)));
 const fall=ease(t,.58,.76),pos=mix([opening[0],opening[1]],[235,410],fall);
 return street()+shadow(345,495,156,10)+truck(345,492,1.18,0,tip*.4)+P("M226 394 L"+N(bx)+" "+N(by-45),"none","#45665b",13)+E(...pivot,10,10,"#263a3b",ink,2)+b+(fall<1&&tip>.35?carriedBag(pos[0],pos[1],.5,angle):"");
}
 case "transport": {const drift=t*520;return landfill()+R(0,480,540,130,"#687e82")+Array.from({length:6},(_,i)=>R(((i*110-drift)%660+660)%660-100,560,62,5,"#efdaa3",2)).join("")+Array.from({length:5},(_,i)=>{const x=((i*153-drift*.5)%765+765)%765-100;return P("M"+x+" 480 v-68","none","#6b7e70",5)+E(x,403,22,37,"#759278")}).join("")+shadow(270,499,190,12)+truck(270,489+1.4*Math.sin(t*44),1.32,t*1600);
}
 case "unload": {const open=ease(t,.10,.40),flow=ease(t,.32,.83);let falling="";
 for(let i=0;i<12;i++){let u=clamp01(flow*1.8-i*.065);if(u>0)falling+=bag(L(170,70+i*11,u),L(375,477,u*u),.25+(i%4)*.09);}
 return landfill()+shadow(327,487,173,10)+rubbish(131,474,1.2*flow)+truck(329,472,1.15,0,open)+falling;
}
 case "compact": {const x=L(-120,650,t);return landfill()+rubbish(270,470,Math.max(.25,1-q*.75))+P("M0 "+N(540-76*q)+" Q270 "+N(525-72*q)+" 540 "+N(540-76*q)+" V610H0Z","#917b5e","none")+G(x,477,1,R(-100,-28,180,55,"#3e4b50",22,ink,3)+Array.from({length:5},(_,i)=>E(-75+i*34,0,15,15,"#78888a",ink,2)).join("")+R(-85,-90,132,64,"#d9a54c",6,ink,3)+R(-58,-143,79,58,"#c3dfe1",4,ink,5)+R(10,-143,5,62,"#536d71")+P("M45 -43 L101 -9 L118 -6 V28 H96 L81 6Z","#c69b52",ink,3));}
 case "decay": {const micro=s.location==="microscope";return R(0,0,540,610,micro?"#263d47":"#937b60")+(!micro?R(0,0,540,110,"#7c9e78")+R(0,110,540,34,"#b29774")+rubbish(260,175,1.7):"")+E(270,342,208,202,micro?"#41656a":"#5d554b","#d8c4a3",3)+Array.from({length:18},(_,i)=>{const x=120+(i%6)*59,y=245+Math.floor(i/6)*85;return P("M"+x+" "+y+" q-30 39 21 62 t25 24","none",i<16?"#c19468":"#e1be8c",Math.max(2,9-3*q));}).join("")+Array.from({length:16},(_,i)=>A(130+(i%5)*68+8*Math.sin(phase+i),210+Math.floor(i/5)*69+8*Math.cos(phase+i),i*43,E(0,0,10,5,"#a3c4a0"))).join("")+T(270,565,"Degradación lenta · esquema ilustrativo",16,"#f3e5ce",700);}
 case "reuse": {if(s.location==="water")return R(0,0,540,610,"#8bbcc8")+Array.from({length:8},(_,i)=>P("M0 "+(60+i*69)+" Q135 "+(40+i*69)+" 270 "+(60+i*69)+" T540 "+(60+i*69),"none","#c7e4e4",3)).join("")+E(270,332,195*(1-.65*q),128*(1-.5*q),"#4e4238")+G(270,L(140,325,q),1,R(-112,-49,224,98,"#c5a27b",16,ink,3)+Array.from({length:12},(_,i)=>P("M-100 "+(-42+i*7)+" q60 -5 190 0","none","#846e56",2)).join(""))+T(270,550,"Alternativa: absorber aceites",22,ink,700);
 return R(0,0,540,610,"#e1e9d4")+R(0,420,540,190,"#967b5d")+pile(270,451,.9*(1-q))+P("M270 445 Q250 350 270 "+N(350-120*q),"none","#53845a",12)+E(222,310-70*q,61,25,"#75a769")+E(324,280-50*q,65,29,"#60975f")+T(270,550,"Alternativa: compostaje",23,"#f4ead3",700);}
 default:throw Error("Unsupported action");
 }
}
export function narrativeFrame(s,t,caption=""){
 if(!ACTIONS[s.action]||!Number.isFinite(t)||t<0||t>1)throw Error("Bad frame");
 const zoom=(s.camera==="detail"?1.10:1.015)+.025*S(t),center=s.action==="cut"?312:270;
 const scene=stage(s,t);
 const words=caption.split(/\s+/),lines=[];let line="";for(const w of words){if((line+" "+w).trim().length>30&&line){lines.push(line);line=w;}else line=(line+" "+w).trim();}if(line)lines.push(line);
 const fill=["cut","sweep","bag"].includes(s.action)?"#9dafaa":["decay","compact","unload"].includes(s.action)?"#89745d":"#799594";
 const title=s.index===0&&t<.25?'¿A dónde va tu pelo?':"";
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 540 960"><defs><clipPath id="stage"><rect x="0" y="105" width="540" height="690"/></clipPath><linearGradient id="roomwall" x2="0" y2="1"><stop stop-color="#f5e7ca"/><stop offset="1" stop-color="#b8ceca"/></linearGradient><linearGradient id="floor" x2="0" y2="1"><stop stop-color="#b1c5be"/><stop offset="1" stop-color="#7e9b96"/></linearGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#b1d4d9"/><stop offset="1" stop-color="#e9f3ea"/></linearGradient><linearGradient id="cape" x2="1" y2="1"><stop stop-color="#e4ece3"/><stop offset="1" stop-color="#8fb2b2"/></linearGradient><linearGradient id="fade" x2="0" y2="1"><stop stop-color="#172c38" stop-opacity="0"/><stop offset=".50" stop-color="#172c38" stop-opacity=".87"/><stop offset="1" stop-color="#172c38"/></linearGradient><linearGradient id="skyfill" x2="0" y2="1"><stop stop-color="#d8e4d9"/><stop offset="1" stop-color="'+fill+'"/></linearGradient></defs>'+R(0,0,540,960,"url(#skyfill)")+'<g clip-path="url(#stage)">'+G(center*(1-zoom),105+305*(1-zoom),zoom*1.035,scene)+'</g>'+R(0,725,540,235,"url(#fade)")+(title?T(270,65,title,34,"#203c47",700):"")+lines.slice(0,4).map((l,i)=>T(270,807+i*34,l,25,"#fff8e9",700)).join("")+'</svg>';
}

// Reusable artwork from the original approved 2D documentary.
export function narrativeProp(kind,t){if(kind==="truck")return truck(0,0,1,t*720);if(kind==="bin")return bin(0,0,1,0);if(kind==="wheel")return wheel(0,0,27,t*720);if(kind==="rubbish")return rubbish(0,0,1);throw Error("Unknown narrative prop");}
