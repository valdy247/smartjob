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
const pile=(x,y,k=1,seed=0)=>Array.from({length:Math.round(42*k)},(_,i)=>{let a=Math.sin(i*91.7+seed)*42*k,b=Math.cos(i*47.2+seed)*8*k;return P("M"+N(x+a)+" "+N(y+b)+" q-5 -7 7 -9","none",["#4d322a","#302d2c","#8e6245"][i%3],2);}).join("");
const bag=(x,y,k=1)=>G(x,y,k,P("M-10 -50 Q-37 -43 -48 -6 Q-53 11 -20 16 Q40 19 49 2 Q43 -33 11 -50 L18 -63 -20 -63Z","#344752",ink,3)+P("M-12 -50 L12 -50 M-30 -20 Q-12 -33 -7 -44 M26 -16 L18 -37","none","#65717a",3));
const wheel=(x,y,r,a)=>G(x,y,1,E(0,0,r,r,"#273747",ink,3)+E(0,0,r*.54,r*.54,"#a1b1b2")+A(0,0,a,Array.from({length:5},(_,i)=>A(0,0,i*72,P("M0 0 L0 "+r*.44,"none","#536b76",3))).join("")));
const truck=(x,y,k,a,unload=0)=>G(x,y,k,R(-145,-125,188,93,"#558c72",11,ink,3)+P("M-140 -121 H33 L35 -35 H-140Z","#689d7f",ink,3)+P("M40 -112 H88 L125 -73 V-28 H40Z","#e5b76c",ink,3)+P("M50 -103 H83 L107 -76 H50Z","#bcdce2",ink,2)+R(-147,-33,280,13,"#41586b",4)+R(115,-49,14,13,"#f7df99",3)+Array.from({length:4},(_,i)=>R(-127+i*36,-110,23,63,"#4e7e67",5)).join("")+wheel(-94,-19,27,a)+wheel(87,-19,27,a)+A(-144,-78,-55*unload,R(-12,-42,19,81,"#86a194",5,ink,2)));
const bin=(x,y,k=1,open=0)=>G(x,y,k,P("M-46 -105 L43 -105 35 -6 H-35Z","#557465",ink,3)+R(-30,-87,12,62,"#739180",4)+R(8,-87,12,62,"#739180",4)+A(-46,-105,-open*45,R(0,-9,92,14,"#385c50",4,ink,2))+E(-28,-2,10,10,ink)+E(27,-2,10,10,ink));
const landfill=(u)=>R(0,0,540,610,"#cbdde2")+E(420,115,57,57,"#ffdc9c")+P("M0 375 Q100 270 210 370 Q360 250 540 370 V610H0Z","#9cb7a0","none")+P("M0 465 Q100 405 200 436 T540 440 V610 H0Z","#a18e70","none")+R(0,520,540,90,"#857764");
const rubbish=(x,y,k=1)=>G(x,y,k,Array.from({length:36},(_,i)=>{const a=Math.sin(i*75.3)*90,b=Math.cos(i*11.8)*28;return A(a,b,i*31,R(-12,-8,24,16,["#6e7664","#9e8469","#bcc0a2","#82766e","#ae805e"][i%5],3,ink,.8));}).join(""));
const shop=()=>R(0,0,540,610,"#dedfd4")+R(0,0,540,470,"#eae6d8")+R(0,470,540,140,"#98aca7")+P("M0 470 H540 M0 510 H540 M0 570 H540 M90 470 L25 610 M270 470 V610 M450 470 L515 610","none","#7b9893",2)+R(300,105,175,245,"#668581",12)+R(309,114,157,226,"#c6e2e4",8)+P("M319 130 H406 L319 240Z","#eef7f4","none")+R(40,245,150,12,"#8c7258",3)+R(60,212,22,33,"#6a989e",4)+R(94,201,23,44,"#d39b69",3)+R(128,218,24,27,"#779c87",4);
const street=()=>R(0,0,540,610,"#d0e3e4")+R(0,140,280,325,"#c2b29a")+R(32,205,190,215,"#436e73",7)+T(127,185,"BARBERÍA",23,ink,700)+R(44,217,80,193,"#b3d5d8",4)+R(132,217,78,193,"#b3d5d8",4)+R(0,465,540,36,"#a7b1aa")+R(0,501,540,109,"#667e88")+P("M0 566 H540","none","#eedaa5",4);
function person(s,x,y,scale,time,target=null,mirror=1){
 const p=pose(s.body,"normal",target?0:time);
 if(target){const a=p.arms[0].a,w=target,e=ik(a,w,p.r.upper,p.r.fore,-1);p.arms[0]={a,e,w};}
 return G(x,y,scale,'<g transform="scale('+mirror+' 1)">'+drawCharacter(p,{shirt:colors[s.color],hat:false})+'</g>');
}
function stage(s,t){const q=S(t),phase=t*Math.PI*4,body=s.body, h=pose(body,"normal",0).r.height;
 switch(s.action){
 case "cut": {const x=254,y=474,k=1.22/h,clientX=380,cy=270;
 const angle=-25+12*Math.sin(phase),radian=angle*Math.PI/180, blade=[clientX-43+5*Math.sin(phase),cy-15-12*Math.cos(phase)],gx=blade[0]-28*Math.cos(radian)-16,gy=blade[1]-28*Math.sin(radian),w=[(gx-x)/k,(gy-y)/k];
 return shop()+R(clientX-48,cy+66,96,120,"#47596b",15,ink,3)+R(clientX-5,cy+185,10,47,"#75888a")+R(clientX-42,cy+232,84,10,"#60747a",4)+E(clientX,cy,46,52,"#e9b78e",ink,3)+P("M"+(clientX-44)+" "+cy+" Q"+(clientX-51)+" "+(cy-75)+" "+(clientX+4)+" "+(cy-56)+" Q"+(clientX+50)+" "+(cy-62)+" "+(clientX+44)+" "+cy+" Q"+clientX+" "+(cy-32-16*q)+" "+(clientX-44)+" "+cy+"Z","#47332c",ink,3)+E(clientX+13,cy+4,4,6,ink)+P("M"+(clientX-48)+" "+(cy+48)+" Q"+clientX+" "+(cy+62)+" "+(clientX+48)+" "+(cy+48)+" L"+(clientX+80)+" "+(cy+175)+" H"+(clientX-77)+"Z","#9eaaa2",ink,2)+person(s,x,y,k,0,w)+A(gx+16,gy,angle,R(-15,-7,39,14,"#3b596b",4,ink,2)+R(20,-9,8,18,"#b5c4c7",2))+pile(clientX,468,.2+.8*q)+Array.from({length:8},(_,i)=>P("M"+N(clientX+Math.sin(i*6+t*15)*44)+" "+N(cy+((t*230+i*21)%180))+" q5 4 0 7","none","#50382c",2)).join("");}
 case "sweep": {const x=170,y=488,k=1.34,sh=pose(body,"normal",0).arms[0].a,w=[sh[0]+(36+12*Math.sin(phase))*h,sh[1]+45*h],gx=x+w[0]*k,gy=y+w[1]*k,bx=320+44*Math.sin(phase);
 return shop()+pile(L(385,324,q),487,1)+person(s,x,y,k,0,w)+P("M"+N(gx-(bx-gx)*.4)+" "+N(gy-(478-gy)*.4)+" L"+N(bx)+" 478","none","#815d3c",7)+G(bx,478,1,R(-35,-8,70,14,"#cb9c56",4,ink,2)+Array.from({length:13},(_,i)=>P("M"+(-30+5*i)+" 3 v13","none","#be9054",2)).join(""));}
 case "bag": {const x=174,y=488,k=1.3,sh=pose(body,"normal",0).arms[0].a,w=[sh[0]+45*h,sh[1]+42*h],gx=x+w[0]*k,gy=y+w[1]*k,px=L(320,394,q),py=L(468,392,q);return shop()+person(s,x,y,k,0,w)+pile(320,487,Math.max(.03,1-q))+bag(418,473,.85)+P("M"+N(gx)+" "+N(gy)+" L"+N(px)+" "+N(py),"none","#748b89",5)+A(px,py,-35*q,P("M-35 -6 H30 L39 8 H-39Z","#637f83",ink,2)+pile(0,-6,.6*(1-q)));}
 case "dispose": {const x=L(102,250,q),y=493,k=1.24,sh=pose(body,"normal",0).arms[0].a,w=[sh[0]+49*h,sh[1]+(30-35*q)*h],gx=x+w[0]*k,gy=y+w[1]*k;return street()+bin(430,493,1.12,q)+person(s,x,y,k,0,w)+bag(L(gx+21,430,S((t-.72)/.28)),L(gy+29,445,S((t-.72)/.28)),.59);}
 case "collect": return street()+bin(110,494,1,1)+truck(345,492,1.18,0)+P("M120 370 Q180 290 225 382","none","#547e79",5)+bag(L(110,243,q),L(355,390,q)-60*Math.sin(q*Math.PI),.67);
 case "transport": return landfill()+R(0,480,540,130,"#687e82")+P("M0 563 H540","none","#efdaa3",5)+truck(L(-160,700,t),485,1.28,t*1060);
 case "unload": return landfill()+rubbish(175,477,.85*q)+truck(340,460,1.18,0,q)+bag(L(155,120,q),L(355,476,q),.65)+bag(L(190,205,q),L(340,478,q),.53);
 case "compact": {const x=L(-120,650,t);return landfill()+rubbish(270,470,1)+P("M0 "+N(540-48*q)+" Q270 "+N(525-58*q)+" 540 "+N(540-48*q)+" V610H0Z","#917b5e","none")+G(x,477,1,R(-100,-28,180,55,"#3e4b50",22,ink,3)+Array.from({length:5},(_,i)=>E(-75+i*34,0,15,15,"#78888a",ink,2)).join("")+R(-85,-90,132,64,"#d9a54c",6,ink,3)+R(-58,-143,79,58,"#c3dfe1",4,ink,5)+R(10,-143,5,62,"#536d71")+P("M45 -43 L101 -9 L118 -6 V28 H96 L81 6Z","#c69b52",ink,3));}
 case "decay": {const micro=s.location==="microscope";return R(0,0,540,610,micro?"#263d47":"#937b60")+(!micro?R(0,0,540,110,"#7c9e78")+R(0,110,540,34,"#b29774")+rubbish(260,175,1.7):"")+E(270,342,208,202,micro?"#41656a":"#5d554b","#d8c4a3",3)+Array.from({length:18},(_,i)=>{const x=120+(i%6)*59,y=245+Math.floor(i/6)*85;return P("M"+x+" "+y+" q-30 39 21 62 t25 24","none",i<16?"#c19468":"#e1be8c",Math.max(2,9-3*q));}).join("")+Array.from({length:16},(_,i)=>A(130+(i%5)*68+8*Math.sin(phase+i),210+Math.floor(i/5)*69+8*Math.cos(phase+i),i*43,E(0,0,10,5,"#a3c4a0"))).join("")+T(270,565,"Degradación lenta · esquema ilustrativo",16,"#f3e5ce",700);}
 case "reuse": {if(s.location==="water")return R(0,0,540,610,"#8bbcc8")+Array.from({length:8},(_,i)=>P("M0 "+(60+i*69)+" Q135 "+(40+i*69)+" 270 "+(60+i*69)+" T540 "+(60+i*69),"none","#c7e4e4",3)).join("")+E(270,332,195*(1-.65*q),128*(1-.5*q),"#4e4238")+G(270,L(140,325,q),1,R(-112,-49,224,98,"#c5a27b",16,ink,3)+Array.from({length:12},(_,i)=>P("M-100 "+(-42+i*7)+" q60 -5 190 0","none","#846e56",2)).join(""))+T(270,550,"Alternativa: absorber aceites",22,ink,700);
 return R(0,0,540,610,"#e1e9d4")+R(0,420,540,190,"#967b5d")+pile(270,451,.9*(1-q))+P("M270 445 Q250 350 270 "+N(350-120*q),"none","#53845a",12)+E(222,310-70*q,61,25,"#75a769")+E(324,280-50*q,65,29,"#60975f")+T(270,550,"Alternativa: compostaje",23,"#f4ead3",700);}
 default:throw Error("Unsupported action");
 }
}
export function narrativeFrame(s,t,caption=""){
 if(!ACTIONS[s.action]||!Number.isFinite(t)||t<0||t>1)throw Error("Bad frame");
 const zoom=s.camera==="detail"?1.10:1;
 const body=stage(s,t);
 const words=caption.split(/\s+/),lines=[];let line="";for(const w of words){if((line+" "+w).trim().length>35&&line){lines.push(line);line=w;}else line=(line+" "+w).trim();}if(line)lines.push(line);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="960"><defs><clipPath id="stage"><rect x="0" y="116" width="540" height="610"/></clipPath></defs>'+R(0,0,540,960,"#152b3b")+T(270,46,"VMV · HISTORIAS",20,"#9dc9bc",700)+T(270,84,({cut:"El corte",sweep:"Al terminar",bag:"Los residuos",dispose:"A la basura",collect:"La recolección",transport:"En camino",unload:"El vertedero",compact:"Bajo tierra",decay:"El paso del tiempo",reuse:"Una segunda vida"})[s.action],30,"#f2e8d7",700)+'<g clip-path="url(#stage)">'+G(270*(1-zoom),116+305*(1-zoom),zoom,body)+'</g>'+R(0,726,540,234,"#152b3b")+lines.slice(0,5).map((l,i)=>T(270,776+i*31,l,23,"#f7f0de",700)).join("")+'</svg>';
}
