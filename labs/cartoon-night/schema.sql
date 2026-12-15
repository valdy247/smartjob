-- STAGED: apply once, only after review. No changes to day engines or existing library policies.
begin;
create table vmv_viral.cartoon_night_batches (
 id text primary key check (length(id) between 1 and 120),
 state text not null default 'draft' check (state in ('draft','armed','running','paused','finished')),
 starts_at timestamptz not null,
 ends_at timestamptz not null check (ends_at>starts_at and ends_at<=starts_at+interval '12 hours'),
 billing_verified_at timestamptz,
 preflight_at timestamptz,
 preflight_error text,
 preflight_receipt jsonb,
 pilot_only boolean not null default true,
 max_inflight integer not null default 1 check (max_inflight between 1 and 3),
 max_submissions integer not null default 180 check (max_submissions between 120 and 240),
 next_submit_at timestamptz,
 pause_reason text,
 lease_token uuid,
 lease_until timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table vmv_viral.cartoon_night_jobs (
 batch_id text not null references vmv_viral.cartoon_night_batches(id) on delete restrict,
 job_id text not null,
 position integer not null check (position between 1 and 20),
 title text not null check (char_length(title) between 1 and 160),
 script text not null check (char_length(script) between 1 and 12000),
 state text not null default 'queued' check (state in ('queued','rendering','ready','blocked')),
 video_id uuid,
 final_sha text check (final_sha is null or final_sha ~ '^[a-f0-9]{64}$'),
 final_bytes integer check (final_bytes is null or final_bytes between 1024 and 52428800),
 duration numeric,
 render_attempts integer not null default 0,
 retry_at timestamptz,
 cleanup_retry_at timestamptz,
 cleanup_attempts integer not null default 0,
 error text,
 primary key(batch_id,job_id), unique(batch_id,position)
);
create table vmv_viral.cartoon_night_scenes (
 batch_id text not null,
 job_id text not null,
 idx integer not null check (idx between 1 and 6),
 narration text not null,
 prompt text not null,
 state text not null default 'queued' check (state in ('queued','submitting','processing','uncertain','download','stored','failed')),
 provider_id text check (provider_id is null or provider_id ~ '^[0-9]+$'),
 source_url text,
 artifact_path text,
 artifact_sha text check (artifact_sha is null or artifact_sha ~ '^[a-f0-9]{64}$'),
 artifact_bytes integer check (artifact_bytes is null or artifact_bytes between 1024 and 52428800),
 artifact_deleted_at timestamptz,
 next_poll_at timestamptz,
 retry_at timestamptz,
 submitted_at timestamptz,
 download_attempts integer not null default 0,
 submission_count integer not null default 0 check (submission_count between 0 and 3),
 error text,
 primary key(batch_id,job_id,idx),
 foreign key(batch_id,job_id) references vmv_viral.cartoon_night_jobs(batch_id,job_id) on delete restrict
);
alter table vmv_viral.cartoon_night_batches enable row level security;
alter table vmv_viral.cartoon_night_jobs enable row level security;
alter table vmv_viral.cartoon_night_scenes enable row level security;
revoke all on vmv_viral.cartoon_night_batches,vmv_viral.cartoon_night_jobs,vmv_viral.cartoon_night_scenes from public,anon,authenticated;
grant select,insert,update on vmv_viral.cartoon_night_batches,vmv_viral.cartoon_night_jobs,vmv_viral.cartoon_night_scenes to service_role;
create index cartoon_night_batches_window on vmv_viral.cartoon_night_batches(starts_at,ends_at,state);
create unique index cartoon_night_scene_provider_id on vmv_viral.cartoon_night_scenes(provider_id) where provider_id is not null;
-- Single worker lease. Service-role only, runs with invoker rights.
create function vmv_viral.claim_cartoon_night(p_batch text,p_token uuid) returns boolean
language plpgsql security invoker set search_path='' as $$
begin
 update vmv_viral.cartoon_night_batches set lease_token=p_token,lease_until=now()+interval '15 minutes',updated_at=now()
 where id=p_batch and (lease_token=p_token or lease_until is null or lease_until<now());
 return found;
end $$;
revoke all on function vmv_viral.claim_cartoon_night(text,uuid) from public,anon,authenticated;
grant execute on function vmv_viral.claim_cartoon_night(text,uuid) to service_role;

-- Every attempted generation, including rate refusals, is counted persistently.
create table vmv_viral.cartoon_night_requests (
 id uuid primary key default gen_random_uuid(),
 batch_id text not null references vmv_viral.cartoon_night_batches(id) on delete restrict,
 job_id text not null,
 idx integer not null,
 created_at timestamptz not null default now(),
 disposition text not null default 'reserved',
 provider_id text,
 foreign key(batch_id,job_id,idx) references vmv_viral.cartoon_night_scenes(batch_id,job_id,idx)
);
alter table vmv_viral.cartoon_night_requests enable row level security;
revoke all on vmv_viral.cartoon_night_requests from public,anon,authenticated;
grant select,insert,update on vmv_viral.cartoon_night_requests to service_role;
create index cartoon_night_requests_recent on vmv_viral.cartoon_night_requests(created_at);
-- Atomic global local admission. Count all calls, including 429 and unknown.
create function vmv_viral.cartoon_night_storage_bytes() returns bigint
language sql stable security invoker set search_path='' as $$
 select coalesce(sum(case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint else 0 end),0)::bigint from storage.objects
$$;
revoke all on function vmv_viral.cartoon_night_storage_bytes() from public,anon,authenticated;
grant execute on function vmv_viral.cartoon_night_storage_bytes() to service_role;
create function vmv_viral.reserve_cartoon_night_request(p_batch text,p_job text,p_idx integer,p_token uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare result uuid; b vmv_viral.cartoon_night_batches%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('vmv-cartoon-night-rate-v1',0));
 select * into b from vmv_viral.cartoon_night_batches where id=p_batch for update;
 if not found or b.lease_token is distinct from p_token or b.lease_until<=now() or b.state not in ('armed','running') or b.billing_verified_at is null or now()<b.starts_at or now()>=b.ends_at-interval '30 minutes' or coalesce(b.next_submit_at,now())>now() then return null; end if;
 if (select count(*) from vmv_viral.cartoon_night_scenes where batch_id=p_batch and state in ('submitting','processing','uncertain'))>=b.max_inflight then return null; end if;
 if (select count(*) from vmv_viral.cartoon_night_requests where created_at>now()-interval '60 minutes')>=30 or (select count(*) from vmv_viral.cartoon_night_requests where created_at>now()-interval '30 minutes')>=15 or (select count(*) from vmv_viral.cartoon_night_requests where batch_id=p_batch)>=b.max_submissions then return null; end if;
 update vmv_viral.cartoon_night_scenes set state='submitting',submission_count=submission_count+1,submitted_at=now(),provider_id=null,source_url=null,error=null,retry_at=null,next_poll_at=null,artifact_path=null,artifact_sha=null,artifact_bytes=null,artifact_deleted_at=null,download_attempts=0 where batch_id=p_batch and job_id=p_job and idx=p_idx and state='queued' and submission_count<3 and coalesce(retry_at,now())<=now();
 if not found then return null; end if;
 insert into vmv_viral.cartoon_night_requests(batch_id,job_id,idx) values(p_batch,p_job,p_idx) returning id into result;
 return result;
end $$;
revoke all on function vmv_viral.reserve_cartoon_night_request(text,text,integer,uuid) from public,anon,authenticated;
grant execute on function vmv_viral.reserve_cartoon_night_request(text,text,integer,uuid) to service_role;


-- Connect the existing private Resend queue. Failure of mail never stops video work.
create function vmv_viral.capture_cartoon_night_email() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.state in ('ready','blocked') and old.state is distinct from new.state then
  insert into vmv_viral.production_email_outbox(event_key,job_id,outcome,attempt,title,video_id,failure,progress)
  values ('cartoon:'||new.batch_id||':'||new.job_id||':'||new.state,new.job_id,case when new.state='ready' then 'review' else 'failed' end,new.render_attempts,left(new.title,200),new.video_id,left(new.error,300),jsonb_build_object('duration',new.duration,'total',6,'completed',(select count(*) from vmv_viral.cartoon_night_scenes s where s.batch_id=new.batch_id and s.job_id=new.job_id and s.state='stored'),'stage','cartoon-night'))
  on conflict(event_key) do nothing;
 end if;
 return new;
 exception when others then raise warning 'Cartoon alert capture failed SQLSTATE %',sqlstate; return new;
end $$;
revoke all on function vmv_viral.capture_cartoon_night_email() from public,anon,authenticated;
grant execute on function vmv_viral.capture_cartoon_night_email() to service_role;
create trigger capture_cartoon_night_email after update of state on vmv_viral.cartoon_night_jobs for each row execute function vmv_viral.capture_cartoon_night_email();
create function vmv_viral.capture_cartoon_night_batch_email() returns trigger
language plpgsql security invoker set search_path='' as $$
declare done_count integer; blocked_count integer;
begin
 if new.state in ('paused','finished') and old.state is distinct from new.state then
  select count(*) filter(where state='ready'),count(*) filter(where state='blocked') into done_count,blocked_count from vmv_viral.cartoon_night_jobs where batch_id=new.id;
  if new.state='paused' or done_count<20 then
   insert into vmv_viral.production_email_outbox(event_key,job_id,outcome,attempt,title,failure,progress)
   values ('cartoon-batch:'||new.id||':'||new.state,new.id,'failed',0,'Turno nocturno Cartoon Lab — '||case when new.state='paused' then 'pausado' else 'incompleto' end,coalesce(new.pause_reason,'Fin de ventana o límite; '||blocked_count||' videos bloqueados'),jsonb_build_object('total',20,'completed',done_count,'stage','cartoon-night-batch')) on conflict(event_key) do nothing;
  end if;
 end if;
 return new;
 exception when others then raise warning 'Cartoon batch alert capture failed SQLSTATE %',sqlstate; return new;
end $$;
revoke all on function vmv_viral.capture_cartoon_night_batch_email() from public,anon,authenticated;
grant execute on function vmv_viral.capture_cartoon_night_batch_email() to service_role;
create trigger capture_cartoon_night_batch_email after update of state on vmv_viral.cartoon_night_batches for each row execute function vmv_viral.capture_cartoon_night_batch_email();

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('vmv-cartoon-night-clips','vmv-cartoon-night-clips',false,52428800,array['video/mp4']);
commit;
