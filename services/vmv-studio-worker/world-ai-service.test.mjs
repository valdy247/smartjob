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
