import {randomBytes,randomUUID,createHash,timingSafeEqual} from "node:crypto";
import {validateSilentStory,STORY_MARKER} from "./stickman-story.mjs";
export const random=()=>randomBytes(32).toString("base64url");
export const hash=s=>createHash("sha256").update(s).digest("base64url");
export function equal(a,b){if(typeof a!=="string"||typeof b!=="string")return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);}
export const redirectAllowed=s=>typeof s==="string"&&(s==="https://chatgpt.com/connector_platform_oauth_redirect"||/^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{1,160}$/.test(s));
export const validToken=s=>typeof s==="string"&&/^[A-Za-z0-9_-]{43}$/.test(s);
export const uuid=s=>typeof s==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
export const allowedBackgrounds=["bedroom","table","shop","path","cemetery","sunset","clinic","maternity","nursery","classroom","playground","familyroom"];
export const roleNames=["elder","seller","adult","mother","doctor","child"];
export const poseNames=["stand","sit","walk","kneel","offer","lean","count","cradle","write","stack","hug","mouthwrite","footdraw","kick"];
export const moodNames=["sad","neutral","kind","tender","grief","hope","joy","focus"];
export const propNames=["photo","flower","jar","coin","grave","bouquet","ultrasound","newborn","blocks","book","pencil","ball","drawing","backpack","newbornNoArms","football","artpaper","notebook"];
export function validateBetaDraft(a){
 if(!a||typeof a!=="object"||Object.keys(a).some(k=>!["requestId","title","scenes","caption"].includes(k))||!uuid(a.requestId)||!Array.isArray(a.scenes)||a.scenes.length!==3)throw Error("invalid_draft");
 const scenes=a.scenes.map(s=>{
  if(!s||Object.keys(s).some(k=>!["direction","visual"].includes(k))||typeof s.direction!=="string"||s.direction.length<8||s.direction.length>250||!s.visual||s.visual.seconds!==5)throw Error("invalid_scene");
  return {narration:s.direction,imagePrompt:JSON.stringify(s.visual)};
 });
 return validateSilentStory({requestId:a.requestId,title:a.title,caption:a.caption??"",visualMode:"stickman",storyBible:STORY_MARKER,scenes});
}
export function makeBetaState({accounts,now=Date.now,ttl=600000}){
 const pending=new Map(),codes=new Map(),access=new Map(),refresh=new Map(),clients=new Map(),quotes=new Map();
 const maps=[pending,codes,access,refresh,clients,quotes];
 const sweep=()=>{for(const m of maps)for(const [k,v] of m)if(v.exp<=now())m.delete(k);};
 const put=(m,k,v,exp)=>{sweep();if(m.size>=100)throw Error("capacity");m.set(k,{...v,exp:now()+exp});};
 const get=(m,k)=>{sweep();return m.get(k)||null;};
 const take=(m,k)=>{const v=get(m,k);if(v)m.delete(k);return v;};
 return {register(redirect,method){if(!redirectAllowed(redirect)||!["none","client_secret_post","client_secret_basic"].includes(method))throw Error("invalid_client");const id=random(),secret=method==="none"?null:random();put(clients,id,{redirect,method,secretHash:secret?hash(secret):null},24*3600000);return {id,secret,method,redirect};},
 client(id,secret,method){const c=get(clients,id);return c&&c.method===method&&(c.method==="none"?!secret:equal(c.secretHash,hash(secret||"")))?c:null;},
 begin({clientId,redirect,challenge,state,resource},expectedResource){const c=get(clients,clientId);if(!c||c.redirect!==redirect||!validToken(challenge)||typeof state!=="string"||state.length>1500||(resource&&resource!==expectedResource))throw Error("invalid_request");const id=random(),csrf=random();put(pending,id,{clientId,redirect,challenge,state,csrfHash:hash(csrf)},ttl);return {id,csrf};},
 authorize({id,csrf,invite}){const p=get(pending,id);if(!p||!validToken(csrf)||!equal(p.csrfHash,hash(csrf)))throw Error("invalid_request");if(typeof invite!=="string"||invite.length>128)throw Error("invalid_invite");const account=accounts.find(a=>equal(a.inviteHash,hash(invite)));if(!account)throw Error("invalid_invite");take(pending,id);const code=random();put(codes,hash(code),{...p,sub:account.id},300000);return {code,redirect:p.redirect,state:p.state};},
 exchange({code,clientId,redirect,verifier}){if(!validToken(code)||typeof verifier!=="string"||!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier))throw Error("invalid_grant");const p=get(codes,hash(code));if(!p||p.clientId!==clientId||p.redirect!==redirect||!equal(p.challenge,hash(verifier)))throw Error("invalid_grant");take(codes,hash(code));return this.issue(p.sub,clientId);},
 issue(sub,clientId){const token=random(),rt=random();put(access,hash(token),{sub,clientId},3600000);put(refresh,hash(rt),{sub,clientId},24*3600000);return {access_token:token,refresh_token:rt,token_type:"Bearer",expires_in:3600,scope:"vmv:beta"};},
 refresh(token,clientId){if(!validToken(token))throw Error("invalid_grant");const p=get(refresh,hash(token));if(!p||p.clientId!==clientId)throw Error("invalid_grant");take(refresh,hash(token));return this.issue(p.sub,clientId);},
 subject(token){return validToken(token)?get(access,hash(token))?.sub||null:null;},
 quote(sub,input){const spec=validateBetaDraft(input),id=randomUUID();put(quotes,id,{sub,input,spec},ttl);return {quoteId:id,title:spec.title,duration:15,format:"9:16",voice:"silent",credits:0,scenes:input.scenes.map(x=>x.direction)};},
 takeQuote(sub,id){const q=get(quotes,id);if(!q||q.sub!==sub)throw Error("quote_not_found");return take(quotes,id);},
 peekQuote(sub,id){const q=get(quotes,id);if(!q||q.sub!==sub)throw Error("quote_not_found");return q;}
 };
}
