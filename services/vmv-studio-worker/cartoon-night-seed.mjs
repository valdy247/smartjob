// Creates a draft batch SQL transaction; no execution or API calls.
import {manifest} from "./cartoon-night-manifest.mjs";
import {validateManifest} from "./cartoon-night-policy.mjs";
const literal=s=>"'"+String(s).replaceAll("'","''")+"'";
export function seedSql({startsAt,endsAt,id=manifest.batch}){
 validateManifest(manifest);
 const start=new Date(startsAt),end=new Date(endsAt);
 if(!Number.isFinite(+start)||!Number.isFinite(+end)||+end<=+start||+end-+start>12*3600000)throw Error("Explicit night window required");
 if(!/^[a-z0-9-]{1,120}$/.test(id))throw Error("Invalid batch identifier");
 const b=literal(id);
 const jobs=manifest.jobs.map(j=>"("+[b,literal(j.id),j.position,literal(j.title),literal(j.script)].join(",")+")");
 const scenes=manifest.jobs.flatMap(j=>j.scenes.map(s=>"("+[b,literal(j.id),s.index,literal(s.narration),literal(s.prompt)].join(",")+")"));
 return ["begin;","insert into vmv_viral.cartoon_night_batches(id,state,starts_at,ends_at,max_inflight,max_submissions) values("+[b,"'draft'",literal(start.toISOString()),literal(end.toISOString()),1,120].join(",")+");","insert into vmv_viral.cartoon_night_jobs(batch_id,job_id,position,title,script) values "+jobs.join(",\n")+";","insert into vmv_viral.cartoon_night_scenes(batch_id,job_id,idx,narration,prompt) values "+scenes.join(",\n")+";","commit;"].join("\n");
}
