-- Candidate migration for an isolated staging database; not applied to production.
-- Run using a migration role, not from a browser or MCP token.
begin;
create schema vmv_commercial;
revoke all on schema vmv_commercial from public, anon, authenticated;
grant usage on schema vmv_commercial to service_role;
create table vmv_commercial.accounts (
 user_id uuid primary key references auth.users(id) on delete restrict,
 plan text not null default 'free' check(plan in ('free','paid')),
 subscription_state text not null default 'inactive' check(subscription_state in ('inactive','active','trialing','past_due','canceled')),
 paid_until timestamptz, credit_balance integer not null default 0 check(credit_balance>=0),
 enabled boolean not null default true, created_at timestamptz not null default now(),
 stripe_customer_id text unique
);
create table vmv_commercial.catalog (
 engine text primary key, enabled boolean not null default false,
 free_allowed boolean not null default false, max_seconds integer not null check(max_seconds between 5 and 150),
 credits_per_10s integer not null check(credits_per_10s>=0), provider_budget_cents integer not null check(provider_budget_cents>=0),
 formats text[] not null default array['9:16'], voices text[] not null default array['silent'], languages text[] not null default array['es']
);
-- All engines deliberately disabled until actual capability and unit-cost checks.
insert into vmv_commercial.catalog(engine,free_allowed,max_seconds,credits_per_10s,provider_budget_cents) values
 ('stickman_silent',true,30,0,0),('puzzle_silent',true,30,0,0);
create table vmv_commercial.limits (
 singleton boolean primary key default true check(singleton), admission_enabled boolean not null default false,
 daily_free_per_user integer not null default 1 check(daily_free_per_user between 0 and 10),
 daily_global_jobs integer not null default 20 check(daily_global_jobs between 0 and 100000),
 daily_provider_cents integer not null default 0 check(daily_provider_cents>=0)
);
insert into vmv_commercial.limits default values;
create table vmv_commercial.jobs (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references vmv_commercial.accounts(user_id),
 request_key uuid not null, spec jsonb not null, engine text not null references vmv_commercial.catalog(engine),
 state text not null default 'queued' check(state in ('queued','working','ready','failed','review_required')),
 credits_reserved integer not null check(credits_reserved>=0), free_job boolean not null,
 provider_budget_cents integer not null check(provider_budget_cents>=0),
 created_at timestamptz not null default now(), started_at timestamptz, finished_at timestamptz,
 lease_token uuid, lease_until timestamptz, media_path text, public_error text,
 unique(user_id,request_key), check(media_path is null or media_path like user_id::text||'/'||id::text||'/%')
);
create index commercial_jobs_queue on vmv_commercial.jobs(state,created_at);
create index commercial_jobs_owner on vmv_commercial.jobs(user_id,created_at desc);
create table vmv_commercial.credit_ledger (
 id bigint generated always as identity primary key, user_id uuid not null references vmv_commercial.accounts(user_id),
 event_key text not null unique, delta integer not null check(delta<>0), reason text not null,
 created_at timestamptz not null default now()
);
create table vmv_commercial.billing_events (
 event_id text primary key, received_at timestamptz not null default now()
);
alter table vmv_commercial.accounts enable row level security;
alter table vmv_commercial.catalog enable row level security;
alter table vmv_commercial.limits enable row level security;
alter table vmv_commercial.jobs enable row level security;
alter table vmv_commercial.credit_ledger enable row level security;
alter table vmv_commercial.billing_events enable row level security;
revoke all on all tables in schema vmv_commercial from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema vmv_commercial to service_role;
grant usage,select on all sequences in schema vmv_commercial to service_role;
-- All mutations use invoker rights and the isolated service role. The API derives p_user
-- from verified identity; never from user-supplied tool arguments.
create function vmv_commercial.admit(p_user uuid,p_request uuid,p_spec jsonb,p_expected_credits integer) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare a vmv_commercial.accounts%rowtype; c vmv_commercial.catalog%rowtype;
 l vmv_commercial.limits%rowtype; j vmv_commercial.jobs%rowtype; n int; charge int; is_free boolean;
 day_start timestamptz := date_trunc('day',now() at time zone 'UTC') at time zone 'UTC';
begin
 if p_user is null or p_request is null or p_spec is null or jsonb_typeof(p_spec)<>'object' or octet_length(p_spec::text)>100000 then raise exception 'invalid_spec'; end if;
 -- Global lock first: bounded beta admits are serialized; this also protects daily budgets.
 select * into l from vmv_commercial.limits where singleton for update;
 insert into vmv_commercial.accounts(user_id) values(p_user) on conflict do nothing;
 select * into a from vmv_commercial.accounts where user_id=p_user for update;
 select * into j from vmv_commercial.jobs where user_id=p_user and request_key=p_request;
 if found then
   if j.spec<>p_spec then raise exception 'idempotency_conflict'; end if;
   return jsonb_build_object('id',j.id,'state',j.state,'credits',j.credits_reserved);
 end if;
 if not l.admission_enabled or not a.enabled then raise exception 'service_unavailable'; end if;
 select * into c from vmv_commercial.catalog where engine=p_spec->>'engine' and enabled;
 if not found then raise exception 'unsupported_engine'; end if;
 if coalesce(p_spec->>'duration','') !~ '^[0-9]{1,3}$' then raise exception 'invalid_duration'; end if;
 n:=(p_spec->>'duration')::int;
 if n<5 or n>c.max_seconds or not coalesce((p_spec->>'format')=any(c.formats),false) or not coalesce((p_spec->>'voice')=any(c.voices),false) or not coalesce((p_spec->>'language')=any(c.languages),false) then raise exception 'unsupported_configuration'; end if;
 is_free:=not (a.plan='paid' and a.subscription_state in ('active','trialing') and coalesce(a.paid_until>now(),false));
 charge:=case when is_free then 0 else ((n+9)/10)*c.credits_per_10s end;
 if is_free and (not c.free_allowed or c.provider_budget_cents<>0) then raise exception 'subscription_required'; end if;
 if is_free and (select count(*) from vmv_commercial.jobs where user_id=p_user and free_job and created_at>=day_start)>=l.daily_free_per_user then raise exception 'daily_limit'; end if;
 if p_expected_credits is distinct from charge then raise exception 'quote_changed'; end if;
 if a.credit_balance<charge then raise exception 'insufficient_credits'; end if;
 if (select count(*) from vmv_commercial.jobs where created_at>=day_start)>=l.daily_global_jobs then raise exception 'capacity_limit'; end if;
 if (select coalesce(sum(provider_budget_cents),0) from vmv_commercial.jobs where created_at>=day_start)+c.provider_budget_cents>l.daily_provider_cents then raise exception 'budget_limit'; end if;
 insert into vmv_commercial.jobs(user_id,request_key,spec,engine,credits_reserved,free_job,provider_budget_cents) values(p_user,p_request,p_spec,c.engine,charge,is_free,c.provider_budget_cents) returning * into j;
 if charge>0 then
  update vmv_commercial.accounts set credit_balance=credit_balance-charge where user_id=p_user;
  insert into vmv_commercial.credit_ledger(user_id,event_key,delta,reason) values(p_user,'reserve:'||j.id,-charge,'render_reserved');
 end if;
 return jsonb_build_object('id',j.id,'state',j.state,'credits',charge);
end $$;
create function vmv_commercial.claim(p_lease uuid) returns setof vmv_commercial.jobs
language sql security invoker set search_path='' as $$
 update vmv_commercial.jobs set state='working',started_at=now(),lease_token=p_lease,lease_until=now()+interval '15 minutes'
 where id=(select id from vmv_commercial.jobs where state='queued' order by created_at,id for update skip locked limit 1) and p_lease is not null
 returning *;
$$;
create function vmv_commercial.finish(p_job uuid,p_lease uuid,p_state text,p_media text,p_error text) returns boolean
language plpgsql security invoker set search_path='' as $$
declare j vmv_commercial.jobs%rowtype;
begin
 -- Match admission lock order: account before job.
 select * into j from vmv_commercial.jobs where id=p_job;
 if not found then return false; end if;
 perform 1 from vmv_commercial.accounts where user_id=j.user_id for update;
 select * into j from vmv_commercial.jobs where id=p_job for update;
 if p_lease is null or j.state<>'working' or j.lease_token is distinct from p_lease or j.lease_until<=now() then return false; end if;
 if p_state not in ('ready','failed','review_required') or (p_state='ready' and (p_media is null or p_media not like j.user_id::text||'/'||j.id::text||'/%')) then raise exception 'invalid_completion'; end if;
 update vmv_commercial.jobs set state=p_state,media_path=case when p_state='ready' then p_media else null end,public_error=case when p_state='ready' then null else left(p_error,200) end,finished_at=now(),lease_token=null,lease_until=null where id=p_job;
 if p_state='failed' and j.credits_reserved>0 then
  insert into vmv_commercial.credit_ledger(user_id,event_key,delta,reason) values(j.user_id,'refund:'||j.id,j.credits_reserved,'render_failed');
  update vmv_commercial.accounts set credit_balance=credit_balance+j.credits_reserved where user_id=j.user_id;
 end if;
 return true;
end $$;
-- Expired attempts are held for reconciliation, never silently retried against a paid provider.
create function vmv_commercial.reconcile_expired() returns integer language plpgsql security invoker set search_path='' as $$
declare n int;begin
 update vmv_commercial.jobs set state='review_required',lease_token=null,lease_until=null,public_error='Production requires review' where state='working' and lease_until<=now();
 get diagnostics n=row_count;return n;end $$;
revoke all on all functions in schema vmv_commercial from public,anon,authenticated;
grant execute on all functions in schema vmv_commercial to service_role;
commit;
