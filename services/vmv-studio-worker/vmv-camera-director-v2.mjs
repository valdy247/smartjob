import {curve,samplePath,zoom,mix,smooth,camera} from "./vmv-cinematic-camera.mjs";
// Each route follows a persistent visible object, with a varying anchor and scale.
// Multiple narration clauses may share a route without restarting it.
export function makeRoute(points){if(points.length<3)throw Error("Route requires at least 3 controls");return curve(points,280)}
export function routeView(world,route,t,{from=1,to=1,anchor=[270,450],anchorEnd=anchor}={}){
 const q=smooth(t),{point:[x,y]}=samplePath(route,q);return camera(world,x,y,zoom(from,to,t),[mix(anchor[0],anchorEnd[0],q),mix(anchor[1],anchorEnd[1],q)]);
}
export function routeAudit(route){
 let dx=0,dy=0,turns=0,prev;
 for(let i=1;i<route.length;i++){const x=route[i][0]-route[i-1][0],y=route[i][1]-route[i-1][1];dx+=Math.abs(x);dy+=Math.abs(y);const ang=Math.atan2(y,x);if(prev!==undefined&&Math.abs(Math.atan2(Math.sin(ang-prev),Math.cos(ang-prev)))>.018)turns++;prev=ang;}
 if(!Number.isFinite(dx+dy)||Math.min(dx,dy)<.12*Math.max(dx,dy)||turns<4)throw Error("Route is excessively linear");
 return {horizontalTravel:dx,verticalTravel:dy,curvedSamples:turns};
}
// Perceptual sample check after rasterization; useful for blank/near-static scenes, not semantic review.
export async function visualAudit(frame,keys,sharp){
 let report=[];
 for(const key of new Set(keys)){
 let prev=null,changes=[],ranges=[];
 for(const t of [.1,.3,.5,.7,.9]){
 const raw=await sharp(Buffer.from(frame(key,t))).resize(54,96).removeAlpha().raw().toBuffer();
 let min=255,max=0;for(let i=0;i<raw.length;i+=3){let v=(raw[i]+raw[i+1]+raw[i+2])/3;min=Math.min(min,v);max=Math.max(max,v)}
 ranges.push(max-min);
 if(prev){let sum=0;for(let i=0;i<raw.length;i++)sum+=Math.abs(raw[i]-prev[i]);changes.push(sum/raw.length)}prev=raw;
 }
 if(Math.max(...ranges)<35||Math.max(...changes)<1.2)throw Error("Blank or nearly static scene "+key);
 report.push({key,meanFrameChange:changes.reduce((a,b)=>a+b,0)/changes.length});
 }return report;
}
