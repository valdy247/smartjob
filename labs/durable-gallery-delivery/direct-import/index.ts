import {createClient} from "npm:@supabase/supabase-js@2.95.0";
const MAX=50*1024*1024;
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const hex=async(b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
const sources:Record<string,{category:string;productionClass:string;voiceProvider:string}>={
 "direct-upload:v1:class-a:piper":{category:"VMV Narrative Lab",productionClass:"A",voiceProvider:"piper-preview"},
 "direct-upload:v1:class-b:piper":{category:"VMV Class B Lab",productionClass:"B",voiceProvider:"piper-preview"},
 "direct-upload:v1:class-c:piper":{category:"VMV Narrative Lab",productionClass:"C",voiceProvider:"piper-preview"},
 "direct-upload:v1:cartoon:piper":{category:"VMV Cartoon Lab",productionClass:"Cartoon",voiceProvider:"piper-local"}
};
function mp4(b:Uint8Array){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let pos=0;const boxes=new Set<string>();
 while(pos+8<=b.length){let size=v.getUint32(pos);const type=String.fromCharCode(...b.subarray(pos+4,pos+8));let header=8;
 if(size===1){if(pos+16>b.length)return false;const n=v.getBigUint64(pos+8);if(n>BigInt(b.length))return false;size=Number(n);header=16;}
 if(size===0)size=b.length-pos;if(size<header||pos+size>b.length)return false;boxes.add(type);pos+=size;}
 return pos===b.length&&boxes.has("ftyp")&&boxes.has("moov")&&boxes.has("mdat");
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return json(405,{error:"POST required"});
 const token=req.headers.get("X-Cartoon-Ticket")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return json(401,{error:"Invalid import ticket"});
 const declared=Number(req.headers.get("content-length"));
 if(!Number.isSafeInteger(declared)||declared<1024||declared>MAX||!req.body||req.headers.get("content-type")?.split(";")[0]?.trim()!=="video/mp4")return json(422,{error:"Invalid MP4 request"});
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{db:{schema:"vmv_viral"},auth:{persistSession:false,autoRefreshToken:false}});
 try{
 const token_hash=await hex(new TextEncoder().encode(token));
 const {data:t,error:claim}=await db.from("cartoon_lab_import_tickets").delete().eq("token_hash",token_hash).in("source_url",Object.keys(sources)).gt("expires_at",new Date().toISOString()).select("source_url,sha256,bytes,title,caption,duration,width,height").maybeSingle();
 if(claim)return json(503,{error:"Ticket store unavailable"});
 if(!t)return json(401,{error:"Invalid or expired import ticket"});
 if(!Number.isSafeInteger(t.bytes)||t.bytes!==declared||!sources[t.source_url])return json(422,{error:"Manifest mismatch"});
 const buf=new Uint8Array(t.bytes);let offset=0;const reader=req.body.getReader();
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>buf.length){await reader.cancel();return json(422,{error:"Size mismatch"});}buf.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 if(offset!==t.bytes||await hex(buf)!==t.sha256||!mp4(buf))return json(422,{error:"Invalid MP4 or checksum"});
 // Stable UUID derived from the approved SHA, so retrying after a lost response finds the same object.
 const h=t.sha256;const id=h.slice(0,8)+"-"+h.slice(8,12)+"-4"+h.slice(13,16)+"-8"+h.slice(17,20)+"-"+h.slice(20,32);
 const storage=db.storage.from("vmv-viral-media"),obj=id+".mp4";
 const up=await storage.upload(obj,buf,{contentType:"video/mp4",upsert:false});
 // A prior successful but unacknowledged upload is acceptable only with exact bytes.
 const got=await storage.download(obj);
 if(got.error||!got.data||got.data.size!==t.bytes||await hex(new Uint8Array(await got.data.arrayBuffer()))!==t.sha256)return json(502,{error:"Storage readback unconfirmed",id});
 const info=sources[t.source_url];
 const {data:registered,error:reg}=await db.rpc("register_chat_video",{p_id:id,p_sha:t.sha256,p_topic:t.title,p_caption:t.caption,p_metadata:{...info,provider:"agent-programmed-local-render",audioProvider:"piper",voiceModel:"es_ES-sharvard-medium",workflow:"direct-mp4-import-v1",duration:Number(t.duration),width:t.width,height:t.height,bytes:t.bytes,requiresHumanReview:true,readyForMuse:false,tags:[],gptPlanDraft:{excluded:true}},p_download_key:crypto.randomUUID()+crypto.randomUUID()});
 if(reg||!registered?.id)return json(502,{error:"Registration unconfirmed; MP4 preserved",id});
 const row=await db.from("videos").select("id,status,media_path,metadata").eq("id",registered.id).maybeSingle();
 if(row.error||row.data?.status!=="ready"||row.data?.metadata?.sha256!==t.sha256||row.data?.media_path!==registered.id+".mp4")return json(502,{error:"Library receipt unconfirmed",id});
 if(registered.id!==id){
  const prior=await storage.download(row.data.media_path);
  if(prior.error||!prior.data||prior.data.size!==t.bytes||await hex(new Uint8Array(await prior.data.arrayBuffer()))!==t.sha256)return json(502,{error:"Existing library file unconfirmed",id});
  // Do not delete files in this endpoint; orphan copies can be reconciled by an owner-reviewed cleanup.
 }
 return json(200,{ok:true,id:registered.id,bytes:t.bytes,sha256:t.sha256,duplicate:registered.duplicate,verified:true});
 }catch(e){console.error("direct import failed",e instanceof Error?e.name:"unknown");return json(502,{error:"Direct import failed"});}
});