// Independent transparent sprites and original vertical illustrated sets. No external image or video generation.
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const rect=(x,y,w,h,fill,rx=0,stroke="none",sw=0)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
const text=(x,y,s,size=20,fill="#342e31",weight=600)=>`<text x="${x}" y="${y}" font-family="DejaVu Sans" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${esc(s)}</text>`;
const svg=(w,h,body)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
export const spriteDefs={
 paper:[170,110,rect(4,4,162,102,"#fff4db",3,"#6f625a",3)+text(85,27,"MULTA",16)+text(85,53,"$200",25,"#923e39",700)+rect(20,69,130,3,"#aaa29a")+rect(20,83,98,3,"#aaa29a")],
 phone:[106,184,rect(2,2,102,180,"#292f3a",17,"#141b22",3)+rect(8,10,90,158,"#f2f1e8",12)+rect(39,5,29,6,"#39414d",3)+rect(41,174,24,3,"#a5a8ad",2)],
 keys:[100,65,`<circle cx="28" cy="24" r="19" fill="none" stroke="#5b6673" stroke-width="8"/><path d="M42 34L84 53L95 40L83 34L76 40L64 30L51 27Z" fill="#b9c3c9" stroke="#54606c" stroke-width="3"/><rect x="5" y="38" width="24" height="23" rx="7" fill="#424b57" stroke="#292c35" stroke-width="3"/>`],
 screw:[100,100,`<g transform="translate(50 50) rotate(-35)"><rect x="-10" y="-32" width="20" height="62" rx="4" fill="#b8c6cf" stroke="#4c5c64" stroke-width="3"/><path d="M-10 30H10L0 42Z" fill="#899da8" stroke="#4c5c64" stroke-width="3"/><rect x="-22" y="-40" width="44" height="13" rx="3" fill="#e0e6e6" stroke="#4c5c64" stroke-width="3"/>${Array.from({length:7},(_,i)=>`<path d="M-10 ${-23+i*7}L10 ${-29+i*7}" stroke="#6e808b" stroke-width="3"/>`).join("")}</g>`],
 box:[290,242,rect(3,22,282,217,"#cda477",5,"#755c42",4)+`<path d="M3 22L40 3H258L285 22M144 22V239" fill="#e7c79a" stroke="#8a6e50" stroke-width="3"/>`+rect(21,40,130,36,"#315a93",3)+text(86,65,"IKEA",26,"#f5d66c",700)+rect(28,89,234,134,"#e5c69f",3,"#987655",2)+rect(94,117,94,63,"#f6f1df",12,"#826954",3)+rect(67,180,150,20,"#9f8367",2)+`<path d="M80 200V221M204 200V221" stroke="#826954" stroke-width="7"/>${[108,141,174].map(x=>`<circle cx="${x}" cy="123" r="5" fill="#f6d78d"/>`).join("")}`],
 cake:[200,135,`<ellipse cx="100" cy="116" rx="97" ry="16" fill="#c7d5d4" stroke="#677f87" stroke-width="3"/><path d="M24 46V105Q100 133 176 105V46Z" fill="#c58b6c" stroke="#795a53" stroke-width="3"/><path d="M24 65Q44 84 64 66T104 66T144 66T176 65V45Q100 17 24 45Z" fill="#f8dfd8" stroke="#af847d" stroke-width="3"/><ellipse cx="100" cy="45" rx="76" ry="23" fill="#fff2e4" stroke="#c69b8c" stroke-width="3"/><path d="M101 45L155 26L176 45L155 68Z" fill="#f1b9b3"/>${[51,77,105,130,150].map((x,i)=>`<circle cx="${x}" cy="${33+i%2*14}" r="7" fill="#cc6274"/>`).join("")}`],
 slice:[120,80,`<ellipse cx="60" cy="66" rx="58" ry="12" fill="#dbe6e2" stroke="#6e8991" stroke-width="3"/><path d="M24 37L91 12L95 55L24 67Z" fill="#c68f69" stroke="#875d4c" stroke-width="3"/><path d="M24 37L91 12L101 34L24 48Z" fill="#f6ded5" stroke="#b78b80" stroke-width="3"/><path d="M27 54L94 33" stroke="#f9dfca" stroke-width="5"/>`],
 fork:[100,26,`<path d="M5 13H69M69 5V21M69 5H96M69 13H96M69 21H96" fill="none" stroke="#657985" stroke-width="6" stroke-linecap="round"/>`],
 headphones:[150,132,`<path d="M26 74V56Q26 7 75 7Q124 7 124 56V74" fill="none" stroke="#303b4c" stroke-width="14"/><rect x="13" y="65" width="28" height="57" rx="12" fill="#4b586a" stroke="#252d38" stroke-width="4"/><rect x="109" y="65" width="28" height="57" rx="12" fill="#4b586a" stroke="#252d38" stroke-width="4"/>`],
 pillow:[156,104,`<path d="M9 9Q75 21 147 9Q135 51 147 96Q75 84 9 96Q21 52 9 9Z" fill="#f1e4ce" stroke="#9d9388" stroke-width="3"/><path d="M20 22Q78 32 134 22M21 82Q78 73 134 82" fill="none" stroke="#d2c4af" stroke-width="3"/>`],
 blanket:[170,100,rect(3,4,164,91,"#839bb1",11,"#4c627c",3)+`<path d="M12 26H158M12 48H158M12 70H158" stroke="#bdcbd3" stroke-width="6"/>`],
 milk:[65,112,`<path d="M7 30L20 5H49L59 30V108H7Z" fill="#f6f3e9" stroke="#5f7a88" stroke-width="3"/><path d="M7 30H59V81H7Z" fill="#719ac2"/>`+text(33,60,"LECHE",10,"white")],
 rice:[90,116,`<path d="M9 6H81L88 109H2Z" fill="#f2e4c9" stroke="#998568" stroke-width="3"/>`+rect(8,32,74,50,"#c87a60",5)+text(45,62,"ARROZ",15,"white")],
 eggs:[110,63,rect(2,21,106,40,"#d9c5a8",8,"#96856c",3)+[18,43,68,93].map(x=>`<ellipse cx="${x}" cy="24" rx="12" ry="19" fill="#fff0d7" stroke="#b09a7d" stroke-width="2"/>`).join("")],
 shoes:[136,76,`<path d="M6 35L50 16L76 38L125 48Q140 53 130 68H8Z" fill="#c96163" stroke="#653a42" stroke-width="3"/><path d="M8 67H130M49 28L72 38M44 35L67 45" stroke="#f6e6d5" stroke-width="5"/>`],
 purse:[116,116,`<path d="M30 38V28Q30 4 58 4Q86 4 86 38" stroke="#63394a" stroke-width="9" fill="none"/>`+rect(5,36,106,76,"#9c5375",10,"#63394a",4)+rect(45,63,26,17,"#e6c17c",3)],
 cart:[240,172,`<path d="M12 12H35L69 130H198L228 38H42M52 69H219M61 100H207M93 39L113 130M157 39L157 130M69 130L55 147H205" fill="none" stroke="#677a83" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><circle cx="70" cy="153" r="13" fill="#3c4852"/><circle cx="190" cy="153" r="13" fill="#3c4852"/>`],
};
export const spriteSvg=(name)=>{const [w,h,body]=spriteDefs[name];return svg(w,h,body)};
const plants=(x,y,c="#577e65")=>`<g transform="translate(${x} ${y})"><path d="M-24 0H24L18 58H-18Z" fill="#b48166" stroke="#765f50" stroke-width="3"/><path d="M0 0Q-78-107-63-93Q-43-24-5-8M0 0Q77-109 58-84Q47-25 5-8M0-8Q-15-135 7-119Q36-65 0-8" fill="${c}" stroke="#52795d" stroke-width="3"/></g>`;
const sofa=(x,y,c)=>`<g transform="translate(${x} ${y})">${rect(0,0,335,160,c,28,"#6c7073",4)}${rect(20,70,295,87,"#c3b6ad",15,"#8e8380",3)}${rect(-12,58,45,118,c,15,"#6c7073",4)}${rect(302,58,45,118,c,15,"#6c7073",4)}${rect(4,147,332,35,c,12,"#6c7073",4)}<path d="M24 180V207M315 180V207" stroke="#574e4b" stroke-width="12"/></g>`;
const window=(x,y,w,h,night=false)=>`<g transform="translate(${x} ${y})">${rect(0,0,w,h,"#e8d9c6",8,"#8b7970",5)}${rect(12,12,w-24,h-24,night?"#38506c":"url(#sky)",3)}<path d="M12 ${h*.8}L${w*.35} ${h*.54}L${w*.54} ${h*.7}L${w*.77} ${h*.49}L${w-12} ${h*.78}V${h-12}H12Z" fill="${night?"#2e475a":"#7eaaa0"}"/><circle cx="${w*.73}" cy="${h*.25}" r="28" fill="#f5e0ab"/><path d="M${w/2} 12V${h-12}M12 ${h/2}H${w-12}" stroke="#f3e5d5" stroke-width="10"/><path d="M-4 0Q27 ${h*.45} -10 ${h}M${w+4} 0Q${w-27} ${h*.45} ${w+10} ${h}" stroke="#e1c5b0" stroke-width="26" fill="none"/></g>`;
const shelves=(x,y,w,items=6)=>`<g transform="translate(${x} ${y})">${rect(0,0,w,280,"#775f52",6,"#58493f",4)}${rect(10,10,w-20,259,"#c6b2a0",3)}${[0,1,2].map(r=>`<path d="M10 ${88+r*88}H${w-10}" stroke="#8a6f5a" stroke-width="8"/>${Array.from({length:items},(_,i)=>rect(17+i*(w-32)/items,26+r*88+(i%3)*9,(w-42)/items-4,53-(i%3)*9,["#7a9a9a","#b97e6b","#e0bd84","#9e8fa7"][i%4],3)).join("")}`).join("")}</g>`;
const wallArt=(x,y,w=140)=>`<g transform="translate(${x} ${y})">${rect(0,0,w,118,"#9c7459",5,"#69574c",3)}${rect(9,9,w-18,100,"#e9dcc9",2)}<circle cx="${w*.65}" cy="35" r="18" fill="#e2b278"/><path d="M12 100L${w*.39} 44L${w*.62} 80L${w*.82} 58L${w-12} 98Z" fill="#7c9b94"/></g>`;
export function makeBackdrop(key,night=false){
 const base=(wall="#ded4c4",floor="#b69a80",line="#977d67")=>`<rect width="720" height="1280" fill="${wall}"/><rect width="720" height="890" fill="url(#light)" opacity=".4"/><path d="M0 870H720V1280H0Z" fill="${floor}"/><path d="M0 870H720" stroke="${line}" stroke-width="12"/>${[940,1030,1140,1260].map(y=>`<path d="M0 ${y}H720" stroke="${line}" opacity=".42" stroke-width="3"/>`).join("")}<path d="M0 1280L225 875M240 1280L320 875M480 1280L400 875M720 1280L500 875" stroke="${line}" opacity=".45" stroke-width="3"/>`;
 const kitchen=(night)=>base("#9eaea8","#b8a295","#8b8074")+window(50,190,246,310,night)+rect(338,152,330,283,"#c8d7c8",8,"#799188",4)+`<path d="M448 152V435M558 152V435M425 350v32M469 350v32M535 350v32M579 350v32" stroke="#718980" stroke-width="5"/>`+rect(20,510,680,283,"#f1e4cd",5)+`<path d="M20 565H700M20 620H700M20 675H700M140 510V695M260 510V695M380 510V695M500 510V695M620 510V695" stroke="#c6bcae" stroke-width="3"/>`+rect(12,685,696,185,"#8da89a",5,"#607e72",4)+rect(4,672,712,24,"#ddc2a2",6)+`<path d="M155 700V869M298 700V869M441 700V869M584 700V869" stroke="#607e72" stroke-width="4"/>`+rect(568,597,94,75,"#536d73",8,"#364b51",3)+rect(584,610,62,31,"#b1c2bf",5)+plants(71,626);
 let b="";
 if(key==="cake")b=kitchen(night);
 else if(key==="multa")b=base("#ded1bf","#ad9078")+window(68,155,267,340)+wallArt(464,210,180)+rect(420,608,267,227,"#9f7f64",8,"#735c50",4)+rect(429,630,249,14,"#d7bc95",3)+plants(649,603)+`<path d="M360 0V170" stroke="#77634e" stroke-width="8"/><path d="M305 165H415L444 210H276Z" fill="#e4c08a" stroke="#9a7e5f" stroke-width="4"/>`;
 else if(key==="avion")b=base("#d4dcd2","#b99c84")+rect(0,0,720,800,"url(#sky)")+`<circle cx="580" cy="184" r="48" fill="#ffe7a9"/><path d="M0 580Q125 350 280 580Q475 380 720 570V820H0Z" fill="#8fb3a0"/><path d="M0 650Q190 470 400 660T720 640V850H0Z" fill="#6e9c83"/><path d="M0 0H720V125H0Z" fill="#ad755b"/>${Array.from({length:8},(_,i)=>rect(i*100,0,50,125,"#ead5b6")).join("")}<path d="M0 750H720V870H0Z" fill="#d5b69b"/><path d="M0 750H720M0 812H720" stroke="#8e796a" stroke-width="7"/>`+plants(64,807)+plants(654,805);
 else if(key==="mivida")b=base("#b5cbd0","#b8b5aa","#8d9697")+rect(0,0,720,520,"#d5e4e0")+`<path d="M0 120H720M0 275H720M80 0V520M354 0V520M630 0V520" stroke="#8ca4a6" stroke-width="12"/>`+rect(5,528,710,290,"#bdc7c8",24,"#697f88",6)+`<path d="M0 710H720" stroke="#628f9c" stroke-width="32"/>${Array.from({length:5},(_,i)=>rect(13+i*145,550,116,110,"#75919d",10,"#e4e2d7",7)).join("")}`+rect(290,164,140,54,"#3e566a",7)+text(360,200,"ANDÉN 2",23,"#f3ebd3")+rect(0,852,720,14,"#ebcb6a");
 else if(key==="adivina")b=base("#c9d8d5","#b49983")+window(62,172,237,324)+sofa(38,701,"#8ba5b0")+rect(490,300,203,568,"#a68b74",9,"#695b50",8)+rect(510,322,163,535,"#ded0b8",3)+`<circle cx="635" cy="585" r="11" fill="#a17f50"/>`+wallArt(328,257,123)+plants(439,811);
 else if(key==="audifonos")b=base("#d8ccb9","#ab947f")+shelves(20,150,306,6)+window(419,170,236,324)+sofa(12,698,"#938ca8")+rect(514,521,191,350,"#a1907b",4)+rect(530,535,171,336,"#706f70",4)+plants(390,810);
 else if(key==="chatgpt")b=base("#b9c7c3","#b29a83")+rect(0,260,154,611,"#92aaa8")+rect(29,310,102,560,"#d3c7b3",3,"#8c8273",4)+rect(453,214,241,657,"#839c99",11,"#e8dcc9",13)+sofa(358,715,"#8795a4")+wallArt(235,190)+plants(74,810);
 else if(key==="favor")b=base("#c4c9c4","#a4a8a1","#7b807b")+rect(25,160,670,580,"#adb5b1",7,"#75827e",4)+[230,340,450,560,670].map(y=>rect(29,y,662,5,"#88948f")).join("")+rect(26,723,265,141,"#997c62",4,"#715f50",4)+rect(18,712,284,18,"#ccb297",4)+rect(483,182,195,257,"#777f7b",8,"#505956",4)+[0,1,2,3].map((v)=>`<path d="M${510+v*43} 220v150" stroke="#d3c3a5" stroke-width="10" stroke-linecap="round"/>`).join("");
 else if(key==="ahorrar")b=base("#dfded1","#c3b9a7","#a19c93")+shelves(20,196,328,7)+shelves(371,196,329,7)+rect(0,120,720,61,"#78958c")+text(360,159,"SUPERMERCADO",31,"#fff3dd",700)+rect(10,653,324,183,"#849d99",7,"#5c7576",4)+rect(2,636,347,27,"#c6d0c8",5)+rect(85,560,109,76,"#364956",7)+rect(94,568,91,51,"#c5d9cb",3);
 else b=base("#3f526a","#ae938c","#827277")+rect(0,0,720,835,"url(#night)")+`<circle cx="564" cy="207" r="53" fill="#f6e8c8"/>${Array.from({length:10},(_,i)=>{const x=i*77-15,h=180+(i*139)%300,y=790-h;return rect(x,y,67,h,i%2?"#394d68":"#293b55")+Array.from({length:9},(_,n)=>rect(x+10+n%3*18,y+25+Math.floor(n/3)*36,8,14,"#e9c58c",2)).join("")}).join("")}<path d="M0 751H720V870H0Z" fill="#9d8a88"/><path d="M0 746H720" stroke="#d6b39c" stroke-width="14"/><path d="M0 100Q360 250 720 100" stroke="#554b51" stroke-width="4" fill="none"/>${Array.from({length:8},(_,i)=>`<circle cx="${25+i*96}" cy="${113+Math.sin(i*Math.PI/7)*75}" r="12" fill="#ffe3a2"/>`).join("")}`+plants(66,816)+plants(654,816);
 const defs=`<defs><linearGradient id="light" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff7db"/><stop offset="1" stop-color="#6b7c89"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#96c5d9"/><stop offset="1" stop-color="#f8e2bd"/></linearGradient><linearGradient id="night" x2="0" y2="1"><stop stop-color="#202e4c"/><stop offset="1" stop-color="#986f86"/></linearGradient></defs>`;
 return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 720 1280">${defs}${b}</svg>`;
}
export const dimensions=Object.fromEntries(Object.entries(spriteDefs).map(([k,v])=>[k,v.slice(0,2)]));
export function poseFor(key,k,t,turns,duration){
 const final=turns.at(-1).start,end=duration,progress=(a,b)=>{const q=Math.max(0,Math.min(1,(t-a)/Math.max(.01,b-a)));return q*q*(3-2*q);};
 let x=k===0?184:536,y=592,seat=false;
 if(["multa","cake"].includes(key)){y=570;seat=key==="multa";}
 if(key==="adivina"&&k===0){const q=progress(end+.05,end+1.3);x=190-510*q;y=650-60*progress(end-.2,end+.15);seat=t<end-.2;}
 if(key==="audifonos"&&k===0){x=184-460*progress(end+.1,end+1.45);y=640-48*progress(end-.2,end+.15);seat=t<end-.2;}
 if(key==="chatgpt"&&k===0)x=184+25*progress(final,end);
 if(key==="cake"&&t>end+1.6){x=k===0?355:850;y=565;}
 return {x,y,seat,progress,final,end};
}
export function shotFor(key,t,turns,duration){
 const i=turns.findIndex(q=>t>=q.start&&t<q.end),last=turns.length-1;
 if(t<.65&&["multa","mivida","favor","ahorrar","cake"].includes(key))return "detail";
 if(t>=duration){if(["multa","adivina","audifonos","ahorrar","chatgpt"].includes(key))return "two";if(key==="cake")return t<duration+1.8?"two":"cakeclose";if(key==="favor")return "detail";return "reaction";}
 if(key==="favor"&&i<0&&t>turns[2].end)return "two";
 if(["multa","avion","mivida","chatgpt","favor"].includes(key)&&i===last)return "two";
 if(i<0)return "two";return turns[i].speaker===0?"left":"right";
}
export function stage(key,t,turns,duration,point,sprites){
 const z=poseFor(key,0,t,turns,duration),p=z.progress,last=z.final,end=z.end;
 const img=(name,x,y,w,rotation=0)=>{const [sw,sh]=dimensions[name];return `<g transform="translate(${x} ${y}) rotate(${rotation})"><image x="${-w/2}" y="${-w*sh/sw/2}" width="${w}" height="${w*sh/sw}" href="${sprites[name]}"/></g>`;};
 const phone=(x,y,w,lines,angle=0)=>{const h=w*184/106;return `<g transform="translate(${x} ${y}) rotate(${angle})">${img("phone",0,0,w)}${lines.map((l,i)=>text(0,-h*.20+i*w*.15,l,w*.114,"#263944",700)).join("")}</g>`;};
 const table=(x=38,w=644)=>`<g><path d="M${x+47} 844V1065M${x+w-47} 844V1065" stroke="#795b49" stroke-width="18" stroke-linecap="round"/>${rect(x,815,w,42,"#9f785b",9,"#6f5347",4)}${rect(x,810,w,15,"#dcc09e",6)}</g>`;
 let back="",front="",overlay="",detail="";
 if(key==="multa"){const q=p(last+.15,last+.85),r=p(end+.12,end+1.12),x=490-244*q+210*r;front=table()+img("paper",x,813,135,-8+12*q);detail="160 575 390 693.3333";if(t>=last)front+=`<path d="M${x-50} 804l19 0" stroke="#fff0d4" stroke-width="10" stroke-linecap="round"/>`;}
 else if(["avion","mivida","chatgpt"].includes(key)){
  const a=point(1,-1),b=point(0,1),v=key==="mivida"&&t>=turns[2].start?b:key==="chatgpt"&&t>=last?b:a,w=key==="mivida"?119:108;
  const lines=key==="avion"?(t>=last?["Jennifer","♥  Me gusta"]:["Instagram"]):key==="mivida"?(t>=last?["Mi vida","Llamando…"]:["Mi vida 2"]):["Aquí estoy si","me necesitas"];
  front=phone(v.x,v.y-45,w,lines,-8);if(key==="chatgpt"&&t>=last){front+=img("blanket",b.x-36,b.y+55,158)+img("pillow",b.x-30,b.y-8,145,7);}
  detail=key==="mivida"?"320 592 310 551.1111":"330 475 330 586.6667";
 }else if(key==="adivina"){const h=point(0,1),q=t<end+.1?{x:304,y:815}:h;front=img("keys",q.x,q.y,65,22);detail="20 500 360 640";}
 else if(key==="cake"){if(t<end){const v=point(1,-1);front=table()+img("cake",385,776,174)+img("slice",v.x,v.y-2,105);}else{front=table()+img("cake",450,775,164);const v=point(0,1);front+=img("slice",300,795,112)+img("fork",v.x,v.y-33,90,-25);if(t<end+1.8){overlay=rect(0,0,720,1280,"#111f38",0)+text(360,400,"2:00 a. m.",55,"#f6e9d5",700);}}detail="160 540 400 711.1111";}
 else if(key==="audifonos"){const h=point(0,1),q=p(turns[1].start-.1,turns[1].start+.25)*(1-p(end,end+.25));const base=poseFor(key,0,t,turns,duration);front=img("headphones",base.x+(h.x-base.x)*q,base.y+25+(h.y-base.y-25)*q,138,15*q);detail="30 455 320 568.8889";}
 else if(key==="favor"){
  const h=point(0,1),f=point(1,-1),q=p(turns[2].start,turns[2].end),r=p(turns[2].end,turns[3].start+.2),x=795-270*r;
  back=img("box",x,919,286,-4*(1-r));front=img("screw",f.x+(h.x-f.x)*q,f.y+(h.y-f.y)*q,54,18);detail=t<.65?"95 315 530 942.2222":"65 180 590 1048.8889";
 }else if(key==="ahorrar"){
  const q=p(end+.15,end+2.25);back=img("cart",370,924,300);front=img("shoes",315,845,116)+img("purse",425,843,92)+img("rice",260-170*q,875-30*Math.sin(q*Math.PI),62)+img("milk",369+150*q,865-28*Math.sin(q*Math.PI),51)+img("eggs",474+140*q,875,92);detail="110 385 500 888.8889";
 }
 return {back,front,overlay,detail:detail||"25 120 670 1191.1111"};
}
