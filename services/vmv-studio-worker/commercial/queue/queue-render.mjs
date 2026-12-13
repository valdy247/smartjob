import {readFile,stat} from "node:fs/promises";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {validateBetaDraft} from "./beta-core.mjs";
import {renderSilentStory} from "./stickman-story.mjs";
const run=promisify(execFile);
try{
 const [input,dir]=process.argv.slice(2),draft=JSON.parse(await readFile(input,"utf8")),spec=validateBetaDraft(draft);
 const out=await renderSilentStory(spec,dir,{command:(cmd,args,timeout)=>run(cmd,args,{timeout,maxBuffer:2*1024*1024}),duration:async file=>Number((await run("ffprobe",["-v","error","-show_entries","format=duration","-of","default=nw=1:nk=1",file],{timeout:30000})).stdout.trim()),progress:()=>{}});
 const size=(await stat(out.video)).size;if(size!==out.bytes)throw Error("size mismatch");
 process.stdout.write(JSON.stringify({bytes:size,duration:out.duration}));
}catch{process.exitCode=1;}
