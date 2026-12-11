import test from "node:test";
import assert from "node:assert/strict";
import {Readable} from "node:stream";
import {readFacebookInsights} from "./facebook-insights.mjs";
import {canInsights,requestedScope,createMcpBridge} from "./chatgpt-mcp.mjs";
const env={FACEBOOK_PAGE_ACCESS_TOKEN:"test-token",FACEBOOK_PAGE_ID:"123",FACEBOOK_API_VERSION:"v27.0"};
test("only GET requests; missing metrics remain unknown and pagination is reported",async()=>{
 const calls=[];
 const result=await readFacebookInsights({limit:2},{env,fetcher:async(u,o)=>{
  calls.push(u.pathname);assert.equal(o.method,"GET");assert.equal(u.hostname,"graph.facebook.com");
  assert.equal(o.headers.Authorization,"Bearer test-token");assert.equal(u.searchParams.has("access_token"),false);
  if(u.pathname.endsWith("/123"))return {ok:true,json:async()=>({id:"123",name:"Test"})};
  if(u.pathname.endsWith("/video_reels"))return {ok:true,json:async()=>({data:[{id:"456"},{id:"789"}],paging:{next:"not returned"}})};
  if(u.pathname.endsWith("/456/video_insights"))return {ok:true,json:async()=>({data:[{name:"views",values:[{value:0}]}]})};
  return {ok:false,status:403,json:async()=>({error:{code:200}})};
 }});
 assert.equal(calls.length,4);assert.equal(result.hasMore,true);assert.equal(result.reels[0].metrics.views,0);
 assert.equal(result.reels[1].metrics,null);assert.equal(result.reels[1].metricStatus,"unavailable");
 assert.deepEqual(result.coverage,{listed:2,withMetrics:1});assert.equal(JSON.stringify(result).includes("test-token"),false);
});
test("analytics scope is explicit, not part of old or default grants",()=>{
 assert.equal(canInsights("vmv:library vmv:produce vmv:queue-draft"),false);
 assert.equal(canInsights(requestedScope()),false);
 assert.equal(canInsights(requestedScope("vmv:library vmv:facebook-insights")),true);
 assert.equal(requestedScope("vmv:facebook-insights"),null);
});
test("connector refuses old grants and returns metrics only after explicit analytics authorization",async()=>{
 const old=process.env.VMV_VIRAL_SECRET;process.env.VMV_VIRAL_SECRET="x".repeat(40);
 try{
  let scope="vmv:library vmv:produce vmv:queue-draft",reads=0;
  const ctx={db:async()=>[{payload:{aud:"https://smartjob-sfv5.onrender.com/mcp",scope}}],readFacebookInsights:async({limit})=>{reads++;return {limit,reels:[]};}};
  const run=async()=>{const req=Readable.from([Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"vmv_facebook_insights",arguments:{limit:5}}}))]);req.url="/mcp";req.method="POST";req.headers={authorization:"Bearer "+"a".repeat(43)};let output;const res={writeHead(){},end(s){output=JSON.parse(s);}};await createMcpBridge(ctx)(req,res);return output.result;};
  assert.equal((await run()).isError,true);assert.equal(reads,0);
  scope+=" vmv:facebook-insights";assert.equal((await run()).structuredContent.limit,5);assert.equal(reads,1);
 }finally{if(old===undefined)delete process.env.VMV_VIRAL_SECRET;else process.env.VMV_VIRAL_SECRET=old;}
});
