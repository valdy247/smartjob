import test from "node:test";import assert from "node:assert/strict";
import {validateDraft,supportedStyles,accountResult} from "./contract.mjs";
const cap={...supportedStyles[0],available:true};
const spec={engine:cap.engine,title:"Historia",script:"Una historia visual",duration:30,format:"9:16",voice:"silent",language:"es"};
test("only verified capabilities are selectable",()=>{assert.deepEqual(validateDraft(spec,cap),spec);assert.throws(()=>validateDraft(spec,supportedStyles[0]),/unsupported_engine/);for(const patch of [{voice:"female"},{format:"16:9"},{duration:45},{language:"en"},{user_id:"other"}])assert.throws(()=>validateDraft({...spec,...patch},cap));});
test("inactive paid account falls back to free",()=>{assert.deepEqual(accountResult({enabled:true,plan:"paid",subscription_state:"active",paid_until:"2020-01-01",credit_balance:100},0),{status:"connected",plan:"free",credits:0,freeRemaining:0,canGenerate:false});});
test("no credits or quota cannot generate",()=>{assert.equal(accountResult({enabled:true,plan:"paid",subscription_state:"active",paid_until:"2099-01-01",credit_balance:0},0).canGenerate,false);});
test("owner identity is never accepted from draft",()=>assert.throws(()=>validateDraft({...spec,user_id:"other"},cap)));
