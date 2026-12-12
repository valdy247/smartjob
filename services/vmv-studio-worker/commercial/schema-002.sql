-- Staging only; apply after schema.sql. Not deployed.
begin;
alter table vmv_commercial.accounts rename column stripe_customer_id to paddle_customer_id;
alter table vmv_commercial.accounts add column paddle_subscription_id text unique, add column subscription_event_at timestamptz;
alter table vmv_commercial.jobs add column media_sha256 text check(media_sha256 ~ '^[a-f0-9]{64}$'), add column media_bytes bigint check(media_bytes>0), add column media_verified_at timestamptz;
create table vmv_commercial.billing_prices(
 price_id text primary key, kind text not null check(kind in ('membership','credits')),
 credits integer not null default 0 check(credits between 0 and 100000), enabled boolean not null default false,
 check((kind='membership' and credits=0) or (kind='credits' and credits>0))
);
create table vmv_commercial.checkout_intents(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references vmv_commercial.accounts(user_id),
 price_id text not null references vmv_commercial.billing_prices(price_id), customer_id text not null,
 provider_transaction_id text unique, created_at timestamptz not null default now(), fulfilled_at timestamptz
);
create table vmv_commercial.payment_receipts(
 transaction_id text primary key, intent_id uuid not null unique references vmv_commercial.checkout_intents(id),
 user_id uuid not null references vmv_commercial.accounts(user_id), credits integer not null check(credits>0),
 event_id text not null unique, created_at timestamptz not null default now()
);
-- Caller is the trusted webhook handler after signature and independent API verification.
-- Credit amount is re-derived from the DB, not from the client's request or event custom_data.
create function vmv_commercial.grant_credit_purchase(p_event text,p_transaction text,p_intent uuid,p_customer text,p_price text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare i vmv_commercial.checkout_intents%rowtype; p vmv_commercial.billing_prices%rowtype;
begin
 if p_event is null or p_transaction is null then raise exception 'invalid_receipt';end if;
 select * into i from vmv_commercial.checkout_intents where id=p_intent;
 if not found then raise exception 'unknown_checkout'; end if;
 perform 1 from vmv_commercial.accounts where user_id=i.user_id and paddle_customer_id=p_customer for update;
 if not found then raise exception 'wrong_customer'; end if;
 select * into i from vmv_commercial.checkout_intents where id=p_intent for update;
 if i.provider_transaction_id is distinct from p_transaction or i.customer_id is distinct from p_customer or i.price_id is distinct from p_price then raise exception 'checkout_mismatch';end if;
 if exists(select 1 from vmv_commercial.payment_receipts where transaction_id=p_transaction and intent_id=p_intent) then return false; end if;
 if i.fulfilled_at is not null then raise exception 'already_fulfilled';end if;
 select * into p from vmv_commercial.billing_prices where price_id=p_price and kind='credits';
 -- Disabled catalog stops new sales, not fulfillment of previously paid verified transactions.
 if not found then raise exception 'unknown_price';end if;
 insert into vmv_commercial.billing_events(event_id) values(p_event);
 insert into vmv_commercial.payment_receipts(transaction_id,intent_id,user_id,credits,event_id) values(p_transaction,p_intent,i.user_id,p.credits,p_event);
 insert into vmv_commercial.credit_ledger(user_id,event_key,delta,reason) values(i.user_id,'paddle:'||p_transaction,p.credits,'credit_purchase');
 update vmv_commercial.accounts set credit_balance=credit_balance+p.credits where user_id=i.user_id;
 update vmv_commercial.checkout_intents set fulfilled_at=now() where id=p_intent;
 return true;
end $$;
create table vmv_commercial.tickets(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references vmv_commercial.accounts(user_id),
 request_key uuid not null, job_id uuid references vmv_commercial.jobs(id),
 category text not null check(category in ('technical_failure','major_mismatch','billing','publication','account','other')),
 subject text not null check(length(subject) between 5 and 140), state text not null default 'open' check(state in ('open','waiting_customer','resolved','closed')),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(), unique(user_id,request_key)
);
create table vmv_commercial.ticket_messages(
 id uuid primary key default gen_random_uuid(), ticket_id uuid not null references vmv_commercial.tickets(id),
 author_role text not null check(author_role in ('customer','support')), author_id uuid not null references auth.users(id),
 message text not null check(length(message) between 1 and 3000), created_at timestamptz not null default now(),
 request_key uuid not null, unique(ticket_id,request_key)
);
create index tickets_user on vmv_commercial.tickets(user_id,updated_at desc);
create index tickets_queue on vmv_commercial.tickets(state,created_at);
create function vmv_commercial.open_ticket(p_user uuid,p_request uuid,p_job uuid,p_category text,p_subject text,p_message text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t vmv_commercial.tickets%rowtype;
begin
 perform 1 from vmv_commercial.accounts where user_id=p_user for update;
 if not found then raise exception 'account_required';end if;
 if p_job is not null and not exists(select 1 from vmv_commercial.jobs where id=p_job and user_id=p_user) then raise exception 'job_not_found';end if;
 select * into t from vmv_commercial.tickets where user_id=p_user and request_key=p_request;
 if found then
 if t.job_id is distinct from p_job or t.category is distinct from p_category or t.subject is distinct from p_subject or not exists(select 1 from vmv_commercial.ticket_messages where ticket_id=t.id and request_key=p_request and message=p_message) then raise exception 'idempotency_conflict';end if;
 return t.id;end if;
 if (select count(*) from vmv_commercial.tickets where user_id=p_user and created_at>now()-interval '24 hours')>=5 then raise exception 'ticket_limit';end if;
 insert into vmv_commercial.tickets(user_id,request_key,job_id,category,subject) values(p_user,p_request,p_job,p_category,p_subject) returning * into t;
 insert into vmv_commercial.ticket_messages(ticket_id,author_role,author_id,message,request_key) values(t.id,'customer',p_user,p_message,p_request);
 return t.id;
end $$;
create table vmv_commercial.social_connections(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references vmv_commercial.accounts(user_id),
 platform text not null check(platform in ('youtube','facebook')), destination_id text not null,
 display_name text not null, encrypted_grant text not null, scope text[] not null,
 revoked_at timestamptz, verified_at timestamptz not null, unique(user_id,platform,destination_id)
);
create table vmv_commercial.social_limits(
 platform text primary key check(platform in ('youtube','facebook')),
 enabled boolean not null default false, user_daily integer not null check(user_daily between 0 and 10),
 destination_daily integer not null check(destination_daily between 0 and 10),
 global_daily integer not null default 0 check(global_daily>=0)
);
insert into vmv_commercial.social_limits(platform,user_daily,destination_daily) values('youtube',2,2),('facebook',3,3);
create table vmv_commercial.social_publications(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references vmv_commercial.accounts(user_id),
 connection_id uuid not null references vmv_commercial.social_connections(id), job_id uuid not null references vmv_commercial.jobs(id),
 platform text not null, destination_id text not null, request_key uuid not null, media_sha256 text not null,
 approval_hash text not null, spec jsonb not null, publish_at timestamptz not null,
 state text not null default 'approved' check(state in ('approved','dispatching','scheduled','published','failed','review_required','canceled')),
 provider_id text, created_at timestamptz not null default now(),
 unique(user_id,request_key), unique(platform,destination_id,media_sha256)
);
create index social_schedule on vmv_commercial.social_publications(platform,publish_at,state);
create function vmv_commercial.approve_publication(p_user uuid,p_request uuid,p_connection uuid,p_job uuid,p_hash text,p_media text,p_spec jsonb,p_when timestamptz)
returns uuid language plpgsql security invoker set search_path='' as $$
declare c vmv_commercial.social_connections%rowtype;l vmv_commercial.social_limits%rowtype;
 j vmv_commercial.jobs%rowtype;p vmv_commercial.social_publications%rowtype;day_start timestamptz;
begin
 select * into c from vmv_commercial.social_connections where id=p_connection and user_id=p_user;
 if not found then raise exception 'connection_not_found';end if;
 select * into l from vmv_commercial.social_limits where platform=c.platform for update;
 perform 1 from vmv_commercial.accounts where user_id=p_user and enabled for update;
 if not found then raise exception 'account_disabled';end if;
 select * into c from vmv_commercial.social_connections where id=p_connection and user_id=p_user and revoked_at is null for update;
 if not found then raise exception 'connection_revoked';end if;
 select * into p from vmv_commercial.social_publications where user_id=p_user and request_key=p_request;
 if found then if p.approval_hash is distinct from p_hash or p.spec is distinct from p_spec then raise exception 'idempotency_conflict';end if;return p.id;end if;
 if not l.enabled then raise exception 'social_beta_unavailable';end if;
 if p_when is null or p_when<now() or p_when>now()+interval '30 days' then raise exception 'schedule_out_of_range';end if;
 select * into j from vmv_commercial.jobs where id=p_job and user_id=p_user and state='ready' and media_verified_at is not null;
 if not found or j.media_sha256 is distinct from p_media or p_media is null then raise exception 'media_not_verified';end if;
 if p_spec->>'platform' is distinct from c.platform or p_spec->>'jobId' is distinct from p_job::text or p_spec->>'connectionId' is distinct from p_connection::text or p_spec->>'mediaSha256' is distinct from p_media or p_spec->>'confirmed' is distinct from 'true' or p_spec->>'rightsConfirmed' is distinct from 'true' or p_spec->>'platformTermsAccepted' is distinct from 'true' then raise exception 'approval_required';end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then raise exception 'invalid_approval';end if;
 day_start:=date_trunc('day',p_when at time zone 'UTC') at time zone 'UTC';
 -- Quotas here are scheduled-day quotas, not external API dispatch quotas.
 if (select count(*) from vmv_commercial.social_publications where platform=c.platform and user_id=p_user and publish_at>=day_start and publish_at<day_start+interval '1 day' and state<>'canceled')>=l.user_daily then raise exception 'user_daily_limit';end if;
 if (select count(*) from vmv_commercial.social_publications where platform=c.platform and destination_id=c.destination_id and publish_at>=day_start and publish_at<day_start+interval '1 day' and state<>'canceled')>=l.destination_daily then raise exception 'destination_daily_limit';end if;
 if (select count(*) from vmv_commercial.social_publications where platform=c.platform and publish_at>=day_start and publish_at<day_start+interval '1 day' and state<>'canceled')>=l.global_daily then raise exception 'global_daily_limit';end if;
 insert into vmv_commercial.social_publications(user_id,connection_id,job_id,platform,destination_id,request_key,media_sha256,approval_hash,spec,publish_at) values(p_user,p_connection,p_job,c.platform,c.destination_id,p_request,p_media,p_hash,p_spec,p_when) returning * into p;
 return p.id;
end $$;
create function vmv_commercial.renew_lease(p_job uuid,p_lease uuid) returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update vmv_commercial.jobs set lease_until=now()+interval '15 minutes' where id=p_job and state='working' and lease_token=p_lease and lease_until>now();
 return found;
end $$;
alter table vmv_commercial.billing_prices enable row level security;
alter table vmv_commercial.checkout_intents enable row level security;
alter table vmv_commercial.payment_receipts enable row level security;
alter table vmv_commercial.tickets enable row level security;
alter table vmv_commercial.ticket_messages enable row level security;
alter table vmv_commercial.social_connections enable row level security;
alter table vmv_commercial.social_limits enable row level security;
alter table vmv_commercial.social_publications enable row level security;
revoke all on all tables in schema vmv_commercial from public,anon,authenticated;
grant select,insert,update,delete on all tables in schema vmv_commercial to service_role;
revoke all on all functions in schema vmv_commercial from public,anon,authenticated;
grant execute on all functions in schema vmv_commercial to service_role;
commit;
