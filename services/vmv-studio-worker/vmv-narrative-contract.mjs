// Reusable material and scene contract. No executable model output.
export const ASSETS=Object.freeze({
 clipper:{category:"tool.grooming",grip:[0,0],contact:"hair"},
 broom:{category:"tool.cleaning",grips:[.24,.53],contact:"floor"},
 dustpan:{category:"tool.cleaning",surface:"floor"},bag:{category:"container",capacity:1},
 bin:{category:"container",opening:[0,0]},truck:{category:"vehicle",wheels:2,load:"cargo"},
 compactor:{category:"vehicle.earthmoving",contact:"waste"},
 soil:{category:"material"},fibers:{category:"material.fiber"},microbes:{category:"biological"},
 mat:{category:"product.absorbent"},plant:{category:"plant"}});
export const ACTIONS=Object.freeze({
 cut:{locations:["barbershop"],from:["attached"],to:"floor",assets:["clipper","fibers"]},
 sweep:{locations:["barbershop","workshop","room"],from:["floor"],to:"pile",assets:["broom","fibers"]},
 bag:{locations:["barbershop","workshop","room"],from:["pile"],to:"bagged",assets:["dustpan","bag"]},
 dispose:{locations:["street","barbershop"],from:["bagged"],to:"bin",assets:["bag","bin"]},
 collect:{locations:["street"],from:["bin"],to:"truck",assets:["bin","truck"]},
 transport:{locations:["road","landfill"],from:["truck"],to:"truck",assets:["truck"]},
 unload:{locations:["landfill"],from:["truck"],to:"waste",assets:["truck","bag"]},
 compact:{locations:["landfill"],from:["waste"],to:"buried",assets:["compactor","soil"]},
 decay:{locations:["cross-section","microscope"],from:["buried","degrading"],to:"degrading",assets:["fibers","soil","microbes"]},
 reuse:{locations:["water","garden"],from:["degrading","buried"],to:"alternative",assets:["mat","plant","fibers"]}});
export const BODIES=["slim","robust","child"], COLORS=["blue","green","rust","navy"], CAMERAS=["wide","detail"];
export const EVIDENCE=[
 {id:"EPA",url:"https://www.epa.gov/landfills/municipal-solid-waste-landfills",claim:"Collection waste can be transferred to larger vehicles for landfill or other treatment/disposal."},
 {id:"EPA-cover",url:"https://www.epa.gov/system/files/documents/2024-01/c02s04_1_2024_rlso.pdf",claim:"A daily soil cover is spread over compacted waste at municipal solid waste landfills."},
 {id:"hair-review",url:"https://doi.org/10.1155/2014/498018",claim:"Hair is keratin-rich, degrades slowly; collected hair can be used in oil sorption and composting under appropriate conditions."}];
export function compile(plan){
 if(!plan||typeof plan.title!=="string"||!plan.title.trim()||plan.title.length>110||!Array.isArray(plan.scenes)||plan.scenes.length<7||plan.scenes.length>12)throw Error("Invalid narrative");
 let state="attached",words=0;const seen=new Set();
 const scenes=plan.scenes.map((s,i)=>{
  const a=ACTIONS[s.action];if(!a||!a.from.includes(state)||!a.locations.includes(s.location))throw Error("Invalid transition at "+i+": "+state+" -> "+s.action);
  if(!BODIES.includes(s.body)||!COLORS.includes(s.color)||!CAMERAS.includes(s.camera))throw Error("Unsupported styling");
  if(typeof s.narration!=="string"||!s.narration.trim()||s.narration.length>270||/[<>\x00-\x1f]/.test(s.narration))throw Error("Invalid narration");
  const wc=s.narration.trim().split(/\s+/).length;if(wc<7||wc>42)throw Error("Scene length");
  words+=wc;seen.add(s.action);
  const result={...s,index:i,from:state,to:a.to,assets:a.assets};
  state=a.to;return result;
 });
 if(!["cut","sweep","bag","dispose","collect","unload","compact","decay","reuse"].every(a=>seen.has(a))||state!=="alternative"||words<110||words>190)throw Error("Incomplete material journey");
 return {title:plan.title,scenes,words,source:EVIDENCE,requiresHumanReview:true};
}
