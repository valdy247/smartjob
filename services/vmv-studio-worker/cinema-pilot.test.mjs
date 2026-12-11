import test from "node:test";
import assert from "node:assert/strict";
import {validateCinema,cinemaRequest,dialogueMatch,CINEMA_MODEL,characterReferencePrompt,cartoon2D} from "./cinema-pilot.mjs";
import {validateDirected,fingerprintDirected} from "./directed-render.mjs";
import {createMcpBridge,progressToolMetadata} from "./chatgpt-mcp.mjs";
import {Readable} from "node:stream";
const a={requestId:"11111111-1111-4111-8111-111111111111",title:"Cinema test",scenePrompt:"Two adult fruit characters have a conversation at a bakery counter.",characters:[{name:"Naranjo",description:"Adult orange fruit baker, round orange face, white apron.",voice:"adult_male"},{name:"Fresita",description:"Adult strawberry customer, round red face, green jacket.",voice:"adult_female"}],dialogue:[{speaker:0,text:"¿Qué necesitas?"},{speaker:1,text:"Un pan para mi familia."},{speaker:0,text:"Llévate dos."}]};
const spec=validateCinema(a);
const segments=spec.dialogue.map((d,i)=>({dialogue_input_index:i,voice_id:spec.characters[d.speaker].voiceId,start_time_seconds:i*2,end_time_seconds:i*2+1.8}));
test("Cinema has two stable distinct voices and explicit separate speaker turns",()=>{
 assert.notEqual(spec.characters[0].voiceId,spec.characters[1].voiceId);
 assert.equal(validateDirected({...a,visualMode:"cinema"}).visualMode,"cinema");
 assert.equal(fingerprintDirected(validateCinema(a)),fingerprintDirected(spec));
 const twoMen=validateCinema({...a,characters:[a.characters[0],{...a.characters[1],voice:"adult_male"}]});
 assert.notEqual(twoMen.characters[0].voiceId,twoMen.characters[1].voiceId);
 assert.equal(twoMen.characters[1].voiceId,"unNVcVVQ4kvgfbikXMsp");
 assert.throws(()=>validateCinema({...a,characters:[a.characters[0],{...a.characters[1],name:a.characters[0].name}]}));
 assert.throws(()=>validateCinema({...a,characters:a.characters.map(c=>({...c,voice:"adult_female"}))}));
 assert.throws(()=>validateCinema({...a,dialogue:[{speaker:0,text:"Hola"},{speaker:0,text:"Hola"}]}));
});
test("Cinema sends image and audio references with timed dialogue, and retains native audio",()=>{
 const args=cinemaRequest(spec,["https://example.test/a.jpg","https://example.test/b.jpg"],"https://example.test/d.mp3",segments,8);
 assert.equal(args.model,CINEMA_MODEL);assert.equal(args.generateAudio,true);assert.equal(args.aspectRatio,"9:16");
 assert.deepEqual(args.inputReferences.map(x=>x.mediaType),["image/jpeg","image/jpeg"]);
 assert.deepEqual(args.providerOptions.bytedance.referenceAudio,["https://example.test/d.mp3"]);
 assert.match(args.prompt,/only Naranjo from \[Image 1\] speaks/);
 assert.match(args.prompt,/only Fresita from \[Image 2\] speaks/);
 assert.equal(args.maxRetries,0);
 assert.throws(()=>cinemaRequest(spec,["a","b"],"c",segments.slice().reverse(),8));
});
test("transcript comparison ignores punctuation and accents, but detects missing lines",()=>{
 assert.equal(dialogueMatch("¿Qué necesitas? Un pan.","Que necesitas, un pan"),1);
 assert.ok(dialogueMatch(spec.narration,"Hola.")<.85);
});
test("Cinema production uses existing production grant, not a library-only grant",async()=>{
 const old=process.env.VMV_VIRAL_SECRET;process.env.VMV_VIRAL_SECRET="x".repeat(40);
 try{
  let scope="vmv:library",count=0;
  const ctx={db:async()=>[{payload:{aud:"https://smartjob-sfv5.onrender.com/mcp",scope}}],enqueueDirected:async(input)=>{count++;assert.equal(input.visualMode,"cinema");return {state:"queued"};}};
  const run=async()=>{const req=Readable.from([Buffer.from(JSON.stringify({jsonrpc:"2.0",id:1,method:"tools/call",params:{name:"vmv_render_cinema_pilot",arguments:a}}))]);req.url="/mcp";req.method="POST";req.headers={authorization:"Bearer "+"a".repeat(43)};let output;const res={writeHead(){},end(s){output=JSON.parse(s);}};await createMcpBridge(ctx)(req,res);return output.result;};
  assert.equal((await run()).isError,true);assert.equal(count,0);
  scope+=" vmv:produce";assert.equal((await run()).structuredContent.state,"queued");assert.equal(count,1);
  assert.deepEqual(progressToolMetadata().find(t=>t.name==="vmv_render_cinema_pilot").securitySchemes[0].scopes,["vmv:library","vmv:produce"]);
 }finally{if(old===undefined)delete process.env.VMV_VIRAL_SECRET;else process.env.VMV_VIRAL_SECRET=old;}
});

test("2D cartoon characters use locked flat human references instead of fruit prompts",()=>{const s=validateCinema({...a,characters:a.characters.map((c,i)=>({...c,description:"Original human 2D cartoon character, round head, dark outlines and "+(i?"coral":"teal")+" shirt."}))});assert.equal(cartoon2D(s),true);assert.match(characterReferencePrompt(s,s.characters[0]),/flat hand-drawn 2D/);assert.match(cinemaRequest(s,["a","b"],"c",segments,8).prompt,/locked model sheets/);assert.match(characterReferencePrompt(spec,spec.characters[0]),/anthropomorphic fruit/);});

test("2D scene instructions permit explicit camera cuts and intentional wardrobe changes",()=>{const s=validateCinema({...a,characters:a.characters.map(c=>({...c,description:"Original human 2D cartoon character with round white head and thin limbs."})),scenePrompt:"Start together in Cuba, then cut to a video call with a changed uniform."});const p=cinemaRequest(s,["a","b"],"c",segments,8).prompt;assert.match(p,/including specified cuts, close-ups and time jumps/);assert.match(p,/unless the scene explicitly calls for a wardrobe change/);});

test("Cinema preserves four exact dialogue turns and permits up to eight; measured audio still gates duration",()=>{
 const dialogue=[{speaker:1,text:"Amor, anoche soñé que me eras infiel."},{speaker:0,text:"¿Con quién?"},{speaker:1,text:"¡¿Y eso qué importa?!"},{speaker:0,text:"Para saber si coincidimos."}];
 const s=validateCinema({...a,dialogue});assert.deepEqual(s.dialogue,dialogue);assert.equal(validateDirected({...a,dialogue,visualMode:"cinema"}).dialogue.length,4);
 const seg=s.dialogue.map((d,i)=>({dialogue_input_index:i,voice_id:s.characters[d.speaker].voiceId,start_time_seconds:i*2,end_time_seconds:i*2+1.8}));
 const p=cinemaRequest(s,["a","b"],"c",seg,8);for(const d of dialogue)assert.ok(p.prompt.includes(d.text));
 assert.throws(()=>cinemaRequest(s,["a","b"],"c",seg,13));
 assert.throws(()=>cinemaRequest(s,["a","b"],"c",seg.slice(0,3),8));
 assert.equal(validateCinema({...a,dialogue:[...dialogue,...dialogue]}).dialogue.length,8);
 assert.throws(()=>validateCinema({...a,dialogue:[...dialogue,...dialogue,dialogue[0]]}));
 const tool=progressToolMetadata().find(t=>t.name==="vmv_render_cinema_pilot");assert.equal(tool.inputSchema.properties.dialogue.maxItems,8);
});
