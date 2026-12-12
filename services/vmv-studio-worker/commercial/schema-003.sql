-- Staging only. Apply after schema-002.sql.
begin;
create table vmv_commercial.support_staff(user_id uuid primary key references auth.users(id), enabled boolean not null default true);
alter table vmv_commercial.support_staff enable row level security;
revoke all on vmv_commercial.support_staff from public,anon,authenticated;
grant select,insert,update,delete on vmv_commercial.support_staff to service_role;
create function vmv_commercial.reply_ticket(p_actor uuid,p_ticket uuid,p_request uuid,p_message text,p_staff boolean,p_next_state text default null)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t vmv_commercial.tickets%rowtype; m vmv_commercial.ticket_messages%rowtype; r text;
begin
 if p_staff is null then raise exception 'invalid_role';end if;
 if p_staff then
  if not exists(select 1 from vmv_commercial.support_staff where user_id=p_actor and enabled) then raise exception 'forbidden';end if;r:='support';
 else r:='customer';end if;
 select * into t from vmv_commercial.tickets where id=p_ticket and (p_staff or user_id=p_actor) for update;
 if not found then raise exception 'ticket_not_found';end if;
 select * into m from vmv_commercial.ticket_messages where ticket_id=p_ticket and request_key=p_request;
 if found then
  if m.author_id is distinct from p_actor or m.message is distinct from p_message or m.author_role is distinct from r then raise exception 'idempotency_conflict';end if;
  return m.id;
 end if;
 if t.state='closed' then raise exception 'ticket_closed';end if;
 if not p_staff and p_next_state is not null then raise exception 'forbidden';end if;
 if p_staff and p_next_state is not null and p_next_state not in ('open','waiting_customer','resolved','closed') then raise exception 'invalid_status';end if;
 if (select count(*) from vmv_commercial.ticket_messages where author_id=p_actor and created_at>now()-interval '1 hour')>=30 then raise exception 'message_limit';end if;
 insert into vmv_commercial.ticket_messages(ticket_id,author_role,author_id,message,request_key) values(p_ticket,r,p_actor,p_message,p_request) returning * into m;
 update vmv_commercial.tickets set updated_at=now(),state=case when p_staff then coalesce(p_next_state,state) else 'open' end where id=p_ticket;
 return m.id;
end $$;
-- Subscription snapshots must be independently fetched from Paddle API and matched
-- to a verified customer and a server-created membership checkout. No direct browser access.
create function vmv_commercial.sync_subscription(p_event text,p_event_at timestamptz,p_intent uuid,p_customer text,p_subscription text,p_status text,p_until timestamptz,p_price text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a vmv_commercial.accounts%rowtype;i vmv_commercial.checkout_intents%rowtype;
begin
 if p_event is null or p_event_at is null or p_customer is null or p_subscription is null or p_status not in ('active','trialing','past_due','canceled','inactive') then raise exception 'invalid_subscription';end if;
 select * into i from vmv_commercial.checkout_intents where id=p_intent and customer_id=p_customer and price_id=p_price;
 if not found or not exists(select 1 from vmv_commercial.billing_prices where price_id=p_price and kind='membership') then raise exception 'unknown_checkout';end if;
 select * into a from vmv_commercial.accounts where user_id=i.user_id and paddle_customer_id=p_customer for update;
 if not found then raise exception 'wrong_customer';end if;
 if exists(select 1 from vmv_commercial.billing_events where event_id=p_event) then return false;end if;
 if a.paddle_subscription_id is not null and a.paddle_subscription_id<>p_subscription then raise exception 'subscription_requires_reconciliation';end if;
 insert into vmv_commercial.billing_events(event_id) values(p_event);
 if a.subscription_event_at is not null and a.subscription_event_at>=p_event_at then return false;end if;
 update vmv_commercial.accounts set plan='paid',paddle_subscription_id=p_subscription,subscription_state=p_status,paid_until=p_until,subscription_event_at=p_event_at where user_id=a.user_id;
 return true;
end $$;
create function vmv_commercial.finish_verified(p_job uuid,p_lease uuid,p_hash text,p_bytes bigint,p_duration numeric,p_width int,p_height int,p_audio boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare j vmv_commercial.jobs%rowtype; expected_width int;expected_height int; ok boolean;
begin
 select * into j from vmv_commercial.jobs where id=p_job;
 if not found then return false;end if;
 if j.spec->>'format'='9:16' then expected_width:=1080;expected_height:=1920;
 elsif j.spec->>'format'='16:9' then expected_width:=1920;expected_height:=1080;
 elsif j.spec->>'format'='1:1' then expected_width:=1080;expected_height:=1080;
 else raise exception 'invalid_format';end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or p_bytes is null or p_bytes<=0 or p_duration is null or p_duration::text in ('NaN','Infinity','-Infinity') or abs(p_duration-(j.spec->>'duration')::numeric)>1.0 or p_width is distinct from expected_width or p_height is distinct from expected_height or p_audio is null or ((j.spec->>'voice'<>'silent') and not p_audio) then raise exception 'technical_validation_failed';end if;
 ok:=vmv_commercial.finish(p_job,p_lease,'ready',j.user_id::text||'/'||j.id::text||'/video.mp4',null);
 if ok then update vmv_commercial.jobs set media_sha256=p_hash,media_bytes=p_bytes,media_verified_at=now() where id=p_job;end if;
 return ok;
end $$;
-- Worker adapters must call finish_verified for success. Direct table access remains
-- limited to the trusted backend and is never granted to OAuth/browser clients.
revoke all on all functions in schema vmv_commercial from public,anon,authenticated;
grant execute on all functions in schema vmv_commercial to service_role;
commit;
