import test from "node:test";
import assert from "node:assert/strict";
import {scenePrompt,combineScenes,sceneOutputCap,repairIndices} from "./vmv-scene-program.mjs";
test("independent scene sources assembled without executing model code in node",()=>{
 const a='def frame(i,t):\n    return "first"';
 const b='def frame(i,t):\n    return "second"';
 const s=combineScenes([a,b]);
 assert.ok(s.includes(Buffer.from(a).toString("base64")));
 assert.ok(s.includes(Buffer.from(b).toString("base64")));
 assert.ok(s.includes("_modules[i](0,t)"));
 assert.throws(()=>combineScenes([a,null]));
});
test("no cumulative token cap; budget reserves final render",()=>{
 assert.equal(sceneOutputCap(1.147654,19),16000);
 assert.ok(Math.abs(sceneOutputCap(.325,1)-4000)<=1);
 assert.throws(()=>sceneOutputCap(.29,1));
});
test("each prompt identifies only one exact narration beat",()=>{
 const t={exact:"A B",shots:[{duration:4,narration:"A"},{duration:5,narration:"B"}]};
 assert.ok(scenePrompt(t,1).includes("Scene 2/2"));
 assert.ok(scenePrompt(t,1).includes("exact beat: B"));
 assert.deepEqual(repairIndices({pass:false,sceneScores:[86,12,60,90]},4),[1,2]);
});
