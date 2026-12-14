// Submit exactly once, checkpoint the ID before polling, and retry only read operations.
export async function backgroundResponse({submit,retrieve,cancel,checkpoint,record,deadlineMs=1800000,shouldStop=()=>false,sleep=ms=>new Promise(r=>setTimeout(r,ms)),now=Date.now}){
 const active=d=>d?.status==="queued"||d?.status==="in_progress";
 const valid=id=>typeof id==="string"&&/^resp_[A-Za-z0-9_-]+$/.test(id);
 const first=await submit();
 let d=first.data;
 if(!valid(d?.id))throw Error("OpenAI submission returned no response ID; reservation retained");
 const id=d.id;record.responseId=id;record.requestId=first.requestId||null;record.status=d.status||"unknown";await checkpoint();
 const until=now()+deadlineMs;
 let failures=0;
 while(active(d)){
  if(shouldStop()||now()>=until){
   record.cancelRequested=true;await checkpoint();
   d=await cancel(id);
   if(d?.id!==id)throw Error("Cancellation ID mismatch");
   record.status=d.status||"unknown";await checkpoint();
   if(active(d))throw Error("OpenAI cancellation not confirmed; reservation retained");
   break;
  }
  await sleep(5000);
  try{
   const next=await retrieve(id);
   if(next?.id!==id)throw Error("Response ID mismatch");
   d=next;failures=0;
  }catch(e){
   record.lastPollError=String(e.message).slice(0,180);await checkpoint();
   if(++failures>=6)throw Error("OpenAI polling interrupted; response ID retained for recovery");
   continue;
  }
  record.status=d.status||"unknown";record.lastPollAt=new Date(now()).toISOString();delete record.lastPollError;await checkpoint();
 }
 return d;
}
