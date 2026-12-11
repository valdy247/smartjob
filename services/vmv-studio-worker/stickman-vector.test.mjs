import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {validateVectorScene,frameSVG,humanPose,antPose,renderVectorClip,DEMO,shotPlan,cameraFrame} from "./stickman-vector.mjs";
import {validateDirected} from "./directed-render.mjs";
const exec=promisify(execFile);
test("Stickman limbs and ant legs change independently, with fixed camera and fixed positions",()=>{
 assert.notDeepEqual(humanPose(0,"walk").legs,humanPose(.15,"walk").legs);
 assert.notDeepEqual(humanPose(0,"wave").arms,humanPose(.13,"wave").arms);
 assert.notDeepEqual(antPose(0),antPose(.13));
 const scene=validateVectorScene({background:"plain",actors:[{kind:"human",action:"wave",x:360,y:820}]});
 assert.notEqual(frameSVG(scene,0,2),frameSVG(scene,.15,2));
 assert.match(frameSVG(scene,0,2),/translate\(360 820\)/);
 assert.match(frameSVG(scene,.15,2),/translate\(360 820\)/);
});
test("Explicit Stickman mode accepts vector scenes without image prompts, rejects unknown objects",()=>{
 const base={requestId:"a4a44c70-64d2-45c7-9f40-610f61bd4748",title:"Prueba Stickman",visualMode:"stickman",scenes:Array.from({length:3},()=>({narration:"Un personaje camina y mueve los brazos.",vector:DEMO}))};
 assert.equal(validateDirected(base).visualMode,"stickman");
 assert.throws(()=>validateDirected({...base,scenes:base.scenes.map(s=>({...s,vector:{background:"city",actors:[{kind:"svg-injection",x:0,y:0}]}}))}));
});
test("Real fixed-camera vector render produces moving 720x1280 H.264 frames at 30 fps",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-vector-test-"));
 try{
  const output=path.join(dir,"demo.mp4");
  const info=await renderVectorClip({background:"plain",actors:[{kind:"human",action:"wave",x:360,y:800},{kind:"ant",action:"walk",x:360,y:930}]},1,output);
  assert.equal(info.frames,30);
  const v=JSON.parse((await exec("ffprobe",["-v","error","-show_streams","-of","json",output])).stdout).streams[0];
  assert.equal(v.codec_name,"h264");assert.equal(v.width,720);assert.equal(v.height,1280);assert.equal(v.r_frame_rate,"30/1");
  const hashes=(await exec("ffmpeg",["-v","error","-i",output,"-f","framemd5","-"])).stdout.split("\n").filter(l=>/^\d+,/.test(l)).map(l=>l.split(",").at(-1).trim());
  assert.equal(hashes.length,30);assert.ok(new Set(hashes).size>15,"fixed camera should still show independently moving actors");
 }finally{await rm(dir,{recursive:true,force:true});}
});

test("legacy client uses explicit vector transport, never silently falls back to illustrations",()=>{
 const vector={background:"plain",actors:[{kind:"human",action:"walk",x:150,y:800,toX:500}]};
 const base={requestId:"a4a44c70-64d2-45c7-9f40-610f61bd4748",title:"Prueba Stickman",scenes:Array.from({length:3},()=>({narration:"El personaje camina por la calle.",imagePrompt:"VMV-STICKMAN-V1:"+JSON.stringify(vector),motion:"still"}))};
 const spec=validateDirected(base);
 assert.equal(spec.visualMode,"stickman");
 assert.deepEqual(spec.scenes[0].vector,validateVectorScene(vector));
 assert.throws(()=>validateDirected({...base,visualMode:"illustration"}));
 assert.throws(()=>validateDirected({...base,scenes:[base.scenes[0],{...base.scenes[1],imagePrompt:"una imagen normal"},base.scenes[2]]}));
 assert.throws(()=>validateDirected({...base,scenes:base.scenes.map(s=>({...s,imagePrompt:"VMV-STICKMAN-V1:invalid"}))}));
});

test("dynamic shot cadence changes composition every 2.8 seconds or less",()=>{
 const scene=validateVectorScene({background:"forest",pace:"dynamic",shots:[0,1,-1],actors:[{kind:"human",action:"walk",then:"react",changeAt:.5,x:170,y:800,toX:250},{kind:"ant",action:"carry",x:550,y:650,toX:420,scale:1.5}]});
 const plan=shotPlan(scene,8);assert.equal(plan.length,3);
 assert.ok(plan.every(s=>s.end-s.start<=2.8));
 assert.deepEqual(plan.map(s=>s.focus),[0,1,-1]);
 assert.notDeepEqual(cameraFrame(scene,2.6,8),cameraFrame(scene,2.7,8));
 assert.notDeepEqual(cameraFrame(scene,3,8),cameraFrame(scene,6,8));
 assert.notDeepEqual(humanPose(.2,"react"),humanPose(.2,"walk"));
 assert.match(frameSVG(scene,5,8),/rx="9" ry="12"/);
 assert.deepEqual(cameraFrame({...scene,pace:"fixed"},4,8),[0,0,720,1280]);
 assert.throws(()=>validateVectorScene({...scene,shots:[9]}));
});
test("dynamic shots are encoded as a real animated clip with correct frame count",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-dynamic-test-"));
 try{
  const output=path.join(dir,"demo.mp4");
  await renderVectorClip({background:"soil",pace:"dynamic",shots:[0,1],actors:[{kind:"ant",action:"carry",x:100,y:530,toX:600},{kind:"human",action:"point",then:"react",x:560,y:320,scale:.7},{kind:"bug",action:"walk",x:200,y:700,toX:400}]},3,output);
  const v=JSON.parse((await exec("ffprobe",["-v","error","-show_streams","-of","json",output])).stdout).streams[0];
  assert.equal(v.nb_frames,"90");assert.equal(v.r_frame_rate,"30/1");
 }finally{await rm(dir,{recursive:true,force:true});}
});
