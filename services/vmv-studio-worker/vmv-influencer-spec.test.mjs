import test from "node:test";
import assert from "node:assert/strict";
import {pilotStory,validatePilotScript} from "./vmv-influencer-spec.mjs";
const good={title:"La sorpresa",dialogue:[{speaker:0,line:"Te compré algo que siempre has querido."},{speaker:1,line:"¿Un viaje a París?"},{speaker:0,line:"No, silencio. Me voy al trabajo."}]};
test("pilot uses neutral stage and exact dialogue",()=>{const s=pilotStory(good);assert.equal(s.key,"influencer");assert.equal(s.seconds,15);assert.equal(s.prop,"none");assert.equal(s.lines[2][1],good.dialogue[2].line);});
test("rejects invalid speakers, markup and overlong scripts",()=>{assert.throws(()=>validatePilotScript({...good,dialogue:good.dialogue.map(d=>({...d,speaker:0}))}));assert.throws(()=>validatePilotScript({...good,dialogue:[...good.dialogue,{speaker:1,line:"<bad>"}]}));assert.throws(()=>validatePilotScript({...good,dialogue:good.dialogue.map(d=>({...d,line:"palabra ".repeat(16)}))}));});
