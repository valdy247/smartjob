// Owner-authorized runtime instructions: data only, never executable code or external URLs.
export const DYNAMIC_PREFIX="vmv2d:";
export const DYNAMIC_REVISION="dynamic-2d-v1";
export const isDynamicRow=row=>typeof row?.source_note==="string"&&row.source_note.startsWith(DYNAMIC_PREFIX);
export function readDirectorConfig(row){
 if(!isDynamicRow(row))return null;
 const raw=row.source_note.slice(DYNAMIC_PREFIX.length);
 if(raw.length>24000)throw Error("Director config too large");
 let c;try{c=JSON.parse(raw)}catch{throw Error("Invalid director config JSON")}
 if(!c||Array.isArray(c)||typeof c!=="object"||Object.keys(c).some(k=>!["version","mode","artDirection","instructions","sceneNotes","correction","voice"].includes(k)))throw Error("Invalid director config fields");
 if(c.version!==1||!["single-shot","documentary"].includes(c.mode)||c.voice!=="piper-preview")throw Error("Unsupported director mode or voice");
 const str=(v,max,required=false)=>{if(v===undefined&&!required)return "";if(typeof v!=="string"||v.length>max||required&&!v.trim())throw Error("Invalid director instructions");return v.trim();};
 const notes=c.sceneNotes??[];
 if(!Array.isArray(notes)||notes.length>24)throw Error("Invalid scene notes");
 return {version:1,mode:c.mode,voice:c.voice,artDirection:str(c.artDirection,2000,true),instructions:str(c.instructions,6500,true),sceneNotes:notes.map(n=>str(n,1500)),correction:str(c.correction,3000)};
}
export function directorPrompt(config,beat,index,count,previous,next){
 return ["Create original, detailed animated 2D vector artwork. No pre-existing geometry, stock props, text, logos, external assets or executable markup. Each layer must be vector with nonempty path parts and hands []. Use meaningful motion, cause and effect, coherent physical relationships, appropriate camera and visible action. Use a valid existing layer ID for focus; parent and follow must be existing IDs or empty strings. Keyframes start at t=0 and end at t=1. Make each visual shot distinct unless continuity is needed.", "Art direction: "+config.artDirection,"Overall visual instructions: "+config.instructions,"Exact narration beat "+(index+1)+"/"+count+": "+beat,"Scene-specific instructions: "+(config.sceneNotes[index]||"Use the exact beat to design the shot."),"Previous shot: "+previous,"Next beat (context only): "+(next||"End"),"Owner correction: "+(config.correction||"None")].join("\n");
}
