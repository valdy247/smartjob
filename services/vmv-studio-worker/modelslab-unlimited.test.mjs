import test from "node:test";
import assert from "node:assert/strict";
import {createModelsLabTransport} from "./modelslab-unlimited.mjs";
const req={modelId:"h3-minimax-t2v",prompt:"Two animated characters talk in Spanish.",duration:8,approved:true};
test("no request if disabled, unapproved, or non-Unlimited model",async()=>{
  let calls=0;const fetchImpl=async()=>{calls++;throw Error("unexpected fetch");};
  await assert.rejects(createModelsLabTransport({apiKey:"dummy",fetchImpl}).submit(req),/disabled/);
  const transport=createModelsLabTransport({apiKey:"dummy",enabled:true,fetchImpl});
  await assert.rejects(transport.submit({...req,approved:false}),/approval/);
  for(const modelId of ["Minimax-h3-t2v","h3-minimax-t2v-fast","h3-minimax-r2v-fast","seedance-2-mini-t2v","ltx-2-3-pro-t2v"]) await assert.rejects(transport.submit({...req,modelId}),/allowlisted/);
  assert.equal(calls,0);
});
test("submission and separate polling preserve ID and never forward untrusted fields",async()=>{
  const calls=[];
  const fetchImpl=async(url,init)=>{
    calls.push({url,body:JSON.parse(init.body),redirect:init.redirect});
    return new Response(JSON.stringify(calls.length===1?{status:"processing",id:123}:{status:"success",id:123,output:["https://example.com/clip.mp4"]}),{status:200});
  };
  const t=createModelsLabTransport({apiKey:"dummy",enabled:true,fetchImpl});
  const queued=await t.submit({...req,model_id:"paid-model",fallback:"paid-model"});
  assert.deepEqual(queued,{state:"processing",providerRequestId:"123"});
  assert.deepEqual(calls[0].body,{model_id:"h3-minimax-t2v",prompt:req.prompt,aspect_ratio:"9:16",duration:8});
  assert.equal(calls[0].redirect,"error");
  assert.equal((await t.poll(queued.providerRequestId)).videoUrl,"https://example.com/clip.mp4");
  assert.equal(calls[1].url,"https://modelslab.com/api/v7/video-fusion/fetch/123");
  await assert.rejects(t.poll("../text-to-video"),/Invalid/);
  assert.equal(calls.length,2);
});
test("uncertain submit is never automatically retried",async()=>{
  let calls=0;
  const t=createModelsLabTransport({apiKey:"dummy",enabled:true,fetchImpl:async()=>{calls++;throw Error("connection lost");}});
  await assert.rejects(t.submit(req),/uncertain/);assert.equal(calls,1);
});
