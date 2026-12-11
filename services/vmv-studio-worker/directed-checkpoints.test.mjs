import test from "node:test";
import assert from "node:assert/strict";
import {checkpointKey,createDirectedCheckpoints} from "./directed-checkpoints.mjs";
test("exact input matches reuse a private checkpoint; changed prompt or duration does not",()=>{
 const a=checkpointKey("seedance",["model","prompt",5]);
 assert.equal(a,checkpointKey("seedance",["model","prompt",5]));
 assert.notEqual(a,checkpointKey("seedance",["model","other",5]));
 assert.notEqual(a,checkpointKey("seedance",["model","prompt",6]));
 assert.match(a,/^v1\/seedance\/[a-f0-9]{64}\.mp4$/);
});
test("checkpoint survives an independent worker and avoids overwrites",async()=>{
 const objects=new Map();
 const fetcher=async(url,options)=>{
  const key=url.split("vmv-viral-checkpoints/")[1];
  if(options.method==="POST"){
   assert.equal(options.headers["x-upsert"],"false");
   if(objects.has(key))return new Response("duplicate",{status:409});
   objects.set(key,Buffer.from(options.body));return new Response("ok",{status:200});
  }
  assert.match(url,/object\/authenticated\//);
  return objects.has(key)?new Response(objects.get(key)):Response.json({message:"Object not found"},{status:400});
 };
 const options={base:()=>"https://private.example",headers:()=>({apikey:"fake"}),fetcher};
 const a=createDirectedCheckpoints(options),key=checkpointKey("voice",["exact narration"]);
 assert.equal(await a.load(key),null);
 await a.save(key,Buffer.from("original"),"application/json");
 const b=createDirectedCheckpoints(options);
 assert.equal((await b.load(key)).toString(),"original");
 await b.save(key,Buffer.from("replacement"),"application/json");
 assert.equal((await b.load(key)).toString(),"original");
});
test("permission error is not a cache miss; failed writes stop after three attempts",async()=>{
 let writes=0;
 const cache=createDirectedCheckpoints({base:()=>"https://private.example",headers:()=>({}),fetcher:async(url,options)=>{if(options.method==="POST")writes++;return Response.json({message:"permission denied"},{status:403});}});
 const key=checkpointKey("image",["scene"]);
 await assert.rejects(cache.load(key),/403/);
 await assert.rejects(cache.save(key,Buffer.from("abc"),"image/jpeg"),{code:"VMV_CHECKPOINT_WRITE"});
 assert.equal(writes,3);
 await assert.rejects(cache.load("../private"),/inválido/);
});
