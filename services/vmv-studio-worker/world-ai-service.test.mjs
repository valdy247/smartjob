import test from "node:test";
import assert from "node:assert/strict";
import {signR2,validateWorldInput,createWorldAIHandler,startPayload} from "./world-ai-service.mjs";
import {buildWorldWorkflow} from "./world-ai-prototype.mjs";
const id="cfe68bcd-a454-43b3-8a08-554f7e2be29b";
test("R2 signature matches independent Python HMAC-SHA256 reference",()=>{
 const url=new URL(signR2("GET","world-ai/test clip.mp4",{account:"0123456789abcdef0123456789abcdef",bucket:"vmv-media",access:"test-access-key",secret:"test-secret-key"},new Date("2026-12-16T17:00:00Z"),600));
 assert.equal(url.searchParams.get("X-Amz-Signature"),"a6278027a1a0074d1283acb45073a009cd10f32be3b4ef29933bb252a835f7d0");
});
test("input requires explicit cost approval, UUID and bounded prompt",()=>{
 assert.equal(validateWorldInput({id,prompt:"  Dog  ",confirmCost:true}).prompt,"Dog");
 for(const x of [{id,prompt:"",confirmCost:true},{id,prompt:"a".repeat(2001),confirmCost:true},{id,prompt:"dog",confirmCost:false},{id:"bad",prompt:"dog",confirmCost:true},{id,prompt:"dog",confirmCost:true,reference:"data:image/jpeg;base64,YQ=="}])assert.throws(()=>validateWorldInput(x));
});
test("validated Wan pilot workflow and optional start image",()=>{
 const w=buildWorldWorkflow({id,prompt:"Dog",referenceImage:"world.png",seed:123});
 assert.deepEqual(w["6"].inputs.start_image,["12",0]);assert.equal(w["6"].inputs.width,576);assert.equal(w["6"].inputs.height,1024);assert.equal(w["6"].inputs.length,121);assert.equal(w["10"].inputs.fps,24);
});
test("disabled service rejects POST without accessing database or GPU",async()=>{
 const prior=process.env.VMV_WORLD_AI_ENABLED;process.env.VMV_WORLD_AI_ENABLED="false";
 let called=0;try{
  const h=createWorldAIHandler({db:async()=>{called++;throw Error("should not call")},json:(_,status,data)=>{assert.equal(status,503);assert.equal(data.error,"world_ai_not_configured")}});
  assert.equal(await h({method:"POST"},{},new URL("http://localhost/viral/world-ai")),true);assert.equal(called,0);
 }finally{if(prior===undefined)delete process.env.VMV_WORLD_AI_ENABLED;else process.env.VMV_WORLD_AI_ENABLED=prior;}
});

test("start request carries its stop deadline",()=>{assert.deepEqual(startPayload(Date.parse("2026-12-16T17:15:00Z")),{stopAt:"2026-12-16T17:15:00.000Z"});});

import {rankGpus,createCompute,WORLD_VOLUME,bootScript} from "./world-ai-compute.mjs";
const gpu=(id,rate,more={})=>({id,name:id,manufacturer:"NVIDIA",memory:24,secure:true,availability:"HIGH",price:{secure:rate},cudaVersions:[{version:"13.2",available:true}],...more});
const cheap=gpu("NVIDIA GeForce RTX 3090",0.5),next=gpu("NVIDIA A40",0.59,{memory:48});
test("selects cheapest available eligible NVIDIA, excludes upgrade beyond the limit",()=>{
 assert.deepEqual(rankGpus([next,cheap,gpu("NVIDIA GeForce RTX 4090",0.1,{memory:16}),gpu("NVIDIA RTX PRO 4000 Blackwell",0.2,{availability:"NONE"}),gpu("NVIDIA GeForce RTX 5090",1.1),gpu("NVIDIA L4",0.3,{cudaVersions:[{version:"12.8",available:true}]}),gpu("AMD MI300",0.1,{manufacturer:"AMD"})]).map(g=>g.id),[cheap.id,next.id]);
});
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status});
const deadline=Date.now()+900000;
const fakePod=(candidate=next)=>({id:"temporary-pod",name:"vmv-world-ai-job-"+id,mounts:{global:[{volumeId:WORLD_VOLUME,path:"/models"}]},locked:false,restarts:{policy:"NEVER",terminateOnExit:false},gpu:{id:candidate.id,count:1},cost:candidate.price.secure,stopAt:new Date(deadline).toISOString()});
test("allocation tries lower price first and only falls back after confirmed capacity rejection",async()=>{
 const sent=[];let active=null;
 const controller=createCompute({key:()=>"test",fetcher:async(url,opt)=>{
  if(url.includes("catalog/gpus"))return json({gpus:[next,cheap]});
  if(opt.method==="POST"){const body=JSON.parse(opt.body);sent.push(body);if(body.gpu.id===cheap.id)return json({detail:"no available GPU capacity"},400);active=fakePod();return json(active,201);}
  if(url.includes("pods?"))return json({pods:active?[active]:[]});
  return json(active);
 }});
 const got=await controller.allocate(id,deadline);
 assert.equal(got.id,"temporary-pod");assert.deepEqual(sent.map(b=>b.gpu.id),[cheap.id,next.id]);
 for(const b of sent){assert.equal(b.stopAt,new Date(deadline).toISOString());assert.equal(b.mounts.global[0].volumeId,WORLD_VOLUME);assert.deepEqual(b.ports,[]);assert.equal(b.restarts.policy,"NEVER");assert.equal(b.gpu.minRamPerGpu,40);}
});
test("ambiguous create is never replayed on another GPU",async()=>{
 let n=0;
 const controller=createCompute({key:()=>"test",fetcher:async(url,opt)=>{if(url.includes("catalog"))return json({gpus:[next,cheap]});if(opt.method==="POST"){n++;throw Error("connection lost");}return json({pods:[]});}});
 await assert.rejects(controller.allocate(id,deadline),/runpod_create_uncertain/);assert.equal(n,1);
});
test("termination is limited to this job and verified after deletion",async()=>{
 let active=fakePod(),deleted=[];
 const another={...fakePod(),id:"unrelated",name:"another-project"};
 const controller=createCompute({key:()=>"test",sleep:async()=>{},fetcher:async(url,opt)=>{
 if(opt.method==="DELETE"){deleted.push(url);active=null;return new Response(null,{status:204});}
 if(url.includes("pods?"))return json({pods:[...(active?[active]:[]),another]});
 return json({detail:"not found"},404);
 }});
 assert.equal(await controller.terminate(id,"temporary-pod"),true);assert.equal(deleted.length,1);assert.ok(deleted[0].endsWith("temporary-pod"));
});
test("bootstrap verifies cached models before using local inference",()=>{assert.match(bootScript,/manifest\.json/);assert.match(bootScript,/sha256/);assert.match(bootScript,/127\.0\.0\.1/);});

import {normalizeWorldBatch,worldBatchDeadline,worldBatchViews} from "./world-ai-service.mjs";
const batchIds=["12345678-1234-1234-1234-123456789012","12345678-1234-1234-1234-123456789013","12345678-1234-1234-1234-123456789014"];
const batch=batchIds.map((id,i)=>({id,prompt:"Scene "+i,seed:i}));
test("batch session has a maximum 45 minute deadline, one parent",()=>{
 assert.equal(worldBatchDeadline(3,0),45*60*1000);
 assert.equal(worldBatchDeadline(1,0),15*60*1000);
 assert.throws(()=>worldBatchDeadline(4,0));
 assert.equal(normalizeWorldBatch(batch,id).length,3);
 assert.throws(()=>normalizeWorldBatch([...batch,batch[0]],id));
 assert.throws(()=>normalizeWorldBatch([batch[0],batch[0]],id));
});
test("each batch result becomes visible independently only after confirmed shutdown",()=>{
 const clips=batch.map((c,i)=>i===0?{...c,output_key:"world-ai/videos/"+c.id+".mp4",output_sha:"a".repeat(64),output_bytes:1234}:c);
 const row={id,status:"generating",batch_index:1,batch_clips:clips,gpu_off:false};
 assert.deepEqual(worldBatchViews(row).map(x=>x.status),["saving","generating","queued"]);
 assert.equal(worldBatchViews(row)[0].batch_saved,true);
 assert.deepEqual(worldBatchViews({...row,status:"failed",gpu_off:true,error_code:"job_deadline"}).map(x=>x.status),["ready","failed","failed"]);
 assert.deepEqual(worldBatchViews({...row,status:"shutdown_attention",error_code:"gpu_shutdown_unverified"}).map(x=>x.status),["shutdown_attention","shutdown_attention","shutdown_attention"]);
});
