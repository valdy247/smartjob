import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CoreStore} from './store.mjs';
test('persistent queue, cross-connection single claim, recovery after restart, rollback',()=>{
 const dir=mkdtempSync(join(tmpdir(),'vmv-core-'));
 let a,b;
 const file=join(dir,'queue.sqlite'),sha='a'.repeat(64);
 try{
  a=new CoreStore(file);b=new CoreStore(file);
  assert.equal(a.read().state.enabled,false);
  a.dispatch({type:'configure',eventId:'on',enabled:true,engine:'stickman',engineEnabled:true},1000);
  b.dispatch({type:'begin',eventId:'begin',engine:'stickman',videoId:'video1',title:'Pilot',topicKey:'stickman-pilot'},1001);
  a.dispatch({type:'enqueue',eventId:'enqueue',videoId:'video1',taskId:'task1',operation:'track-face',inputSha:sha,maxSeconds:30,overheadSeconds:10,rateMicrosPerHour:3600000,fixedMicros:0},1002);
  assert.equal(a.dispatch({type:'claim',eventId:'claim1',lease:'lease1'},1003).id,'task1');
  assert.equal(b.dispatch({type:'claim',eventId:'claim2',lease:'lease2'},1004),null);
  a.close();a=null;b.close();b=null;
  a=new CoreStore(file);
  assert.equal(a.read().state.active.taskId,'task1');
  a.dispatch({type:'expire',eventId:'expire'},50000);
  assert.equal(a.read().state.hold,'provider-reconciliation-required');
  const snapshot=a.read();
  assert.throws(()=>a.dispatch({type:'settle',eventId:'bad',taskId:'task1',lease:'wrong'},50001));
  assert.deepEqual(a.read(),snapshot);
  a.dispatch({type:'settle',eventId:'settle',taskId:'task1',lease:'lease1',providerStopped:true,actualMicros:35000,billingReceipt:'receipt1',outcome:'ok',outputSha:sha,artifactVerified:true},50002);
  a.dispatch({type:'complete-video',eventId:'complete',videoId:'video1',libraryId:'library1',outputSha:sha,libraryVerified:true},50003);
  assert.equal(a.read().state.videos.video1.state,'ready');
  assert.equal(a.read().state.spentMicros,35000);
 }finally{a?.close();b?.close();rmSync(dir,{recursive:true,force:true});}
});
