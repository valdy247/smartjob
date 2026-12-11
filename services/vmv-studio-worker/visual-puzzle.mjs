import sharp from "sharp";
import {writeFile} from "node:fs/promises";
import path from "node:path";
import {checkpointKey} from "./directed-checkpoints.mjs";
const prefix="VMV-PUZZLE-V1:";
const W=720,H=1280,FPS=24;
const objects={
 phone:{name:"TELÉFONO INTELIGENTE",era:"COCINA · AÑOS 80",x:507,y:772,r:42,art:'<g transform="rotate(-13)"><rect x="-18" y="-31" width="36" height="62" rx="6" fill="#191e25" stroke="#8e949b" stroke-width="2"/><rect x="-14" y="-26" width="28" height="52" rx="4" fill="#263f58"/><path d="M-12 15 L13 -17 L13 -26 L-12 -26Z" fill="#5e788d" opacity=".55"/><rect x="-6" y="-24" width="12" height="3" rx="1.5" fill="#111820"/><path d="M-7 23h14" stroke="#c4d1dd" stroke-width="1.5" stroke-linecap="round"/></g>'},
 usb:{name:"MEMORIA USB",era:"OFICINA · AÑOS 70",x:228,y:806,r:36,art:'<g transform="rotate(23)"><rect x="-29" y="-9" width="17" height="18" rx="2" fill="#a8abb0" stroke="#666c71"/><rect x="-24" y="-5" width="5" height="4" fill="#30343b"/><rect x="-24" y="2" width="5" height="4" fill="#30343b"/><rect x="-13" y="-12" width="42" height="24" rx="5" fill="#28353a" stroke="#687e82"/><path d="M-7 -7h26" stroke="#668186" stroke-width="2"/><circle cx="23" cy="0" r="3" fill="#d9d7c9"/></g>'},
 earbuds:{name:"AURICULARES INALÁMBRICOS",era:"BIBLIOTECA · AÑOS 20",x:428,y:824,r:40,art:'<g transform="rotate(-12)"><rect x="-24" y="-19" width="48" height="39" rx="12" fill="#deddd4" stroke="#92918b" stroke-width="1.5"/><path d="M-22 -4q22 8 44 0" fill="none" stroke="#898a85" stroke-width="1.4"/><path d="M-17 -13q17 -7 34 0" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2"/><circle cx="0" cy="9" r="2" fill="#6d9a65"/></g>'}
};
export function parsePuzzle(spec){
 if(!spec.scenes.some(s=>s.imagePrompt?.startsWith(prefix)))return null;
 if(spec.visualMode&&spec.visualMode!=="illustration"||spec.scenes.length!==6)throw Error("Reto visual: se requieren tres pares.");
 return [0,1,2].map((i)=>{
  const challenge=spec.scenes[2*i].imagePrompt,reveal=spec.scenes[2*i+1].imagePrompt;
  const m=challenge?.match(/^VMV-PUZZLE-V1:(phone|usb|earbuds):(.+)$/);
  if(!m||reveal!==prefix+"reveal:"+m[1])throw Error("Reto visual: pareja inválida.");
  return {kind:m[1],prompt:m[2],...objects[m[1]]};
 });
}
export function puzzleTiming(segments,words){
 let at=0;
 const spans=segments.map((s,i)=>{
  const frames=Math.max(Math.ceil((s.end-s.start)*FPS),FPS*(i%2===0?6:9));
  const out={...s,offset:at/FPS,frames,seconds:frames/FPS};at+=frames;return out;
 });
 const shifted=words.map(w=>{
  const s=spans.find((p,i)=>w.start<p.end||i===spans.length-1);
  const offset=s.offset-s.start;
  return {...w,start:w.start+offset,end:Math.min(s.offset+s.seconds,w.end+offset)};
 });
 return {spans,words:shifted,total:at/FPS};
}
const esc=s=>String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
function overlay(round,index,state){
 const reveal=state==="reveal",n=typeof state==="number"?state:5;
 const target='<g transform="translate('+round.x+' '+round.y+')"><ellipse rx="31" ry="14" cy="14" fill="#12161b" opacity=".24"/>'+round.art+'</g>';
 const marker=reveal?'<circle cx="'+round.x+'" cy="'+round.y+'" r="'+round.r+'" fill="none" stroke="#fff" stroke-width="9" opacity=".9"/><circle cx="'+round.x+'" cy="'+round.y+'" r="'+round.r+'" fill="none" stroke="#eab34d" stroke-width="5"/>':'';
 const clock=reveal?'<rect x="484" y="54" width="184" height="58" rx="29" fill="#eab34d"/><text x="576" y="92" font-size="26" text-anchor="middle" fill="#17202b" font-weight="700">¡AHÍ ESTÁ!</text>':state==="intro"?'<text x="638" y="95" font-size="22" fill="#f9d48a" text-anchor="end" font-weight="700">OBSERVA</text>':'<circle cx="624" cy="80" r="43" fill="#15212c" stroke="#475564" stroke-width="5"/><circle cx="624" cy="80" r="43" fill="none" stroke="#efb653" stroke-width="5" stroke-dasharray="'+(270*n/5)+' 270" transform="rotate(-90 624 80)"/><text x="624" y="96" font-size="46" font-weight="700" text-anchor="middle" fill="#fff">'+n+'</text>';
 return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280" font-family="DejaVu Sans,sans-serif"><defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#14232e"/><stop offset="1" stop-color="#080e16"/></linearGradient></defs><rect width="720" height="160" fill="#111e29"/><text x="40" y="45" fill="#eab34d" font-size="20" font-weight="700" letter-spacing="2">RETO '+(index+1)+' / 3</text><text x="40" y="88" fill="#fff" font-size="33" font-weight="700">¿QUÉ NO ENCAJA?</text><text x="40" y="130" fill="#c8d0d8" font-size="23">'+esc(round.era)+'</text>'+clock+'<rect y="156" width="'+(reveal?720:state==="intro"?720:720*n/5)+'" height="4" fill="#eab34d"/>'+target+marker+'<rect y="1034" width="720" height="246" fill="url(#g)"/><text x="360" y="1112" font-size="'+(reveal?29:25)+'" fill="'+(reveal?"#f8cb70":"#c6d1db")+'" text-anchor="middle" font-weight="700">'+esc(reveal?round.name:"ENCUENTRA EL OBJETO MODERNO")+'</text><text x="360" y="1220" font-size="19" fill="#9daab7" text-anchor="middle">VMV VIRAL  ·  '+(index===2?"¿CUÁNTOS ACERTASTE?":"RETO DE OBSERVACIÓN")+'</text></svg>');
}
export async function renderPuzzleClips({rounds,segments,words,audio,dir,deps}){
 const {command,fluxImage,checkpoints,progress}=deps;
 const timing=puzzleTiming(segments,words),clips=[];
 if(timing.total>65)throw Error("Reto visual demasiado largo.");
 for(let i=0;i<3;i++){
  const r=rounds[i];
  progress("Reto "+(i+1)+"/3: preparando imagen");
  const prompt="Vertical 9:16 richly detailed vintage editorial illustration, elegant painterly realism, coherent historical props, many interesting small objects, no text, no logos, no modern electronics, no anachronisms. "+r.prompt+" Keep a visible horizontal tabletop in the lower central area of the image; this surface should contain some period objects but also clear spaces. Natural warm lighting, finely textured materials.";
  const key=checkpointKey("image",[prompt,720,1280]),saved=checkpoints?await checkpoints.load(key):null;
  const image=saved||await fluxImage(prompt,720,1280);
  if(checkpoints&&!saved)await checkpoints.save(key,image,"image/jpeg");
  const bg=await sharp(image).resize(720,874,{fit:"cover",position:"centre"}).png().toBuffer();
  const base=await sharp({create:{width:W,height:H,channels:3,background:"#111e29"}}).composite([{input:bg,top:160,left:0}]).png().toBuffer();
  const challenge=timing.spans[2*i],reveal=timing.spans[2*i+1];
  const states=["intro",5,4,3,2,1,"reveal"],paths=[];
  for(let j=0;j<states.length;j++){
   const f=path.join(dir,"puzzle-"+i+"-"+j+".png");
   await sharp(base).composite([{input:overlay(r,i,states[j]),top:0,left:0}]).png().toFile(f);paths.push(f);
  }
  const list=path.join(dir,"puzzle-list-"+i+".txt");
  const entries=paths.slice(0,6).map((p,j)=>"file '"+p+"'\nduration "+(j===0?(challenge.seconds-5).toFixed(6):"1")).join("\n");
  await writeFile(list,entries+"\nfile '"+paths[5]+"'\n");
  const clip=path.join(dir,"puzzle-challenge-"+i+".mp4"),answer=path.join(dir,"puzzle-answer-"+i+".mp4");
  const encode=["-an","-c:v","libx264","-preset","veryfast","-crf","20","-pix_fmt","yuv420p"];
  await command("ffmpeg",["-y","-f","concat","-safe","0","-i",list,"-vf","fps=24,tpad=stop_mode=clone:stop_duration=1","-frames:v",String(challenge.frames),...encode,clip],120000);
  await command("ffmpeg",["-y","-loop","1","-framerate","24","-i",paths[6],"-frames:v",String(reveal.frames),...encode,answer],120000);
  clips.push(clip,answer);
 }
 const filters=timing.spans.map((s,i)=>"[0:a]atrim=start="+s.start.toFixed(6)+":end="+s.end.toFixed(6)+",asetpts=PTS-STARTPTS,apad,atrim=duration="+s.seconds.toFixed(6)+"[a"+i+"]");
 filters.push(timing.spans.map((_,i)=>"[a"+i+"]").join("")+"concat=n="+timing.spans.length+":v=0:a=1[out]");
 const padded=path.join(dir,"puzzle-voice.wav");
 await command("ffmpeg",["-y","-i",audio,"-filter_complex",filters.join(";"),"-map","[out]","-c:a","pcm_s16le",padded],120000);
 return {clips,audio:padded,total:timing.total,words:timing.words,segments:timing.spans};
}
