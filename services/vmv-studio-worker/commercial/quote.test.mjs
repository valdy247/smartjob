import test from "node:test";import assert from "node:assert/strict";
import {issueQuote,verifyQuote} from "./quote.mjs";
import {supportedStyles} from "./contract.mjs";
const key="test-only-key-32-bytes-long-never-deploy";
const capability={...supportedStyles[0],available:true};
const draft={engine:capability.engine,title:"Una historia",script:"Dirección de escena",duration:30,format:"9:16",voice:"silent",language:"es"};
test("quote binds exact script, cost and account",()=>{const q=issueQuote({userId:"a",draft,capability,credits:3,key,now:1});const v=verifyQuote({token:q.token,userId:"a",key,now:2});assert.equal(v.credits,3);assert.deepEqual(v.spec,draft);assert.throws(()=>verifyQuote({token:q.token,userId:"b",key,now:2}));assert.throws(()=>verifyQuote({token:q.token,userId:"a",key,now:600002}));assert.throws(()=>verifyQuote({token:q.token+"x",userId:"a",key,now:2}));});
