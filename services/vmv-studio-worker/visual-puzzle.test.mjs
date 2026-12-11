import test from "node:test";
import assert from "node:assert/strict";
import {parsePuzzle,puzzleTiming,renderPuzzleClips,cartoonClock} from "./visual-puzzle.mjs";
import {mkdtemp,rm,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import sharp from "sharp";
const exec=promisify(execFile);
const scenes=["phone","usb","earbuds"].flatMap(kind=>[{imagePrompt:"VMV-PUZZLE-V1:"+kind+":Historic scene"},{imagePrompt:"VMV-PUZZLE-V1:reveal:"+kind}]);
test("three rounds and exact five-second countdown; preserve aligned audio",()=>{
 const rounds=parsePuzzle({scenes});
 assert.match(cartoonClock(0),/>5<\/text>/);assert.match(cartoonClock(119),/>1<\/text>/);assert.notEqual(cartoonClock(0),cartoonClock(1));
 assert.equal(rounds.length,3);
 assert.throws(()=>parsePuzzle({scenes:scenes.slice(0,4)}));
 assert.equal(parsePuzzle({scenes:[{imagePrompt:"normal"}]}),null);
 const segments=Array.from({length:6},(_,i)=>({start:i*3,end:(i+1)*3,index:i}));
 const out=puzzleTiming(segments,[{word:"test",start:3,end:3.5}]);
 assert.equal(out.total,33);assert.equal(out.spans[0].seconds,8);assert.equal(out.words[0].start,8);
});
test("real FFmpeg puzzle countdown and answer share generated image",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"vmv-puzzle-test-"));
 try{
  const audio=path.join(dir,"voice.wav");
  await exec("ffmpeg",["-v","error","-y","-f","lavfi","-i","sine=frequency=400:duration=18",audio]);
  const img=await sharp({create:{width:720,height:1280,channels:3,background:"#a28364"}}).jpeg().toBuffer();
  const segments=Array.from({length:6},(_,i)=>({start:i*3,end:(i+1)*3,index:i}));
  let calls=0;
  const out=await renderPuzzleClips({rounds:parsePuzzle({scenes}),segments,words:[],audio,dir,deps:{progress:()=>{},fluxImage:async()=>{calls++;return img;},command:async(exe,args)=>{const limited=["-filter_threads","1","-filter_complex_threads","1"];for(const arg of args){if(arg==="-i")limited.push("-threads","1");limited.push(arg);}limited.splice(limited.length-1,0,"-threads","1");await exec(exe,limited,{timeout:120000,maxBuffer:1024*1024});}}});
  assert.equal(calls,3);assert.equal(out.clips.length,6);assert.equal(out.total,33);
  for(let i=0;i<6;i++){const {stdout}=await exec("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",out.clips[i]]);assert.ok(Math.abs(Number(stdout)-(i%2===0?8:3))<.1);}
  const {stdout}=await exec("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",out.audio]);assert.ok(Math.abs(Number(stdout)-33)<.1);
 }finally{await rm(dir,{recursive:true,force:true});}
});
