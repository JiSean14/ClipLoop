-- The rules for minutes. Each function that changes something locks that person's balance first, so it either
-- finishes completely or changes nothing. `at` is the time now, and only tests set it.
-- Errors that the app knows have the code CL001 and the app's own word as the message.

create function private.month_of(at timestamptz) returns date
language sql immutable set search_path = '' as $$
  select pg_catalog.date_trunc('month', at at time zone 'UTC')::date
$$;

create function private.refuse(word text) returns void
language plpgsql set search_path = '' as $$
begin
  raise exception using errcode = 'CL001', message = word;
end $$;

-- Refuses a deleted person, and a guest that already joined an account. Returns whether it is a guest.
create function private.check_person(person uuid) returns boolean
language plpgsql stable set search_path = '' as $$
declare guest boolean;
begin
  select u.is_anonymous into guest from auth.users u where u.id = person;
  if not found or exists (select from private.merged_guests m where m.guest_id = person) then
    perform private.refuse('signed_out');
  end if;
  return guest;
end $$;

create function private.lock_balance(person uuid) returns void
language plpgsql set search_path = '' as $$
begin
  insert into private.balances (user_id) values (person) on conflict do nothing;
  perform from private.balances b where b.user_id = person for update;
exception when foreign_key_violation then
  perform private.refuse('signed_out');
end $$;

create function private.lock_person(person uuid) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform private.lock_balance(person);
  -- After the lock, because a merge or deletion may have finished while waiting for it.
  return private.check_person(person);
end $$;

create function private.free_allowance(guest boolean) returns int
language sql stable set search_path = '' as $$
  select case when guest then s.guest_free_seconds else s.account_free_seconds end from private.settings s
$$;

create function private.free_left(person uuid, guest boolean, in_month date) returns int
language sql stable set search_path = '' as $$
  select greatest(0, private.free_allowance(guest) - coalesce(
    (select f.seconds_used + f.carried_seconds from private.free_use f
      where f.user_id = person and f.month = in_month), 0))
$$;

create function private.ads_left(person uuid, at timestamptz) returns int
language sql stable set search_path = '' as $$
  select greatest(0, s.ads_a_month
    - (select count(*) from private.ad_tickets t
        where t.user_id = person and private.month_of(t.used_at) = private.month_of(at))::int
    - coalesce((select f.carried_ads from private.free_use f
        where f.user_id = person and f.month = private.month_of(at)), 0))
  from private.settings s
$$;

create function private.is_unlimited(person uuid, at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select exists (select from private.subscriptions s
    where s.user_id = person and s.state <> 'refunded' and s.starts_at <= at and at < s.ends_at)
$$;

-- What the app shows. The names are the app's.
create function private.balance(person uuid, at timestamptz default now()) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  guest boolean := private.check_person(person);
  this_month date := private.month_of(at);
  plan private.subscriptions;
begin
  select * into plan from private.subscriptions s
    where s.user_id = person and s.state <> 'refunded' and s.starts_at <= at and at < s.ends_at
    order by s.ends_at desc limit 1;
  return (select jsonb_build_object(
    'guest', guest,
    'freeLeft', private.free_left(person, guest, this_month),
    'extraLeft', coalesce((select b.extra_seconds from private.balances b where b.user_id = person), 0),
    'renewsAt', to_char(this_month + interval '1 month', 'YYYY-MM-DD"T00:00:00Z"'),
    'unlimitedUntil', to_char(plan.ends_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'willRenew', coalesce(plan.will_renew, false),
    'subscriptionStore', plan.store,
    'adsLeft', private.ads_left(person, at),
    'adSeconds', s.ad_seconds,
    'freeAllowance', private.free_allowance(guest)) from private.settings s);
end $$;

-- The first contact of a guest, with what this phone used this month. A repeat changes nothing.
create function private.guest_start(
  person uuid, guest_seconds int, other_seconds int, ads int, at timestamptz default now()
) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if not private.lock_person(person) then perform private.refuse('not_a_guest'); end if;
  -- Also right when runs came first.
  update private.balances b set guest_started = true where b.user_id = person and not b.guest_started;
  if found then
    insert into private.free_use as f (user_id, month, seconds_used, carried_seconds, carried_ads)
      select person, private.month_of(at), least(guest_seconds, s.guest_free_seconds), other_seconds, ads
      from private.settings s
      on conflict (user_id, month) do update set
        seconds_used = least(f.seconds_used + guest_seconds, private.free_allowance(true)),
        carried_seconds = excluded.carried_seconds,
        carried_ads = excluded.carried_ads;
  end if;
  return private.balance(person, at);
end $$;

-- Takes one run from the month it started in, free minutes first.
create function private.record_run(
  person uuid, guest boolean, run uuid, length int, started timestamptz, at timestamptz
) returns void
language plpgsql set search_path = '' as $$
declare
  -- A date in the future, or too old, counts as now.
  counted timestamptz := case when started > at or started < at - interval '12 months' then at else started end;
  covered boolean := private.is_unlimited(person, counted);
  free int := 0;
  extra int := 0;
begin
  if exists (select from private.usage u where u.user_id = person and u.run_id = run) then return; end if;
  if not covered then
    free := least(length, private.free_left(person, guest, private.month_of(counted)));
    select least(length - free, b.extra_seconds) into extra from private.balances b where b.user_id = person;
    insert into private.free_use as f (user_id, month, seconds_used)
      values (person, private.month_of(counted), free)
      on conflict (user_id, month) do update set seconds_used = f.seconds_used + excluded.seconds_used;
    update private.balances b set extra_seconds = b.extra_seconds - extra where b.user_id = person;
  end if;
  insert into private.usage (user_id, run_id, seconds, unlimited, from_free, from_extra, started_at)
    values (person, run, length, covered, free, extra, counted);
end $$;

-- `runs` is a list the server has already checked: [{ id, seconds, startedAt }].
create function private.record_usage(person uuid, runs jsonb, at timestamptz default now()) returns jsonb
language plpgsql set search_path = '' as $$
declare
  guest boolean := private.lock_person(person);
  run record;
begin
  -- The earliest first, as they happened, whatever order they were sent in.
  for run in
    select r.id, r.seconds, r."startedAt" as started
      from jsonb_to_recordset(runs) as r(id uuid, seconds int, "startedAt" timestamptz)
      order by r."startedAt", r.id
  loop
    perform private.record_run(person, guest, run.id, run.seconds, run.started, at);
  end loop;
  return private.balance(person, at);
end $$;

-- Moves everything a guest has to the account, once. Repeating it gives the same answer.
create function private.merge_guest(account uuid, guest uuid, at timestamptz default now()) returns jsonb
language plpgsql set search_path = '' as $$
declare
  joined uuid;
  twice record;
  back_extra int;
  too_many int;
begin
  if private.lock_person(account) then perform private.refuse('not_a_guest'); end if;
  -- "Signed out" would be about the account that asks, and that is fine.
  begin
    perform private.lock_balance(guest);
  exception when sqlstate 'CL001' then
    perform private.refuse('not_a_guest');
  end;
  select m.account_id into joined from private.merged_guests m where m.guest_id = guest;
  if joined = account then return private.balance(account, at); end if;
  if joined is not null or not private.check_person(guest) then perform private.refuse('not_a_guest'); end if;

  -- A run that both sent was taken twice, so the guest gets its part back first, but no more than the account paid.
  for twice in
    delete from private.usage g using private.usage a
      where g.user_id = guest and a.user_id = account and g.run_id = a.run_id
      returning g.*, a.from_free + a.from_extra as paid
  loop
    back_extra := least(twice.from_extra, twice.paid);
    update private.free_use f set seconds_used = f.seconds_used - least(twice.from_free, twice.paid - back_extra)
      where f.user_id = guest and f.month = private.month_of(twice.started_at);
    update private.balances b set extra_seconds = b.extra_seconds + back_extra where b.user_id = guest;
  end loop;

  -- Ads above the month's limit, watched under several names, bring nothing.
  select coalesce(sum(least(m.theirs, greatest(0, m.ads - s.ads_a_month))), 0) into too_many
    from private.settings s, (
      select count(*) as ads, count(*) filter (where t.user_id = guest) as theirs from private.ad_tickets t
        where t.user_id in (account, guest) and t.used_at is not null group by private.month_of(t.used_at)) m;
  update private.balances b set extra_seconds = greatest(0, b.extra_seconds - too_many * s.ad_seconds)
    from private.settings s where b.user_id = guest;

  -- What was used as a guest counts for the account's free minutes, but never costs extra ones.
  insert into private.free_use as f (user_id, month, seconds_used)
    select account, g.month, least(g.seconds_used, private.free_allowance(false))
      from private.free_use g where g.user_id = guest
    on conflict (user_id, month) do update
      set seconds_used = greatest(f.seconds_used,
        least(f.seconds_used + excluded.seconds_used, private.free_allowance(false)));
  update private.balances b set extra_seconds = b.extra_seconds
      + (select g.extra_seconds from private.balances g where g.user_id = guest)
    where b.user_id = account;
  update private.balances b set extra_seconds = 0 where b.user_id = guest;
  delete from private.free_use f where f.user_id = guest;

  update private.usage u set user_id = account where u.user_id = guest;
  update private.grants g set user_id = account where g.user_id = guest;
  update private.subscriptions s set user_id = account where s.user_id = guest;
  update private.ad_tickets t set user_id = account where t.user_id = guest;
  update private.billing_customers c set user_id = account where c.user_id = guest;
  insert into private.merged_guests (guest_id, account_id, merged_at) values (guest, account, at);
  return private.balance(account, at);
end $$;

-- Deletes the person and every guest that joined them. Returns their RevenueCat customers, to be deleted there.
create function private.delete_person(person uuid) returns text[]
language plpgsql set search_path = '' as $$
declare
  gone uuid[];
  emails text[];
  customers text[];
begin
  perform private.lock_person(person);
  gone := array(select m.guest_id from private.merged_guests m where m.account_id = person) || person;
  customers := array(select c.customer_id from private.billing_customers c where c.user_id = any(gone));
  emails := array(select lower(u.email) from auth.users u where u.id = any(gone) and u.email <> '');
  -- Supabase does not link these two to the person. The log should be off, but may hold older rows.
  delete from auth.flow_state f where f.user_id = any(gone);
  delete from auth.audit_log_entries a
    where exists (select from unnest(gone::text[] || emails) trace where position(trace in lower(a.payload::text)) > 0);
  delete from auth.users u where u.id = any(gone);
  return customers;
end $$;
