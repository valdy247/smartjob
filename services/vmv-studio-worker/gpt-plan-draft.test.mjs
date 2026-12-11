import test from "node:test";
import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {createDraftQueue,draft,draftTime,sortDrafts} from "./gpt-plan-draft.mjs";
import {requestedScope,canProduce,canDraft,createMcpBridge} from "./chatgpt-mcp.mjs";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222",c="33333333-3333-4333-8333-333333333333";
const now=()=>Date.parse("2026-12-10T14:00:00Z");
function mock(){
 const rows=[a,b,c].map((id,i)=>({id,topic:"Video "+i,created_at:new Date(now()+i*1000).toISOString(),media_path:id+".mp4",metadata:{source:"chatgpt",approved:true,duration:80,sha256:"fixture"}}));
 let writes=0;
 const db=async(q,method="GET",data)=>{
  if(q.startsWith("publications?")){assert.equal(method,"GET");return [{video_id:c,state:"accepted",scheduled_at:"2026-12-11T14:00:00Z"}];}
  assert.ok(q.startsWith("videos?"));
  const id=q.match(/videos\?id=eq\.([a-f0-9-]+)/)?.[1],found=rows.filter(v=>!id||v.id===id);
  if(method==="PATCH"){assert.equal(found.length,1);assert.ok(q.includes("metadata=eq."));found[0].metadata=data.metadata;writes++;}
  else assert.equal(method,"GET");
  return structuredClone(found);
 };
 return {rows,manage:createDraftQueue({db,page:()=>"fixture",now}),writes:()=>writes};
}
test("draft scope is opt-in; prior production grants do not gain it",()=>{
 assert.equal(canDraft(requestedScope()),false);
 assert.equal(canDraft("vmv:library vmv:produce"),false);
 assert.equal(requestedScope("vmv:queue-draft vmv:library"),"vmv:library vmv:queue-draft");
 assert.equal(canDraft("vmv:library vmv:queue-draft"),true);
 assert.equal(canProduce("vmv:library vmv:queue-draft"),false);
 assert.equal(canProduce("vmv:library vmv:produce vmv:queue-draft"),true);
 assert.equal(requestedScope("vmv:queue-draft"),null);
});
test("draft queue prioritizes, excludes, restores and preserves unrelated metadata",async()=>{
 const m=mock();
 assert.deepEqual((await m.manage("list")).drafts.map(x=>x.videoId),[a,b]);
 const r=await m.manage("prioritize",{id:b});assert.equal(r.verified,true);assert.equal(r.scheduled,false);assert.equal(r.published,false);
 assert.deepEqual((await m.manage("list")).drafts.map(x=>x.videoId),[b,a]);
 const writes=m.writes();await m.manage("prioritize",{id:b});assert.equal(m.writes(),writes);
 await m.manage("remove",{id:b});assert.deepEqual((await m.manage("list")).drafts.map(x=>x.videoId),[a]);
 await m.manage("add",{id:b});assert.deepEqual((await m.manage("list")).drafts.map(x=>x.videoId),[a,b]);
 assert.equal(m.rows[1].metadata.sha256,"fixture");
 await assert.rejects(m.manage("prioritize",{id:c}),/registro de publicación/);
 assert.equal((await m.manage("list")).publications.length,1);
});
test("proposed time is not a publication and cannot silently move existing posts",async()=>{
 const m=mock();const r=await m.manage("propose",{id:b,when:"2026-12-11T20:00:00-05:00"});
 assert.equal(r.requestedAt,"2026-12-12T01:00:00.000Z");assert.equal(r.scheduled,false);
 assert.throws(()=>draftTime("2026-12-10T15:00:00Z",now()));
 assert.throws(()=>draftTime("2026-12-10T14:00:00Z",now()));
 await assert.rejects(m.manage("remove",{id:c}),/registro de publicación/);
});
test("existing OAuth sessions cannot modify drafts without specific scope",async()=>{
 const old=process.env.VMV_VIRAL_SECRET;process.env.VMV_VIRAL_SECRET="x".repeat(40);
 try{
  let scope="vmv:library vmv:produce",calls=0;
  const ctx={db:async()=>[{payload:{aud:"https://smartjob-sfv5.onrender.com/mcp",scope}}],manageDraft:async(action,args)=>{calls++;assert.equal(action,"prioritize");assert.equal(args.id,b);return {verified:true,scheduled:false};}};
  const run=async()=>{const req=Readable.from([Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"vmv_prioritize_plan_draft",arguments:{id:b}}}))]);req.url="/mcp";req.method="POST";req.headers={authorization:"Bearer "+"a".repeat(43)};let output;const res={writeHead(){},end(s){output=JSON.parse(s);}};await createMcpBridge(ctx)(req,res);return output.result;};
  assert.equal((await run()).isError,true);assert.equal(calls,0);
  scope="vmv:library vmv:produce vmv:queue-draft";assert.equal((await run()).structuredContent.verified,true);assert.equal(calls,1);
 }finally{if(old===undefined)delete process.env.VMV_VIRAL_SECRET;else process.env.VMV_VIRAL_SECRET=old;}
});
