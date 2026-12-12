import {createHash} from "node:crypto";
export const socialPolicy=Object.freeze({youtube:2,facebook:3,horizonDays:30,enabled:false});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validatePublication(input,{now=Date.now()}={}){
 if(!input||!["youtube","facebook"].includes(input.platform)||!uuid.test(input.jobId||"")||!uuid.test(input.connectionId||"")||!uuid.test(input.requestId||"")||! /^[a-f0-9]{64}$/.test(input.mediaSha256||""))throw Error("invalid_publication");
 if(input.confirmed!==true||input.rightsConfirmed!==true||input.platformTermsAccepted!==true||typeof input.synthetic!=="boolean")throw Error("approval_required");
 if(typeof input.title!=="string"||!input.title.trim()||input.title.length>100||typeof input.description!=="string"||input.description.length>5000)throw Error("invalid_metadata");
 if(typeof input.publishAt!=="string"||!/(Z|[+-]\d\d:\d\d)$/.test(input.publishAt))throw Error("timezone_required");
 const when=Date.parse(input.publishAt);if(!Number.isFinite(when)||when<now||when>now+30*86400000)throw Error("schedule_out_of_range");
 if(input.platform==="youtube"&&(!["public","unlisted","private"].includes(input.visibility)||typeof input.madeForKids!=="boolean"||typeof input.notifySubscribers!=="boolean"))throw Error("youtube_metadata_required");
 if(input.platform==="facebook"&&(input.visibility!=="public"||input.madeForKids!==undefined||input.notifySubscribers!==undefined))throw Error("facebook_page_only");
 const spec={platform:input.platform,jobId:input.jobId,connectionId:input.connectionId,requestId:input.requestId,mediaSha256:input.mediaSha256,title:input.title.trim(),description:input.description,publishAt:new Date(when).toISOString(),visibility:input.visibility,synthetic:input.synthetic,rightsConfirmed:true,platformTermsAccepted:true,confirmed:true,...(input.platform==="youtube"?{madeForKids:input.madeForKids,notifySubscribers:input.notifySubscribers}:{})};
 return {...spec,approvalHash:createHash("sha256").update(JSON.stringify(spec)).digest("hex")};
}
