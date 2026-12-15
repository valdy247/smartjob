import {createClient} from "npm:@supabase/supabase-js@2.95.0";
const MAX=50*1024*1024;
const json=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const hex=async(b:Uint8Array)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",b)),x=>x.toString(16).padStart(2,"0")).join("");
function validUrl(raw:string){
 const u=new URL(raw);
 if(u.href!==raw||u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||!/^sb-[a-z0-9]{8,64}\.vercel\.run$/.test(u.hostname)||!/^\/[a-z0-9_-]{0,64}[a-f0-9]{32}\.mp4$/.test(u.pathname))throw Error("source");
 return u;
}
function mp4(b:Uint8Array){
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let pos=0;const boxes=new Set<string>();
 while(pos+8<=b.length){let size=v.getUint32(pos);const type=String.fromCharCode(...b.subarray(pos+4,pos+8));let header=8;
 if(size===1){if(pos+16>b.length)return false;const n=v.getBigUint64(pos+8);if(n>BigInt(b.length))return false;size=Number(n);header=16;}
 if(size===0)size=b.length-pos;
 if(size<header||pos+size>b.length)return false;boxes.add(type);pos+=size;}
 return pos===b.length&&boxes.has("ftyp")&&boxes.has("moov")&&boxes.has("mdat");
}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return json(405,{error:"POST required"});
 const token=req.headers.get("X-Cartoon-Ticket")||"";
 if(!/^[a-f0-9]{64}$/.test(token))return json(401,{error:"Invalid import ticket"});
 const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{db:{schema:"vmv_viral"},auth:{persistSession:false,autoRefreshToken:false}});
 try{
 const token_hash=await hex(new TextEncoder().encode(token));
 const {data:t,error:claim}=await db.from("cartoon_lab_import_tickets").delete().eq("token_hash",token_hash).gt("expires_at",new Date().toISOString()).select("source_url,sha256,bytes,title,caption,duration,width,height").maybeSingle();
 if(claim){console.error("ticket claim",claim.code);return json(503,{error:"Ticket store unavailable"});}
 if(!t)return json(401,{error:"Invalid or expired import ticket"});
 if(!Number.isInteger(t.bytes)||t.bytes<1024||t.bytes>MAX)return json(422,{error:"Invalid manifest"});
 const u=validUrl(t.source_url);
 const response=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(90000)});
 if(!response.ok||!response.body)return json(422,{error:"Source unavailable"});
 const len=response.headers.get("content-length");if(len!==null&&Number(len)!==t.bytes){await response.body.cancel();return json(422,{error:"Size mismatch"});}
 const buf=new Uint8Array(t.bytes);let offset=0;const reader=response.body.getReader();
 try{while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>buf.length){await reader.cancel();return json(422,{error:"Size mismatch"});}buf.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
 if(offset!==t.bytes||await hex(buf)!==t.sha256||!mp4(buf))return json(422,{error:"Invalid MP4 or checksum"});
 const id=crypto.randomUUID();const path=id+".mp4";
 const {error:upload}=await db.storage.from("vmv-viral-media").upload(path,buf,{contentType:"video/mp4",upsert:false});
 if(upload){console.error("storage upload",upload.name);return json(502,{error:"Storage upload failed"});}
 const {data:registered,error:reg}=await db.rpc("register_chat_video",{p_id:id,p_sha:t.sha256,p_topic:t.title,p_caption:t.caption,p_metadata:{provider:"modelslab",audioProvider:"elevenlabs",workflow:"cartoon-lab-mcp",category:"VMV Cartoon Lab — Pruebas",duration:Number(t.duration),width:t.width,height:t.height,bytes:t.bytes},p_download_key:crypto.randomUUID()+crypto.randomUUID()});
 if(reg){console.error("registration",reg.code);const check=await db.from("videos").select("id").eq("id",id).maybeSingle();if(!check.error&&!check.data)await db.storage.from("vmv-viral-media").remove([path]);return json(502,{error:"Registration not confirmed",id});}
 if(registered?.duplicate&&registered.id!==id)await db.storage.from("vmv-viral-media").remove([path]);
 return json(200,{ok:true,id:registered.id,duplicate:registered.duplicate,bytes:t.bytes,sha256:t.sha256});
 }catch(e){console.error("cartoon import failed",e instanceof Error?e.name:"unknown");return json(502,{error:"Import failed"});}
});