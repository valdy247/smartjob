import test from "node:test";
import assert from "node:assert/strict";
import {backgroundResponse} from "./vmv-background-response.mjs";
test("one paid submission, recoverable ID before any polling, transient GET failures retry only GET",async()=>{
 let posts=0,gets=0,checkpoints=[],clock=0;const record={};const id="resp_test_001";
 const d=await backgroundResponse({submit:async()=>{posts++;return {data:{id,status:"queued"},requestId:"req_1"}},retrieve:async()=>{gets++;assert.equal(record.responseId,id);if(gets===1)throw Error("network");return {id,status:gets===2?"in_progress":"completed",usage:{output_tokens:4}}},cancel:async()=>{throw Error("Unexpected cancel")},checkpoint:async()=>checkpoints.push({...record}),record,now:()=>clock,sleep:async ms=>{clock+=ms}});
 assert.equal(posts,1);assert.equal(gets,3);assert.equal(d.status,"completed");assert.equal(checkpoints[0].responseId,id);assert.equal(checkpoints.at(-1).status,"completed");
});
test("deadline cancels existing ID rather than creating a replacement request",async()=>{
 let clock=0,posts=0,cancels=0;const record={};const id="resp_test_002";
 const d=await backgroundResponse({submit:async()=>{posts++;return {data:{id,status:"queued"}}},retrieve:async()=>({id,status:"in_progress"}),cancel:async got=>{assert.equal(got,id);cancels++;return {id,status:"cancelled",usage:{output_tokens:10}}},checkpoint:async()=>{},record,deadlineMs:5000,now:()=>clock,sleep:async ms=>{clock+=ms}});
 assert.equal(posts,1);assert.equal(cancels,1);assert.equal(d.status,"cancelled");assert.equal(record.cancelRequested,true);
});
test("unconfirmed submission is never automatically repeated",async()=>{
 let posts=0;await assert.rejects(backgroundResponse({submit:async()=>{posts++;throw Error("timeout")},retrieve:async()=>{throw Error("Unexpected poll")},checkpoint:async()=>{},record:{}}),/timeout/);assert.equal(posts,1);
});
