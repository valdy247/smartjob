import test from "node:test";
import assert from "node:assert/strict";
import {IDLE,measure,comparisonSvg,validateMotion} from "./vmv-engine-motion-lab.mjs";
const good={name:"Jump",frames:[[0,0,0],[.15,-25,0],[.3,0,0],[.5,55,65],[.65,0,0],[.8,-25,0],[1,0,0]].map(([t,lift,foot])=>({t,lift,foot,spread:20,arm:20,lean:0}))};
test("new motion passes reach and flight gates",()=>{assert.equal(measure(good).pass,true);assert.equal(measure(IDLE).pass,false);assert.match(comparisonSvg(good,.5),/PROTOTIPO IA/);assert.doesNotMatch(comparisonSvg(good,.5),/NaN|Infinity/);});
test("reject impossible geometry and invalid keyframes",()=>{const bad=structuredClone(good);bad.frames[3].lift=100;bad.frames[3].foot=0;assert.equal(measure(bad).pass,false);bad.frames[3].arm=Infinity;assert.throws(()=>validateMotion(bad));});
