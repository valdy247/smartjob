-- STAGED: apply once, only after review. No changes to day engines or existing library policies.
begin;
create table vmv_viral.cartoon_night_batches (
 id text primary key check (length(id) between 1 and 120),
 state text not null default 'draft' check (state in ('draft','armed','running','paused','finished')),
 starts_at timestamptz not null,
 ends_at timestamptz not null check (ends_at>starts_at and ends_at<=starts_at+interval '12 hours'),
 billing_verified_at timestamptz,
 max_inflight integer not null default 1 check (max_inflight between 1 and 3),
 max_submissions integer not null default 120 check (max_submissions between 1 and 120),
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
 artifact_sha text check (artifact_sha is null or artifact_sha ~ '^[a-f0-9]{64} next_poll_at timestamptz,
 submission_count integer not null default 0 check (submission_count between 0 and 1),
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
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('vmv-cartoon-night-clips','vmv-cartoon-night-clips',false,52428800,array['video/mp4']);
commit;
),
 artifact_bytes integer check (artifact_bytes is null or artifact_bytes between 1024 and 52428800),
 next_poll_at timestamptz,
 submission_count integer not null default 0 check (submission_count between 0 and 1),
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
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('vmv-cartoon-night-clips','vmv-cartoon-night-clips',false,52428800,array['video/mp4']);
commit;
