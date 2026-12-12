// Client-facing contract; no production call or charge here.
const formats=["9:16","16:9","1:1"];
export const supportedStyles=Object.freeze([
 {id:"stickman",label:"Stickman",engine:"stickman_silent",formats:["9:16"],durations:[15,30],voices:["silent"],languages:["es"],available:false},
 {id:"puzzle",label:"Retos mentales",engine:"puzzle_silent",formats:["9:16"],durations:[15,30],voices:["silent"],languages:["es"],available:false},
 {id:"2d",label:"Animación 2D",available:false},
 {id:"3d",label:"Animación 3D",available:false},
 {id:"cinema",label:"Cinematográfico",available:false}
]);
export function validateDraft(input, capability){
 if(!input||typeof input!=="object"||Array.isArray(input))throw Error("invalid_draft");
 if(Object.keys(input).some(k=>!["engine","title","script","duration","format","voice","language","scenes"].includes(k)))throw Error("invalid_draft");
 const {engine,title,script,duration,format,voice,language,scenes}=input;
 if(typeof title!=="string"||!title.trim()||title.length>160||typeof script!=="string"||!script.trim()||script.length>6000)throw Error("invalid_script");
 if(!capability||engine!==capability.engine||!capability.available)throw Error("unsupported_engine");
 if(!Number.isInteger(duration)||!capability.durations.includes(duration)||!formats.includes(format)||!capability.formats.includes(format)||!capability.voices.includes(voice)||!capability.languages.includes(language))throw Error("unsupported_configuration");
 if(scenes!==undefined&&(!Array.isArray(scenes)||scenes.length>15||JSON.stringify(scenes).length>60000))throw Error("invalid_scenes");
 return {engine,title:title.trim(),script:script.trim(),duration,format,voice,language,...(scenes===undefined?{}:{scenes})};
}
export function accountResult(a,quota){
 if(!a?.enabled)return {status:"service_unavailable",canGenerate:false};
 const paid=a.plan==="paid"&&["active","trialing"].includes(a.subscription_state)&&Date.parse(a.paid_until)>Date.now();
 return {status:"connected",plan:paid?"paid":"free",credits:paid?a.credit_balance:0,freeRemaining:Math.max(0,quota),canGenerate:paid?a.credit_balance>0||quota>0:quota>0};
}
export const guidance="Offer one style choice and one creative idea choice, then show one editable draft. Use server capabilities and actual quotes. Never claim unavailable styles are supported. Inform users of limits neutrally; no purchase, upgrade or checkout links in MCP. Require explicit approval of the exact draft and quote before admission. Never publish automatically. Render failures and unverified outcomes must be reported accurately.";
