import test from "node:test";
import assert from "node:assert/strict";
import {validateStoryScene,storyFrame,STORY_MARKER} from "./stickman-story.mjs";
import {validateDirected,renderDirectedMedia} from "./directed-render.mjs";
import sharp from "sharp";
const scene={bg:"bedroom",seconds:5,actors:[{role:"elder",x:320,y:935,pose:"sit",next:"stand",at:.8,mood:"sad",hand:"photo",tear:true}],props:[{kind:"jar",x:530,y:790}],camera:[360,700,1.2],cameraTo:[340,680,1.4]};
test("silent scene rig changes, valid SVG is rasterized at 720x1280",async()=>{const s=validateStoryScene(scene),a=storyFrame(s,0),b=storyFrame(s,4);assert.notEqual(a,b);assert.match(a,/viewBox/);const {info}=await sharp(Buffer.from(b)).raw().toBuffer({resolveWithObject:true});assert.equal(info.width,720);assert.equal(info.height,1280);assert.throws(()=>validateStoryScene({...scene,bg:"<script>"}));});
test("silent mode has exact duration, no speech, valid legacy transport",()=>{const a={requestId:"f44c2be3-a805-432f-b588-23af340d0829",title:"Silent story",visualMode:"stickman",storyBible:STORY_MARKER,scenes:Array.from({length:6},()=>({narration:"Only visual direction",imagePrompt:JSON.stringify(scene)}))};const s=validateDirected(a);assert.equal(s.silent,true);assert.equal(s.voiceId,"silent");assert.equal(s.narration,"");assert.equal(s.scenes.reduce((n,s)=>n+s.story.seconds,0),30);assert.throws(()=>validateDirected({...a,scenes:a.scenes.map(x=>({...x,imagePrompt:'{"bg":"unknown"}'}))}));});
