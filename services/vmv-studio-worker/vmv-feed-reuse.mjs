import {manifest} from "./vmv-approved-comedy.mjs";
export const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
export function recipe(v){
 if(!v||v.status!=="ready")return null;
 const m=v.metadata||{},key=m.recipeVersion==="approved-comedy-v4"?m.recipeKey:String(m.pilotKey||"").match(/^approved-comedy-v4-20261213-([a-z]+)-01$/)?.[1];
 const item=manifest.find(x=>x.key===key);
 if(!item||!Array.isArray(m.dialogue)||m.dialogue.length!==item.lines.length)return null;
 const lines=m.dialogue.map((x,i)=>Array.isArray(x)&&x[0]===item.lines[i][0]&&typeof x[1]==="string"&&x[1].trim()&&x[1].length<=220?[x[0],x[1],item.lines[i][2]]:null);
 return lines.some(x=>!x)?null:{...item,lines};
}
export function validateReuse(v,x){
 const item=recipe(v);if(!item)throw Error("Este video no conserva una escena editable compatible.");
 if(!["preview","professional"].includes(x.voiceMode)||!uuid(x.requestId))throw Error("Solicitud inválida.");
 if(x.voiceMode==="professional"&&x.confirmCost!==true)throw Error("Confirma el uso de créditos ElevenLabs.");
 if(!Array.isArray(x.lines)||x.lines.length!==item.lines.length)throw Error("Conserva la cantidad y el orden de intervenciones.");
 const lines=x.lines.map((line,i)=>{if(!Array.isArray(line)||line[0]!==item.lines[i][0]||typeof line[1]!=="string"||!line[1].trim()||line[1].length>220||/[\[\]<>\x00-\x1f]/.test(line[1]))throw Error("Diálogo inválido.");return [line[0],line[1].trim(),item.lines[i][2]];});
 if(lines.reduce((n,l)=>n+l[1].length,0)>1000)throw Error("El guion supera 1000 caracteres.");
 return {key:item.key,lines,voiceMode:x.voiceMode,requestId:x.requestId,sourceVideoId:v.id};
}
export function feedItem(v,j){
 const m=v.metadata||{},r=recipe(v),key=j?.data?.downloadKey;
 if(!j||j.state!=="ready"||typeof key!=="string"||key.length<32)return null;
 return {id:v.id,topic:v.topic,created_at:v.created_at,status:"ready",duration:Number(m.duration)||null,category:m.category||null,caption:v.script?.socialCaption||"",videoUrl:"https://smartjob-sfv5.onrender.com/viral/jobs/"+v.id+"/video?key="+encodeURIComponent(key),voiceModel:m.voiceModel||m.voiceProvider||null,editable:Boolean(r),dialogue:r?r.lines.map(l=>l.slice(0,2)):null};
}
