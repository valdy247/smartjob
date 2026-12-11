import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import sharp from "sharp";
import {validateDirected,wordsFromAlignment,buildCaptions,motionFilter,renderDirectedMedia,fingerprintDirected,BRIAN_C} from "./directed-render.mjs";
import {requestedScope,canProduce,createMcpBridge} from "./chatgpt-mcp.mjs";
const exec=promisify(execFile);
const input={requestId:"a4a44c70-64d2-45c7-9f40-610f61bd4748",title:"Prueba de narración dirigida",scenes:[
 {narration:"Una hormiga camina sobre el suelo.",imagePrompt:"A small ant walking over the soil.",motion:"push"},
 {narration:"La ciudad se queda sin luces.",imagePrompt:"A quiet city without street lighting.",motion:"pan-right"},
 {narration:"La naturaleza recupera su espacio.",imagePrompt:"Green trees growing around an abandoned street.",motion:"pull"}
]};
const spec=validateDirected(input);
test("bounded, deterministic storyboard and Brian C",()=>{
 assert.equal(spec.voiceId,BRIAN_C);
 assert.equal(fingerprintDirected(spec),fingerprintDirected(validateDirected(input)));
 assert.throws(()=>validateDirected({...input,requestId:"bad"}));
 assert.throws(()=>validateDirected({...input,scenes:[input.scenes[0]]}));
 assert.throws(()=>validateDirected({...input,scenes:input.scenes.map(s=>({...s,motion:"shell"}))}));
 assert.throws(()=>validateDirected({...input,scenes:input.scenes.map(s=>({...s,narration:"Texto {\\c} inválido."}))}));
});
test("new consent, library-only grants cannot produce",()=>{
 assert.equal(requestedScope("vmv:library"),"vmv:library");
 assert.equal(canProduce("vmv:library"),false);
 assert.equal(canProduce(undefined),false);
 assert.equal(requestedScope("vmv:produce vmv:library"),"vmv:library vmv:produce");
 assert.equal(canProduce(requestedScope(undefined)),true);
 assert.equal(requestedScope("vmv:library admin"),null);
 assert.equal(requestedScope("vmv:produce"),null);
});
function alignment(text,seconds){
 const chars=Array.from(text),d=seconds/chars.length;
 return {characters:chars,character_start_times_seconds:chars.map((_,i)=>i*d),character_end_times_seconds:chars.map((_,i)=>(i+1)*d)};
}
test("captions are grounded in exact word timings",()=>{
 const a=alignment(spec.narration,9),words=wordsFromAlignment(a,spec.narration,9);
 assert.equal(words.map(w=>w.word).join(" "),spec.narration);
 assert.throws(()=>wordsFromAlignment(a,spec.narration+" extra",9));
 const ass=buildCaptions(words,9);assert.match(ass,/Dialogue: 0,0:00:00.00/);assert.match(ass,/\\c&H0048DFFF&/);
 assert.throws(()=>motionFilter("bad",3));
});
test("real FFmpeg mount with synthetic offline inputs",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-directed-test-"));
 try{
  const sound=path.join(dir,"fixture.mp3");
  await exec("ffmpeg",["-v","error","-y","-f","lavfi","-i","sine=frequency=440:duration=9:sample_rate=44100","-c:a","libmp3lame",sound]);
  const audio=await readFile(sound),img=await sharp({create:{width:720,height:1280,channels:3,background:"#20445f"}}).jpeg().toBuffer();
  const duration=async file=>Number((await exec("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",file])).stdout);
  let calls=0;
  const out=await renderDirectedMedia(spec,dir,{duration,paidFetch:async(url,opts)=>{
   calls++;assert.match(url,/with-timestamps/);assert.equal(JSON.parse(opts.body).text,spec.narration);
   return {ok:true,json:async()=>({audio_base64:audio.toString("base64"),alignment:alignment(spec.narration,9)})};
  },fluxImage:async()=>img,progress:()=>{},command:async(exe,args)=>{
   const limited=["-filter_threads","1","-filter_complex_threads","1"];
   for(const arg of args){if(arg==="-i")limited.push("-threads","1");limited.push(arg);}
   limited.splice(limited.length-1,0,"-threads","1");
   await exec(exe,limited,{timeout:120000,maxBuffer:1024*1024});
  }});
  assert.equal(calls,1);assert.ok(out.bytes>25000);assert.match(out.sha256,/^[a-f0-9]{64}$/);assert.ok(Math.abs(out.duration-9)<.2);
  const probe=JSON.parse((await exec("ffprobe",["-v","error","-show_streams","-of","json",out.video])).stdout);
  assert.ok(probe.streams.some(s=>s.codec_name==="h264"&&s.width===720&&s.height===1280));
  assert.ok(probe.streams.some(s=>s.codec_name==="aac"&&s.channels===2&&s.sample_rate==="48000"));
 }finally{await rm(dir,{recursive:true,force:true});}
});

test("complete Stickman video with timed narration, no still-image provider, 30 FPS",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-stickman-full-test-"));
 try{
  const spec=validateDirected({...input,visualMode:"stickman",scenes:input.scenes.map((s,i)=>({narration:s.narration,vector:{background:i===0?"soil":i===1?"city":"forest",actors:[{kind:"human",x:250,y:780,toX:450,scale:.9,action:"walk"},{kind:"ant",x:90,y:850,toX:610,scale:.8,action:"carry"}]}}))});
  const sound=path.join(dir,"fixture.mp3");
  await exec("ffmpeg",["-v","error","-y","-f","lavfi","-i","sine=frequency=440:duration=6:sample_rate=44100","-c:a","libmp3lame",sound]);
  const audio=await readFile(sound);
  const duration=async file=>Number((await exec("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",file])).stdout);
  let calls=0;
  const out=await renderDirectedMedia(spec,dir,{duration,paidFetch:async(url,opts)=>{
   calls++;assert.match(url,/with-timestamps/);assert.equal(JSON.parse(opts.body).text,spec.narration);
   return {ok:true,json:async()=>({audio_base64:audio.toString("base64"),alignment:alignment(spec.narration,6)})};
  },fluxImage:async()=>{assert.fail("Stickman must not call image generation");},progress:()=>{},command:async(exe,args)=>{
   const limited=["-filter_threads","1","-filter_complex_threads","1"];
   for(const arg of args){if(arg==="-i")limited.push("-threads","1");limited.push(arg);}
   limited.splice(limited.length-1,0,"-threads","1");
   await exec(exe,limited,{timeout:120000,maxBuffer:1024*1024});
  }});
  assert.equal(calls,1);assert.ok(out.bytes>25000);assert.ok(Math.abs(out.duration-6)<.2);
  const streams=JSON.parse((await exec("ffprobe",["-v","error","-show_streams","-of","json",out.video])).stdout).streams;
  assert.ok(streams.some(s=>s.codec_name==="h264"&&s.width===720&&s.height===1280&&s.r_frame_rate==="30/1"));
  assert.ok(streams.some(s=>s.codec_name==="aac"&&s.channels===2));
 }finally{await rm(dir,{recursive:true,force:true});}
});
