import test from "node:test";
import assert from "node:assert/strict";
import {MODEL,LIMIT,UNIT,CONTAINER_HOLD,tokenCost,reserveCall,settleCall,ledgerSummary} from "./vmv-openai-budget.mjs";
const usage={input_tokens:10000,output_tokens:20000,total_tokens:30000,input_tokens_details:{cached_tokens:1000,cache_write_tokens:2000,cache_write_tokens_details:{ttl_30m_tokens:1500,ttl_12h_tokens:500}},output_tokens_details:{reasoning_tokens:10000}};
test("rate calculation includes cached, 30m and 12h writes, counts reasoning only once",()=>{
 const c=tokenCost(usage);
 assert.equal(c.units,7000*20+1000+1500*25+500*50+20000*100);
 assert.equal(c.reasoning,10000);
 assert.throws(()=>tokenCost({...usage,total_tokens:1}));
 assert.throws(()=>tokenCost({...usage,input_tokens_details:{cached_tokens:1000}}));
});
test("paid request reserved durably, settled at provider usage; unresolved remains held",()=>{
 const ledger={calls:[],container:{reserved:true}};
 const rec={...reserveCall(ledger,10000,36000),status:"reserved"};ledger.calls.push(rec);
 assert.equal(ledgerSummary(ledger).unresolvedTokenReserveUsd,rec.reserveUnits/UNIT);
 settleCall(rec,{model:MODEL,service_tier:"default",id:"resp_test",status:"completed",usage});
 assert.equal(ledgerSummary(ledger).tokenCostUsd,rec.cost.units/UNIT);
 assert.equal(ledgerSummary(ledger).unresolvedTokenReserveUsd,0);
 assert.equal(ledgerSummary(ledger).containerReserveUsd,CONTAINER_HOLD/UNIT);
 assert.throws(()=>settleCall({...reserveCall(ledger,10000,36000)},{model:"other-model",service_tier:"default",usage}));
});
test("budget blocks further paid requests before submission",()=>{
 const ledger={calls:[{reserveUnits:LIMIT-CONTAINER_HOLD-1000}],container:{reserved:true}};
 assert.throws(()=>reserveCall(ledger,200,100),/budget/);
 assert.throws(()=>reserveCall({calls:[]},100000,100),/limits/);
 assert.throws(()=>reserveCall({calls:[]},1000,49000),/limits/);
 const tool=reserveCall({calls:[]},1000,3500,{tool:true});
 assert.ok(tool.inputBound>20000);
});
