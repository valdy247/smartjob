// Each source is checkpointed independently. Compilation/exec takes place ONLY in the hosted sandbox.
export function scenePrompt(timeline,i,feedback=""){
 const s=timeline.shots[i];
 return "Create ONE original premium 2D science documentary animation, as a self-contained Python module. Return ONLY runnable Python, no prose or markdown. Implement frame(i,t), t=0..1, local scene index i=0. Return SVG viewBox 0 0 540 960 or PIL.Image. Use compact reusable drawing helpers and loops, not huge path tables. Target 1800-3000 output tokens of code; prioritize full detailed artwork, efficient rendering, meaningful independent motion, cinematic cuts and physical action. No filesystem, external assets, network, text or captions. Rich consistent editorial cartoon palette teal, ivory, terracotta, amber, cobalt, dark plum outlines, shadows and highlights. Full-bleed 2D environment, clear foreground and background, no bare diagrams or floating icons. Leave bottom 120px for captions. The reference image is quality guidance only, never copy objects. Illustrate ONLY this exact beat, with neighboring narration as context. In biogas scenes raw waste enters sealed digester, separate gas pipe leads to generator, electricity travels via wires. No graphic bodily detail, no invented numerical facts. Scene "+(i+1)+"/"+timeline.shots.length+"; seconds "+s.duration.toFixed(3)+"; exact beat: "+s.narration+"; preceding: "+(timeline.shots[i-1]?.narration||"opening")+"; following: "+(timeline.shots[i+1]?.narration||"ending")+"; full narrative: "+timeline.exact+(feedback?"\nConcrete correction: "+feedback:"");
}
export function combineScenes(sources){
 if(!Array.isArray(sources)||!sources.length||sources.length>24||sources.some(s=>typeof s!=="string"||s.length>90000||!/\bdef\s+frame\s*\(/.test(s)))throw Error("Incomplete scene source collection");
 const blobs=sources.map(s=>Buffer.from(s,"utf8").toString("base64"));
 return "import base64\n_sources="+JSON.stringify(blobs)+"\n_modules=[]\nfor j,s in enumerate(_sources):\n    ns={'__name__':'vmv_scene_'+str(j)}\n    exec(compile(base64.b64decode(s),'scene_'+str(j)+'.py','exec'),ns)\n    _modules.append(ns['frame'])\ndef frame(i,t):\n    return _modules[i](0,t)\n";
}
export function sceneOutputCap(remaining,unwritten){
 // No cumulative output-token cap. Size the next request from the remaining financial allowance.
 if(!Number.isFinite(remaining)||!Number.isInteger(unwritten)||unwritten<1)throw Error("Invalid scene allowance");
 const available=(remaining-.27)/unwritten;
 const cap=Math.min(10000,Math.floor((available-.009)*100000));
 if(cap<2200)throw Error("Remaining dollar budget insufficient for another scene and final render");
 return cap;
}
export function repairIndices(review,total){
 if(review.pass)return [];
 return review.sceneScores.map((score,i)=>({i,score})).filter(x=>x.score<70).sort((a,b)=>a.score-b.score).map(x=>x.i);
}
