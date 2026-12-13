import {stat} from "node:fs/promises";
import {createReadStream} from "node:fs";
import {Readable} from "node:stream";
import {pipeline} from "node:stream/promises";
export function parseRange(value,size){
 if(!value)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(size)||size<1)return false;
 let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
 let end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start||(!m[1]&&Number(m[2])===0))return false;
 return {start,end};
}
export async function servePrivateMp4({req,res,filename,preview,file,openRemote}){
 const headers={"Content-Type":"video/mp4","Content-Disposition":(preview?"inline":"attachment")+'; filename="'+filename+'"',"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Accept-Ranges":"bytes"};
 const range=typeof req.headers.range==="string"?req.headers.range:null;
 const head=req.method==="HEAD";
 const emit=async(status,h,stream)=>{res.writeHead(status,{...headers,...h});if(head||!stream){stream?.destroy();res.end();}else await pipeline(stream,res);};
 const invalid=size=>emit(416,{"Content-Range":"bytes */"+size,"Content-Length":"0"});
 const local=async(size,make)=>{const part=parseRange(range,size);if(part===false)return invalid(size);if(part)return emit(206,{"Content-Range":`bytes ${part.start}-${part.end}/${size}`,"Content-Length":String(part.end-part.start+1)},head?null:make(part));return emit(200,{"Content-Length":String(size)},head?null:make(null));};
 if(file){const size=(await stat(file)).size;return local(size,p=>createReadStream(file,p||{}));}
 const upstream=await openRemote(range&&/^bytes=(\d*)-(\d*)$/.test(range)?range:null);
 if(upstream.status===416){const h=upstream.headers.get("content-range");await upstream.body?.cancel();return emit(416,{...(h?{"Content-Range":h}:{}),"Content-Length":"0"});}
 if(![200,206].includes(upstream.status)||!upstream.body)throw Error("Storage unavailable");
 const len=upstream.headers.get("content-length"),cr=upstream.headers.get("content-range");
 if(upstream.status===206){if(!cr)throw Error("Missing content range");if(head){await upstream.body.cancel();return emit(206,{"Content-Range":cr,...(len?{"Content-Length":len}:{})});}return emit(206,{"Content-Range":cr,...(len?{"Content-Length":len}:{})},Readable.fromWeb(upstream.body));}
 if(range){const size=Number(len);if(!len||!Number.isSafeInteger(size)||size>50_000_000)throw Error("Unsupported range fallback");if(head){await upstream.body.cancel();return local(size,()=>null);}const b=Buffer.from(await upstream.arrayBuffer());if(b.length!==size)throw Error("Length mismatch");return local(size,p=>Readable.from([p?b.subarray(p.start,p.end+1):b]));}
 if(head){await upstream.body.cancel();return emit(200,len?{"Content-Length":len}:{});}
 return emit(200,len?{"Content-Length":len}:{},Readable.fromWeb(upstream.body));
}
