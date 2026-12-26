-- True while this person or address is within the limit for this hour, or this day (UTC).
create function private.may_ask(
  asker text, what text, most int, amount int default 1, per text default 'hour', at timestamptz default now()
) returns boolean
language sql set search_path = '' as $$
  insert into private.request_counts as c (who, request, since, count)
    values (asker, what, pg_catalog.date_trunc(per, at, 'UTC'), amount)
    on conflict (who, request, since) do update set count = c.count + excluded.count
    returning count <= most
$$;

-- Counts one email with a code, and returns how many went out this day (UTC).
create function private.count_email(at timestamptz default now()) returns int
language plpgsql set search_path = '' as $$
begin
  perform private.may_ask('everyone', 'email', 0, 1, 'day', at);
  return (select c.count from private.request_counts c
    where c.who = 'everyone' and c.request = 'email' and c.since = date_trunc('day', at, 'UTC'));
end $$;

-- Once a day. Supabase's own clean-up of guests must be off: it would also delete guests with paid minutes.
create function private.clean_up(at timestamptz default now()) returns void
language plpgsql set search_path = '' as $$
begin
  delete from private.request_counts c where c.since < at - interval '2 days';
  delete from private.ad_tickets t where t.created_at < at - interval '2 months';
  delete from private.usage u where u.started_at < at - interval '13 months';
  delete from private.free_use f where f.month < private.month_of(at - interval '13 months');
  delete from auth.users u using private.merged_guests m
    where u.id = m.guest_id and m.merged_at < at - interval '30 days';
  -- Guests not seen for 90 days who never bought anything and have no extra minutes.
  delete from auth.users u where u.is_anonymous and u.created_at < at - interval '90 days'
    and not exists (select from auth.sessions s where s.user_id = u.id
      and greatest(s.updated_at, s.refreshed_at at time zone 'UTC') > at - interval '90 days')
    and not exists (select from private.usage r where r.user_id = u.id and r.started_at > at - interval '90 days')
    and not exists (select from private.balances b where b.user_id = u.id and b.extra_seconds > 0)
    and not exists (select from private.grants g where g.user_id = u.id and g.kind = 'pack')
    and not exists (select from private.subscriptions s where s.user_id = u.id)
    and not exists (select from private.merged_guests m where m.guest_id = u.id);
end $$;

-- Google sends a name and a photo at every sign-in. Nothing uses them, so only what signing in needs is kept.
create function private.only_needed(sent jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}') from jsonb_each(sent) e
    where e.key in ('iss', 'sub', 'provider_id', 'email', 'email_verified', 'phone_verified', 'is_private_email')
$$;

-- With the owner's rights, because Supabase's sign-in runs this and may not enter our schema itself.
create function private.forget_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'users' then
    new.raw_user_meta_data := private.only_needed(new.raw_user_meta_data);
    -- We have no passwords, but Supabase would accept one set with a borrowed phone.
    new.encrypted_password := null;
  else
    new.identity_data := private.only_needed(new.identity_data);
  end if;
  return new;
end $$;

create trigger forget_profile before insert or update on auth.users
  for each row execute function private.forget_profile();
create trigger forget_profile before insert or update on auth.identities
  for each row execute function private.forget_profile();
