import {camera,smooth,zoom,curve,samplePath,mix} from "./vmv-cinematic-camera.mjs";
export const ink="#405862", ivory="#fff1da", mint="#dcece0", blue="#92cbd6", gold="#f3d17c", red="#c9636b", green="#a5c5a0";
export const n=x=>Number(x.toFixed(4)),many=(k,f)=>Array.from({length:k},(_,i)=>f(i)).join("");
export const rect=(x,y,w,h,f,rx=0,st="none",sw=0)=>'<rect x="'+n(x)+'" y="'+n(y)+'" width="'+n(w)+'" height="'+n(h)+'" rx="'+rx+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
export const ellipse=(x,y,rx,ry,f,st="none",sw=0)=>'<ellipse cx="'+n(x)+'" cy="'+n(y)+'" rx="'+n(rx)+'" ry="'+n(ry)+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'"/>';
export const path=(d,f="none",st=ink,sw=2)=>'<path d="'+d+'" fill="'+f+'" stroke="'+st+'" stroke-width="'+sw+'" stroke-linecap="round" stroke-linejoin="round"/>';
export const group=(x,y,k,b,angle=0)=>'<g transform="translate('+n(x)+' '+n(y)+') rotate('+n(angle)+') scale('+n(k)+')">'+b+'</g>';
export const paper=(color=mint)=>rect(-3000,-3000,7000,7000,color);
export const svg=b=>'<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" viewBox="0 0 540 960">'+paper()+b+'</svg>';
export const road=(d,w=86)=>path(d,"none","#8da19d",w)+path(d,"none","#e0debd",3);
export const pathD=points=>points.map((a,i)=>(i?"L":"M")+n(a[0])+" "+n(a[1])).join(" ");
export function track(world,controls,t,{from=1.6,to=1.1,anchor=[270,420],endAnchor=anchor}={}){let q=smooth(t),a=samplePath(curve(controls,180),q).point;return camera(world,a[0],a[1],zoom(from,to,t),[mix(anchor[0],endAnchor[0],q),mix(anchor[1],endAnchor[1],q)])}
export function exactPlan(script,keys){let paragraphs=script.trim().split(/\n\s*\n/);if(paragraphs.length!==keys.length)throw Error("Paragraph count mismatch");let out=[];for(let i=0;i<paragraphs.length;i++){let w=paragraphs[i].trim().split(/\s+/),seq=Array.isArray(keys[i])?keys[i]:[keys[i]];for(let j=0;j<seq.length;j++){let seg=w.slice(Math.round(j*w.length/seq.length),Math.round((j+1)*w.length/seq.length)),k=Math.max(1,Math.ceil(seg.length/12));for(let h=0;h<k;h++)out.push([seq[j],seg.slice(Math.round(h*seg.length/k),Math.round((h+1)*seg.length/k)).join(" ")])}}return out}
export function starfield(){return paper("#273e59")+many(160,i=>ellipse(-1800+(i*199)%4200,-1700+(i*151)%3800,i%11===0?3:1.3,i%11===0?3:1.3,"#e4e7d9"))}
const land="M-151 -62 L-115 -135 -42 -144 -10 -77 -45 -30 -100 -20Z M-43 14 L15 49 3 116 -27 159 -63 85Z M29 -141 L103 -128 153 -61 133 -8 82 -27 55 20 25 -25Z M100 73 L145 67 170 113 119 139Z";
export const earth=(x,y,k=1,a=0)=>group(x,y,k,ellipse(0,0,190,190,blue,ink,3)+group(0,0,1,path(land,green,"none"),a)+path("M-155 -105 Q-105 -176 32 -176","none","#d5e9e4",8));
export const moon=(x,y,k=1)=>group(x,y,k,ellipse(0,0,105,105,"#d4d8d2",ink,3)+many(9,i=>ellipse(Math.sin(i*2.4)*66,Math.cos(i*2.4)*65,10+i%4*4,7+i%4*3,"#b8c1c2")));
export function person(x,y,k,t,mode=0,walk=false){let skin=["#d7a27f","#a7745b","#ecc29d","#b98a66"][mode%4],shirt=["#7cb8b1","#d5ad80","#9cb4cf","#93b99a"][mode%4],a=walk?30*Math.sin(t*Math.PI*2):4*Math.sin(t*Math.PI*2);return group(x,y,k,ellipse(0,145,60,12,"#a5b6aa")+group(-23,30,1,path("M0 0 V100 Q8 115 26 111","none","#526c78",23),a)+group(23,30,1,path("M0 0 V100 Q8 115 26 111","none","#526c78",23),-a)+group(-45,-80,1,path("M0 0 L-19 59","none",skin,16),-a)+group(45,-80,1,path("M0 0 L19 59","none",skin,16),a)+rect(-48,-100,96,140,shirt,24,ink,2)+ellipse(0,-146,44,48,skin,ink,2)+path("M-42 -155 Q-45 -202 9 -197 Q47 -195 43 -150 L18 -173 Q-18 -165 -42 -155Z","#5c4c43",ink,2)+ellipse(-15,-145,3.6,5,ink)+ellipse(15,-145,3.6,5,ink)+path("M-12 -125 Q0 -116 12 -125","none","#996656",2.5))}
export {camera,smooth,zoom,curve,samplePath,mix};
