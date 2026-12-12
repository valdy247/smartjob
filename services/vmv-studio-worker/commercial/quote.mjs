import {createHmac,randomUUID,timingSafeEqual} from "node:crypto";
import {validateDraft} from "./contract.mjs";
function mac(key,s){if(typeof key!=="string"||Buffer.byteLength(key)<32)throw Error("quote_key_unconfigured");return createHmac("sha256",key).update(s).digest("base64url");}
export function issueQuote({userId,draft,capability,credits,key,now=Date.now()}){
 if(typeof userId!=="string"||!Number.isInteger(credits)||credits<0)throw Error("invalid_quote");
 const spec=validateDraft(draft,capability),requestId=randomUUID(),expiresAt=now+10*60*1000;
 const claims={userId,requestId,spec,credits,expiresAt};
 const body=Buffer.from(JSON.stringify(claims)).toString("base64url");
 return {requestId,spec,credits,expiresAt,token:body+"."+mac(key,body)};
}
export function verifyQuote({token,userId,key,now=Date.now()}){
 if(typeof token!=="string"||token.length>180000)throw Error("invalid_quote");
 const parts=token.split(".");if(parts.length!==2)throw Error("invalid_quote");
 const [body,sig]=parts,a=Buffer.from(mac(key,body)),b=Buffer.from(sig);
 if(a.length!==b.length||!timingSafeEqual(a,b))throw Error("invalid_quote");
 const q=JSON.parse(Buffer.from(body,"base64url").toString("utf8"));
 if(q.userId!==userId||!Number.isFinite(q.expiresAt)||q.expiresAt<=now)throw Error("quote_expired_or_wrong_account");
 return q;
}
