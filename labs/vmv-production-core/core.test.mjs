import {initial,transition,ENGINES,OPERATIONS} from './core.mjs';
function check(ok,msg){if(!ok)throw new Error(msg);}
function testCore(){
 let n=0,now=1000,s=initial(),passed=[];
 const run=(type,p={})=>{const r=transition(s,{type,eventId:"e"+(++n),...p},now);s=r.state;return r.result;};
 const eq=(a,b)=>check(JSON.stringify(a)===JSON.stringify(b),`expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
 const reject=(f)=>{let caught=false;try{f()}catch{caught=true}check(caught,"expected rejection");};
 const pass=(name,f)=>{f();passed.push(name)};
 const h="a".repeat(64),h2="b".repeat(64);
 const task=(videoId,taskId)=>({videoId,taskId,operation:"track-face",inputSha:h,maxSeconds:120,overheadSeconds:60,rateMicrosPerHour:3600000,fixedMicros:10000});
 pass("disabled by default",()=>{eq(run("claim",{lease:"lease0"}),null);reject(()=>run("begin",{engine:"stickman",videoId:"v1",title:"One",topicKey:"topic-one"}));});
 pass("budget hard admission ceiling",()=>{reject(()=>run("configure",{limitMicros:10000001}));run("configure",{enabled:true,engine:"stickman",engineEnabled:true});run("configure",{engine:"class-a",engineEnabled:true});});
 pass("one unfinished video per engine; unique topics",()=>{run("begin",{engine:"stickman",videoId:"v1",title:"One",topicKey:"topic-one"});reject(()=>run("begin",{engine:"stickman",videoId:"v2",title:"Two",topicKey:"topic-two"}));reject(()=>run("begin",{engine:"class-a",videoId:"v2",title:"One",topicKey:"topic-one"}));run("begin",{engine:"class-a",videoId:"v2",title:"Two",topicKey:"topic-two"});});
 pass("enqueue ready stage only; one open stage",()=>{eq(run("enqueue",task("v1","t1")).reserveMicros,190000);reject(()=>run("enqueue",task("v1","t1b")));run("enqueue",task("v2","t2"));});
 pass("one GPU lease, no unverified publication",()=>{eq(run("claim",{lease:"lease1"}).id,"t1");eq(run("claim",{lease:"lease2"}),null);reject(()=>run("complete-video",{videoId:"v1",libraryId:"lib1",outputSha:h2,libraryVerified:true}));});
 pass("reserve cannot be reduced below obligation",()=>{reject(()=>run("configure",{limitMicros:189999}));});
 pass("provider reference and shutdown proof",()=>{run("provider-started",{taskId:"t1",lease:"lease1",providerRef:"pod1"});reject(()=>run("settle",{taskId:"t1",lease:"lease1",actualMicros:100000,billingReceipt:"bill1",outcome:"ok",outputSha:h2,artifactVerified:true}));});
 pass("expired lease freezes queue; reconcile only",()=>{now+=181000;eq(run("expire").taskId,"t1");eq(s.hold,"provider-reconciliation-required");eq(run("claim",{lease:"lease3"}),null);run("settle",{taskId:"t1",lease:"lease1",providerStopped:true,actualMicros:120000,billingReceipt:"bill1",outcome:"ok",outputSha:h2,artifactVerified:true});eq(s.spentMicros,120000);});
 pass("different engine gets next turn",()=>{run("enqueue",task("v1","t1b"));eq(run("claim",{lease:"lease4"}).id,"t2");});
 pass("master off prevents new work, allows settlement",()=>{run("configure",{enabled:false});run("settle",{taskId:"t2",lease:"lease4",providerStopped:true,actualMicros:110000,billingReceipt:"bill2",outcome:"ok",outputSha:h2,artifactVerified:true});eq(run("claim",{lease:"lease5"}),null);run("complete-video",{videoId:"v2",libraryId:"lib2",outputSha:h2,libraryVerified:true});eq(s.videos.v2.artifact.autoPublish,false);});
 pass("retry goes to tail and preserves costs",()=>{run("configure",{enabled:true});run("begin",{engine:"class-a",videoId:"v3",title:"Three",topicKey:"topic-three"});run("enqueue",task("v3","t3"));eq(run("claim",{lease:"lease6"}).id,"t1b");run("settle",{taskId:"t1b",lease:"lease6",providerStopped:true,actualMicros:20000,billingReceipt:"bill3",outcome:"retry"});eq(run("claim",{lease:"lease7"}).id,"t3");});
 pass("event idempotency and conflicting replay",()=>{const a={type:"configure",eventId:"same-event",engine:"stickman",engineEnabled:false};const first=transition(s,a,now),second=transition(first.state,a,now+1);eq(first,second);reject(()=>transition(first.state,{...a,engineEnabled:true},now));s=second.state;});
 pass("budget overrun fails closed",()=>{run("settle",{taskId:"t3",lease:"lease7",providerStopped:true,actualMicros:250000,billingReceipt:"bill4",outcome:"failed"});eq(s.hold,"budget-overrun-review");eq(s.enabled,false);eq(run("claim",{lease:"lease8"}),null);});
 return passed;
}
for(const name of testCore()) console.log('PASS '+name);
