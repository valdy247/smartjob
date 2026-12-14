// First supervised director: chooses scene capabilities from narration, not a fixed shot list.
// Deterministic and free of external generation APIs. A human supplies/approves the capability catalog.
export function directScript(script,catalog){
 const paragraphs=script.trim().split(/\n\s*\n/);let shots=[],decisions=[];
 for(const paragraph of paragraphs){let entry=catalog.find(x=>x.match.test(paragraph));if(!entry)throw Error("No director capability for: "+paragraph.slice(0,70));
 const sentences=paragraph.match(/[^.!?]+(?:[.!?]+|$)/g)||[paragraph]; // keep periods in digit separators intact below
 const words=paragraph.split(/\s+/);let chunks=[],chunk=[];
 for(const word of words){chunk.push(word);if(chunk.length>=12&&(/[,:;.!?]$/.test(word)||chunk.length>=17)){chunks.push(chunk.join(" "));chunk=[]}}
 if(chunk.length)chunks.push(chunk.join(" "));
 if(chunks.length>1&&chunks.at(-1).split(" ").length<4)chunks.splice(-2,2,chunks.slice(-2).join(" "));
 for(const text of chunks)shots.push([entry.key,text]);
 decisions.push({key:entry.key,reason:entry.reason,camera:entry.camera,clauses:chunks.length});
 }
 if(shots.map(x=>x[1]).join(" ")!==script.trim().replace(/\s+/g," "))throw Error("Director altered approved script");
 return {shots,decisions,mode:"supervised-rules-v1"};
}
