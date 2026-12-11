import test from "node:test";
import assert from "node:assert/strict";
import {seedancePlan,animateSeedance,trustedClipUrl,seedanceClipFilter,SEEDANCE_MODEL} from "./seedance-directed.mjs";
import {validateDirected} from "./directed-render.mjs";
const beats=Array.from({length:7},(_,i)=>({start:i*5,end:(i+1)*5}));
const bible="Original 3D fruit characters, yellow banana boy in blue shirt, red strawberry baker in white apron.";
test("Seedance pilot bounds total length, shot count and provider seconds",()=>{
 const plan=seedancePlan(beats,35);assert.equal(plan.length,7);assert.equal(plan.reduce((s,x)=>s+x.seconds,0),35);
 assert.throws(()=>seedancePlan(beats,46));assert.throws(()=>seedancePlan([{start:0,end:5}],5));
 assert.match(seedanceClipFilter(120,5),/crop=720:1280/);
});
test("budget must reserve before provider; one start, wait and download",async()=>{
 const steps=[];const scene={imagePrompt:"A little banana walks into a bakery."};
 await animateSeedance({scene,bible,seconds:5,file:"unused",reserveCall:async(p,a)=>{steps.push("reserve");assert.equal(p,"AI Gateway");assert.equal(a,.15);},start:async a=>{steps.push("start");assert.equal(a.model,SEEDANCE_MODEL);assert.equal(a.duration,5);assert.equal(a.aspectRatio,"9:16");assert.match(a.prompt,/banana boy/);return {operation:{id:"fixture"}};},wait:async()=>{steps.push("wait");return "https://example.volces.com/video.mp4";},download:async()=>steps.push("download")});
 assert.deepEqual(steps,["reserve","start","wait","download"]);
 await assert.rejects(()=>animateSeedance({scene,bible,seconds:5,file:"unused",reserveCall:async()=>{throw Error("Monthly budget unavailable");},start:async()=>assert.fail("Must not contact provider")}));
});
test("only trusted provider video links are accepted",()=>{
 assert.equal(trustedClipUrl("https://test.volces.com/video.mp4?signature=fake"),true);
 for(const url of ["http://test.volces.com/video.mp4","https://volces.com.evil.test/video.mp4","https://test.volces.com:888/video.mp4","https://test.volces.com/a.jpg","https://user:pass@test.volces.com/video.mp4"])assert.equal(trustedClipUrl(url),false);
});
test("directed story validates mode, continuity and word count",()=>{
 const a={requestId:"11111111-1111-4111-8111-111111111111",title:"Pilot fixture",visualMode:"seedance",storyBible:bible,scenes:Array.from({length:7},()=>({narration:"El niño mira el pan y luego sale corriendo.",imagePrompt:"The banana boy runs toward the bakery."}))};
 const s=validateDirected(a);assert.equal(s.visualMode,"seedance");assert.equal(s.storyBible,bible);
 assert.throws(()=>validateDirected({...a,storyBible:""}));assert.throws(()=>validateDirected({...a,scenes:a.scenes.slice(0,5)}));
});
