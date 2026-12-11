// Deterministic physical constraints for the vector actors. All positions in rig units.
export const clamp01=x=>Math.max(0,Math.min(1,x));
export const smooth=x=>{x=clamp01(x);return x*x*(3-2*x)};
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function solveLimb(root,target,upper,lower,bend=1){
 const dx=target[0]-root[0],dy=target[1]-root[1],d=Math.hypot(dx,dy),ux=d>1e-8?dx/d:0,uy=d>1e-8?dy/d:1;
 const r=Math.max(Math.abs(upper-lower)+.001,Math.min(upper+lower-.001,d));
 const along=(upper*upper-lower*lower+r*r)/(2*r),height=Math.sqrt(Math.max(0,upper*upper-along*along));
 return {joint:[root[0]+ux*along-uy*height*bend,root[1]+uy*along+ux*height*bend],end:[root[0]+ux*r,root[1]+uy*r],clamped:Math.abs(d-r)>.01};
}
// During stance the foot is fixed in world space; during swing it travels to its next plant.
export function gaitFoot(travel,step,offset=0){
 if(!Number.isFinite(travel)||!Number.isFinite(step)||step<=0)throw Error("Invalid gait");
 const phase=travel/step+offset,k=Math.floor(phase),u=phase-k;
 const stance=.62,swing=clamp01((u-stance)/(1-stance));
 const plant=(k-offset+.31)*step;
 return {x:plant+(u<stance?0:step*smooth(swing))-travel,y:u<stance?0:-17*Math.sin(Math.PI*swing),stance:u<stance};
}
export function gazeVector(head,target){const dx=target[0]-head[0],dy=target[1]-head[1],d=Math.hypot(dx,dy)||1;return [4*dx/d,5*dy/d];}
export function limbLengths(root,solution){return [dist(root,solution.joint),dist(solution.joint,solution.end)]}
