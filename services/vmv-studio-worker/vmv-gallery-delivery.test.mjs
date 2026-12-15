import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,readFile,readdir,rename} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {stageDelivery,completeDelivery,drainGalleryDeliveries,deliverySpool} from "./vmv-gallery-delivery.mjs";
const digest=b=>createHash("sha256").update(b).digest("hex");
async function fixture(t,cartoon=false){
 const root=await mkdtemp(path.join(tmpdir(),"vmv-delivery-test-"));t.after(()=>rm(root,{recursive:true,force:true}));
 const bytes=Buffer.alloc(12000,17),id=randomUUID(),hash=digest(bytes);
 const table=cartoon?"cartoon_night_jobs":"overnight_queue_v1";
 const target=cartoon?{table,batchId:"batch-1",jobId:"job-1",attempt:1,ready:{state:"ready",error:null}}:{table,jobId:"job-1",attempt:1,ready:{state:"review",failure:null,progress:{phase:"ready"}}};
 const job=cartoon?{batch_id:"batch-1",job_id:"job-1",render_attempts:1,final_sha:hash,video_id:id,state:"rendering"}:{id:"job-1",attempts:1,state:"working"};
 const rpc={p_id:id,p_sha:hash,p_topic:"Private test",p_caption:"Test only",p_metadata:{readyForMuse:false,duration:5,sceneCount:6},p_download_key:randomUUID()+randomUUID()};
 const store=new Map(),videos=new Map(),outbox=new Map(),fault={upload:false,uploadLost:false,registerLost:false,updateLost:false,downloads:false},calls={upload:0,rpc:0,updates:0};
 function query(name){
  let patch=null,filters=[];
  const objects=()=>name==="videos"?[...videos.values()]:[job];
  const q={select(){return q},is(k,v){filters.push(o=>o[k]===v);return q},async upsert(p){if(name!=="production_email_outbox")throw Error("unexpected upsert");outbox.set(p.event_key,p);return {error:null}},eq(k,v){filters.push(o=>o[k]===v);return q},in(k,v){filters.push(o=>v.includes(o[k]));return q},or(){filters.push(o=>o.state==="working"||o.state==="failed"&&o.failure==="delivery_pending:"+id);return q},update(p){patch=p;return q},
   async maybeSingle(){return {data:objects().find(o=>filters.every(f=>f(o)))??null,error:null}},
   then(resolve,reject){return Promise.resolve().then(()=>{const a=objects().filter(o=>filters.every(f=>f(o)));if(patch){calls.updates++;for(const o of a)Object.assign(o,patch);if(fault.updateLost){fault.updateLost=false;throw Error("update response lost");}}return {data:a,error:null};}).then(resolve,reject)}
  };return q;
 }
 const sb={storage:{from(){return {async upload(key,data,options){calls.upload++;assert.equal(options.upsert,false);if(fault.upload)return {error:{message:"offline"}};if(store.has(key))return {error:{message:"exists"}};store.set(key,Buffer.from(data));if(fault.uploadLost){fault.uploadLost=false;throw Error("upload response lost")}return {error:null};},async download(key){if(fault.downloads||!store.has(key))return {error:{message:"unavailable"}};return {error:null,data:new Blob([store.get(key)])};}}}},from:query,async rpc(name,args){assert.equal(name,"register_chat_video");calls.rpc++;const existing=[...videos.values()].find(v=>v.metadata.sha256===args.p_sha);if(existing)return {data:{id:existing.id,duplicate:true}};const v={id:args.p_id,status:"ready",media_path:args.p_id+".mp4",metadata:{...args.p_metadata,sha256:args.p_sha}};videos.set(v.id,v);if(fault.registerLost){fault.registerLost=false;throw Error("registration response lost")}return {data:{id:v.id,duplicate:false}}}};
 const manifest=await stageDelivery(root,bytes,rpc,target);
 return {root,bytes,id,hash,job,sb,store,videos,outbox,fault,calls,manifest};
}
test("storage outage retains original bytes; next run registers once",async t=>{
 const x=await fixture(t);x.fault.upload=true;
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/readback_unavailable/);
 assert.equal(x.videos.size,0);assert.deepEqual(await readFile(path.join(x.root,x.id,"final.mp4")),x.bytes);
 x.job.state="failed";x.job.failure="delivery_pending:"+x.id;x.fault.upload=false;
 await drainGalleryDeliveries(x.sb,x.root);assert.equal(x.job.state,"review");assert.equal(x.job.video_id,x.id);assert.equal(x.calls.rpc,1);assert.deepEqual(await readdir(x.root),[]);
});
test("upload accepted but response lost: readback reconciles",async t=>{
 const x=await fixture(t);x.fault.uploadLost=true;assert.equal(await completeDelivery(x.sb,x.root,x.manifest),x.id);assert.equal(x.calls.upload,1);assert.equal(x.videos.size,1);assert.equal(x.job.state,"review");
});
test("registration accepted but response lost: same MP4 and no duplicate row",async t=>{
 const x=await fixture(t);x.fault.registerLost=true;
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/registration response lost/);
 assert.equal(x.videos.size,1);assert.equal(x.job.state,"working");
 await drainGalleryDeliveries(x.sb,x.root);assert.equal(x.videos.size,1);assert.equal(x.calls.rpc,1);assert.equal(x.calls.upload,1);assert.equal(x.job.state,"review");
});
test("job receipt write accepted but response lost: recover without registration",async t=>{
 const x=await fixture(t);x.fault.updateLost=true;
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/update response lost/);
 assert.equal(x.job.state,"review");await drainGalleryDeliveries(x.sb,x.root);assert.equal(x.calls.rpc,1);assert.deepEqual(await readdir(x.root),[]);
});
test("corrupt object refuses registration and never overwrites",async t=>{
 const x=await fixture(t);x.store.set(x.id+".mp4",Buffer.alloc(x.bytes.length,99));
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/storage_hash_mismatch/);
 assert.equal(x.calls.upload,0);assert.equal(x.calls.rpc,0);assert.deepEqual(await readFile(path.join(x.root,x.id,"final.mp4")),x.bytes);
});
test("new attempt cannot be overwritten by an old delivery",async t=>{
 const x=await fixture(t);x.job.attempts=2;
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/superseded/);
 assert.equal(x.calls.upload,0);assert.equal(x.calls.rpc,0);assert.equal((await readdir(x.root)).length,1);
});
test("crash between durable staging and rename is recoverable",async t=>{
 const x=await fixture(t);await rename(path.join(x.root,x.id),path.join(x.root,x.id+".staging"));
 await drainGalleryDeliveries(x.sb,x.root);assert.equal(x.job.state,"review");assert.deepEqual(await readdir(x.root),[]);
});
test("Cartoon Lab reserved final retries storage without rerender",async t=>{
 const x=await fixture(t,true);x.fault.upload=true;
 await assert.rejects(completeDelivery(x.sb,x.root,x.manifest),/readback_unavailable/);
 x.job.state="blocked";x.job.error="delivery_pending:"+x.id;x.fault.upload=false;
 await drainGalleryDeliveries(x.sb,x.root);assert.equal(x.job.state,"ready");assert.equal(x.job.render_attempts,1);assert.equal(x.calls.rpc,1);
});
test("missing persistent mount fails closed",async t=>{
 const x=await fixture(t);await assert.rejects(deliverySpool({root:x.root,mount:"/nonexistent-vmv-mount"}),/persistent_delivery_mount_required/);
});

test("Cartoon checkpoint precedes DB reservation, then queues one completion email",async t=>{
 const x=await fixture(t,true);x.job.final_sha=null;x.job.video_id=null;x.job.state="blocked";
 assert.equal(await completeDelivery(x.sb,x.root,x.manifest),x.id);assert.equal(x.job.final_sha,x.hash);assert.equal(x.job.state,"ready");
 assert.equal(x.outbox.size,1);assert.equal([...x.outbox.values()][0].outcome,"review");
});
