import test from "node:test";
import assert from "node:assert/strict";
import {deleteLibraryVideo} from "./library-delete.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function fixture(state="ready",jobState="ready"){
 const v={id,status:state,media_path:id+".mp4"},j={id,video_id:id,state:jobState},calls=[];
 const db=async(q,method="GET",data)=>{calls.push([q,method,data]);if(q.startsWith("videos?")){if(method==="PATCH"){Object.assign(v,data);return [v]}return [v]}if(q.startsWith("jobs?")){if(method==="PATCH")Object.assign(j,data);return [j]}return []};
 const args={id,confirmed:true,db,removeMedia:async name=>{calls.push(["remove",name])},removeLocal:async()=>{calls.push(["local"])}};
 return {v,j,calls,args};
}
test("requires explicit confirmation and exact UUID",async()=>{const f=fixture();assert.equal((await deleteLibraryVideo({...f.args,confirmed:false})).status,400);assert.equal((await deleteLibraryVideo({...f.args,id:"bad"})).status,400);assert.equal(f.calls.length,0)});
test("removes media before scrubbing; retries are idempotent",async()=>{const f=fixture();assert.equal((await deleteLibraryVideo(f.args)).body.deleted,true);assert.equal(f.v.status,"deleted");assert.equal(f.v.media_path,null);assert.equal(f.v.script,null);assert.equal(f.j.state,"deleted");assert.ok(f.calls.some(c=>c[0]==="remove"&&c[1]===id+".mp4"));const n=f.calls.length;assert.equal((await deleteLibraryVideo(f.args)).status,200);assert.equal(f.calls.length,n+1)});
test("failed storage removal remains retryable",async()=>{const f=fixture();await assert.rejects(deleteLibraryVideo({...f.args,removeMedia:async()=>{throw Error("storage")}}));assert.equal(f.v.status,"deleting");assert.equal(f.j.state,"ready");assert.equal((await deleteLibraryVideo(f.args)).status,200)});
test("active production protected",async()=>{const f=fixture("ready","working");assert.equal((await deleteLibraryVideo(f.args)).status,409);assert.equal(f.v.status,"ready");assert.ok(!f.calls.some(c=>c[0]==="remove"))});
