// Reusable, stateless camera path: quintic easing, logarithmic scale, full subpixel transforms.
export const clamp=t=>Math.max(0,Math.min(1,t));
export const smooth=t=>{t=clamp(t);return t*t*t*(10+t*(-15+6*t))};
export const mix=(a,b,t)=>a+(b-a)*t;
export const zoom=(a,b,t)=>Math.exp(mix(Math.log(a),Math.log(b),smooth(t)));
export function cameraTransform(x,y,z,anchor=[270,480]){if(![x,y,z,...anchor].every(Number.isFinite)||z<=0)throw Error("Invalid camera");return "translate("+(anchor[0]-x*z).toFixed(6)+" "+(anchor[1]-y*z).toFixed(6)+") scale("+z.toFixed(8)+")";}
export function camera(world,x,y,z=1,anchor){return '<g transform="'+cameraTransform(x,y,z,anchor)+'">'+world+'</g>'}
export function samplePath(points,u){u=clamp(u);let lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));let target=u*lengths.at(-1),i=1;while(i<lengths.length-1&&lengths[i]<target)i++;let f=(target-lengths[i-1])/Math.max(1e-9,lengths[i]-lengths[i-1]);return {point:[mix(points[i-1][0],points[i][0],f),mix(points[i-1][1],points[i][1],f)],visible:[...points.slice(0,i),[mix(points[i-1][0],points[i][0],f),mix(points[i-1][1],points[i][1],f)]]};}
export function catmull(points,u){let v=clamp(u)*(points.length-1),i=Math.min(points.length-2,Math.floor(v)),t=v-i;return [0,1].map(k=>{let a=points[Math.max(0,i-1)][k],b=points[i][k],c=points[i+1][k],d=points[Math.min(points.length-1,i+2)][k];return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);});}
export function curve(points,count=160){return Array.from({length:count+1},(_,i)=>catmull(points,i/count))}
if(process.argv.includes("--self-test")){if(smooth(0)!==0||smooth(1)!==1||Math.abs(zoom(1,4,0)-1)>1e-9||Math.abs(zoom(1,4,1)-4)>1e-9)throw Error("Camera endpoints");const path=curve([[0,0],[100,0],[100,100]]);for(let i=0;i<=100;i++)if(!samplePath(path,i/100).point.every(Number.isFinite))throw Error("Path sample");console.log("Cinematic camera self-test passed")}
