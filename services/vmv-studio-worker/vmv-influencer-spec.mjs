// A neutral two-character stage for the first blinded comparison. No media APIs.
export function validatePilotScript(value){
 if(!value||typeof value.title!=="string"||!value.title.trim()||value.title.length>90||!Array.isArray(value.dialogue)||value.dialogue.length<3||value.dialogue.length>6)throw Error("Invalid pilot script");
 const lines=value.dialogue.map(d=>{
  if(![0,1].includes(d.speaker)||typeof d.line!=="string"||!d.line.trim()||d.line.length>140||/[\[\]<>\x00-\x1f]/.test(d.line))throw Error("Invalid dialogue");
  return [d.speaker,d.line.trim(),"naturally"];
 });
 const words=lines.map(l=>l[1]).join(" ").trim().split(/\s+/).length;
 if(new Set(lines.map(l=>l[0])).size!==2||words<12||words>36)throw Error("Dialogue outside 15-second pilot limits");
 return {title:value.title.trim(),lines};
}
export function pilotStory(value){
 const {title,lines}=validatePilotScript(value);
 return {key:"influencer",source:"influencer",title,scene:"Mirador nocturno",seconds:15,colors:["#537e9c","#d79c65"],hair:["#42352d","#88503f"],lines,prop:"none",look:0,caption:"Video experimental original de VMV Influencer, destinado exclusivamente a la evaluación privada."};
}
