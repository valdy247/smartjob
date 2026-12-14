// A catalog entry can supply a sequence of distinct visual beats, or a persistent shared world.
export function directScriptV2(script,catalog){
 const shots=[],decisions=[];
 for(const paragraph of script.trim().split(/\n\s*\n/)){
 const entry=catalog.find(x=>x.match.test(paragraph));if(!entry)throw Error("No capability: "+paragraph.slice(0,65));
 const w=paragraph.split(/\s+/),keys=entry.keys||[entry.key];let offset=0;
 for(let i=0;i<keys.length;i++){
 const end=Math.round((i+1)*w.length/keys.length),segment=w.slice(offset,end);offset=end;
 const chunks=Math.ceil(segment.length/13);
 for(let j=0;j<chunks;j++){const a=Math.round(j*segment.length/chunks),b=Math.round((j+1)*segment.length/chunks);shots.push([keys[i],segment.slice(a,b).join(" ")]);}
 }
 decisions.push({keys,reason:entry.reason,continuity:entry.continuity||"cut"});
 }
 if(shots.map(x=>x[1]).join(" ")!==script.trim().replace(/\s+/g," "))throw Error("Exact narration altered");
 return {shots,decisions,mode:"supervised-beat-director-v2"};
}
