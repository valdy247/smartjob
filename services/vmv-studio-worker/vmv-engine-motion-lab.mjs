// Executable motion language: bounded data, never eval or generated source code.
const limits={lift:[-40,100],foot:[0,110],spread:[12,42],arm:[-150,150],lean:[-18,18]};
const keys=Object.keys(limits);
export function validateMotion(m){
 if(!m||typeof m.name!=="string"||!m.name.trim()||m.name.length>70||!Array.isArray(m.frames)||m.frames.length<5||m.frames.length>12)throw Error("Invalid motion");
 let last=-1;
 for(const f of m.frames){if(!Number.isFinite(f.t)||f.t<0||f.t>1||f.t-last<.04)throw Error("Unordered frames");last=f.t;for(const k of keys)if(!Number.isFinite(f[k])||f[k]<limits[k][0]||f[k]>limits[k][1])throw Error("Out of bounds "+k);}
 if(m.frames[0].t!==0||last!==1)throw Error("Missing endpoints");
 return m;
}
export function sample(m,t){
 const fs=m.frames;let j=fs.findIndex(f=>f.t>=t);if(j<=0)return j===0?fs[0]:fs.at(-1);
 const a=fs[j-1],b=fs[j],u=(t-a.t)/(b.t-a.t),q=u*u*(3-2*u);
 return Object.fromEntries(keys.map(k=>[k,a[k]+(b[k]-a[k])*q]));
}
export function joint(ax,ay,bx,by,len=65){
 const dx=bx-ax,dy=by-ay,d=Math.hypot(dx,dy);
 if(d>2*len||d<1)throw Error("Leg outside reach");
 const h=Math.sqrt(len*len-d*d/4);
 return [ax+dx/2-dy/d*h,ay+dy/2+dx/d*h];
}
export function geometry(p){
 const hipY=342-p.lift,feet=[-1,1].map(side=>{const x=360+side*p.spread,y=470-p.foot,hx=360+side*17;return {hip:[hx,hipY],knee:joint(hx,hipY,x,y),foot:[x,y]};});
 return {hipY,feet};
}
export const IDLE={name:"Static control",frames:[0,.25,.5,.75,1].map(t=>({t,lift:0,foot:0,spread:20,arm:0,lean:0}))};
export function measure(m){
 validateMotion(m);let peak=0,maxSpeed=0,minReach=Infinity,prev=null,air=0;const errors=[];
 for(let i=0;i<=96;i++){const p=sample(m,i/96);peak=Math.max(peak,p.foot);if(p.foot>8)air++;if(prev)maxSpeed=Math.max(maxSpeed,Math.abs(p.foot-prev.foot)*24,Math.abs(p.lift-prev.lift)*24);prev=p;
 try{const g=geometry(p);for(const l of g.feet){minReach=Math.min(minReach,130-Math.hypot(l.foot[0]-l.hip[0],l.foot[1]-l.hip[1]));}}catch{errors.push("Unreachable leg geometry");break;}}
 const first=m.frames[0],last=m.frames.at(-1);
 if(first.foot!==0||last.foot!==0||first.lift!==0||last.lift!==0)errors.push("Start and end must be grounded");
 if(peak<35||peak>95||air<12||air>60)errors.push("Jump height or flight duration insufficient");
 if(maxSpeed>330)errors.push("Excessive motion speed");
 // Technical fitness, not a claim of human-perceived animation quality.
 return {pass:errors.length===0,errors:[...new Set(errors)],peak,airSeconds:air/24,maxSpeed,minReach,score:errors.length?0:Math.max(0,100-Math.abs(peak-65)-Math.max(0,maxSpeed-180)*.15)};
}
const n=x=>Number(x.toFixed(2));
export function actor(p){
 const g=geometry(p),y=g.hipY;
 const legs=g.feet.map(l=>'<path d="M'+l.hip.join(' ')+' L'+l.knee.map(n).join(' ')+' L'+l.foot.map(n).join(' ')+'" stroke="#354e69" stroke-width="24" stroke-linecap="round" stroke-linejoin="round" fill="none"/><ellipse cx="'+n(l.foot[0]+5)+'" cy="'+n(l.foot[1]-1)+'" rx="20" ry="10" fill="#eee6d9" stroke="#283344" stroke-width="3"/>').join('');
 const arms=[-1,1].map(s=>{const a=(p.arm*s)*Math.PI/180,x=360+s*46,sy=y-100,ex=x+s*55*Math.sin(Math.abs(a)),ey=sy+55*Math.cos(a),wx=ex+s*30,wy=ey+40*Math.cos(a);return '<path d="M'+x+' '+sy+' L'+n(ex)+' '+n(ey)+' L'+n(wx)+' '+n(wy)+'" stroke="#b87855" stroke-width="17" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="'+n(wx)+'" cy="'+n(wy)+'" r="11" fill="#e9b48a"/>';}).join('');
 return '<ellipse cx="360" cy="484" rx="'+n(57-p.foot*.25)+'" ry="9" fill="#243445" opacity=".23"/>'+legs+'<g transform="rotate('+n(p.lean)+' 360 '+n(y)+')"><rect x="313" y="'+n(y-126)+'" width="94" height="132" rx="30" fill="#e3984f" stroke="#283344" stroke-width="4"/>'+arms+'<ellipse cx="360" cy="'+n(y-169)+'" rx="49" ry="53" fill="#efbd94" stroke="#283344" stroke-width="4"/><path d="M315 '+n(y-178)+' Q303 '+n(y-237)+' 361 '+n(y-228)+' Q414 '+n(y-235)+' 409 '+n(y-180)+' Q380 '+n(y-211)+' 315 '+n(y-178)+'" fill="#372e36"/><ellipse cx="345" cy="'+n(y-171)+'" rx="7" ry="10" fill="#283344"/><ellipse cx="376" cy="'+n(y-171)+'" rx="7" ry="10" fill="#283344"/><path d="M346 '+n(y-147)+' Q360 '+n(y-135)+' 375 '+n(y-147)+'" fill="none" stroke="#8a4641" stroke-width="4" stroke-linecap="round"/></g>';
}
export function comparisonSvg(m,t){
 const panel=(pose,label,y)=>'<g transform="translate(0 '+y+')"><rect x="0" y="0" width="720" height="640" fill="#d9e7eb"/><rect x="0" y="480" width="720" height="160" fill="#a7c7b0"/><path d="M0 480H720" stroke="#678b76" stroke-width="5"/><circle cx="590" cy="108" r="48" fill="#f8d98a"/><path d="M0 411 Q140 250 280 412 T720 410V480H0Z" fill="#9cb7ac"/><text x="360" y="56" text-anchor="middle" font-size="32" font-family="DejaVu Sans" font-weight="bold" fill="#213444">'+label+'</text>'+actor(pose)+'</g>';
 return '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280">'+panel(sample(IDLE,t),"CONTROL: SIN SALTO",0)+panel(sample(m,t),"PROTOTIPO IA",640)+'</svg>';
}
