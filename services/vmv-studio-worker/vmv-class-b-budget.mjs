// Standard short-context gpt-6.2-sol prices verified 2026-12-14.
// Accounting units are 1/10,000,000 USD; reasoning is part of output.
export const MODEL="gpt-6.2-sol", UNIT=10000000, LIMIT=8000000;
export const CONTAINER_HOLD=600000; // at most two 1GB/20-minute session charges; one sandbox only
const n=(v,label)=>{if(!Number.isSafeInteger(v)||v<0)throw Error("Unconfirmed "+label+" usage");return v};
export function tokenCost(u){
 const i=n(u?.input_tokens,"input"),o=n(u?.output_tokens,"output");
 if(n(u?.total_tokens,"total")!==i+o)throw Error("Usage total mismatch");
 const d=u.input_tokens_details,cache=n(d?.cached_tokens,"cached"),write=n(d?.cache_write_tokens,"cache write");
 if(cache+write>i||i>272000)throw Error("Unsupported token accounting");
 const d2=d?.cache_write_tokens_details;
 let w12=0,w30=0,conservative=false;
 if(write){
  if(!d2){w12=write;conservative=true;}
  else{w12=n(d2.ttl_12h_tokens??0,"12h write");w30=n(d2.ttl_30m_tokens??0,"30m write");if(w12+w30!==write)throw Error("Cache write mismatch");}
 }
 return {units:(i-cache-write)*20+cache+w30*25+w12*50+o*100,input:i,output:o,cached:cache,cacheWrite:write,reasoning:n(u.output_tokens_details?.reasoning_tokens??0,"reasoning"),conservative};
}
export function ledgerSummary(ledger){
 let spent=0,held=0,input=0,output=0,cached=0,reasoning=0,conservative=false;
 for(const r of ledger.calls||[]){
  if(r.cost){spent+=r.cost.units;input+=r.cost.input;output+=r.cost.output;cached+=r.cost.cached;reasoning+=r.cost.reasoning;conservative||=r.cost.conservative;}
  else held+=r.reserveUnits||0;
 }
 const depth=(x,n=0)=>{if(!x||n>(ledger.finalVoice===true?4:3))throw Error("Class B sandbox session limit");if(!x.history?.length)return 1;if(x.history.length!==1||x.history[0]?.deleted!==true||x.history[0]?.sessionPriceUpperUsd!==.03)throw Error("Prior sandbox accounting invalid");return 1+depth(x.history[0],n+1);};
 const container=ledger.container?.reserved?Math.max(CONTAINER_HOLD,300000*depth(ledger.container)):0; // maximum four bounded 1GB sessions
 const limit=ledger.finalVoice===true?8500000:LIMIT;
 return {currency:"USD",budget:limit/UNIT,tokenCostUsd:spent/UNIT,unresolvedTokenReserveUsd:held/UNIT,containerReserveUsd:container/UNIT,remainingConservativeUsd:(limit-spent-held-container)/UNIT,inputTokens:input,outputTokens:output,cachedInputTokens:cached,reasoningTokens:reasoning,requests:(ledger.calls||[]).length,pricingConservative:conservative};
}
export function reserveCall(ledger,count,maxOutput,{tool=false}={}){
 n(count,"counted input");n(maxOutput,"maximum output");
 // For a single hosted-tool call, reserve a second prompt, generated tool code
 // and 20K additional tokens for the bounded tool result. No tool call is retried.
 const bound=tool?2*count+maxOutput+20000:count+512;
 if(bound>80000||maxOutput<16||maxOutput>48000)throw Error("Request exceeds conservative limits");
 const reserveUnits=bound*50+maxOutput*100;
 if(Math.round(ledgerSummary(ledger).remainingConservativeUsd*UNIT)<reserveUnits)throw Error("OpenAI budget would be exceeded; no further request sent");
 return {reserveUnits,inputBound:bound,maxOutput};
}
export function settleCall(rec,data){
 if(!(data?.model===MODEL||typeof data?.model==="string"&&data.model.startsWith(MODEL+"-")))throw Error("Unexpected API model");
 if(data.service_tier!=="default")throw Error("Unexpected API service tier");
 const cost=tokenCost(data.usage);
 rec.cost=cost;rec.status=data.status||"unknown";rec.responseId=data.id||null;rec.model=data.model;rec.usage=data.usage;
 if(cost.units>rec.reserveUnits||cost.input>rec.inputBound||cost.output>rec.maxOutput)throw Error("Provider usage outside reserved bounds; stopped");
 return cost;
}

// Independent Class B ceiling. Reserve the final render before every new design.
export function sceneCap(remaining,unwritten){if(!Number.isFinite(remaining)||!Number.isInteger(unwritten)||unwritten<1)throw Error('Invalid Class B allowance');const cap=Math.min(2500,Math.floor(((remaining-.185)/unwritten-.004)*100000));if(cap<1300)throw Error('Class B budget cannot fund remaining scenes and final render');return cap;}
