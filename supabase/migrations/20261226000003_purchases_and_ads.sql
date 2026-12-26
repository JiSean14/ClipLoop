-- One pack for each store transaction, whoever restores it. False when it was already used or refunded.
create function private.add_pack(
  person uuid, transaction_id text, scrambled text, test boolean, at timestamptz default now()
) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform private.lock_person(person);
  insert into private.used_purchases (scrambled_id) values (scrambled) on conflict do nothing;
  if not found then return false; end if;
  insert into private.grants (user_id, kind, seconds, source_id, is_test, created_at)
    select person, 'pack', s.pack_seconds, transaction_id, test, at from private.settings s;
  update private.balances b set extra_seconds = b.extra_seconds + s.pack_seconds
    from private.settings s where b.user_id = person;
  return true;
end $$;

-- Only for a transaction that the store clearly marks as refunded. A refund that comes before its purchase
-- marks the transaction as used, so the pack is never added.
create function private.refund_pack(transaction_id text, scrambled text, at timestamptz default now()) returns void
language plpgsql set search_path = '' as $$
declare
  owner uuid;
  taken int;
begin
  insert into private.used_purchases (scrambled_id) values (scrambled) on conflict do nothing;
  loop
    select g.user_id into owner from private.grants g where g.kind = 'pack' and g.source_id = transaction_id;
    if owner is null then return; end if;
    perform private.lock_balance(owner);
    -- The pack may have moved with its guest while waiting for the lock.
    exit when exists (select from private.grants g
      where g.kind = 'pack' and g.source_id = transaction_id and g.user_id = owner);
  end loop;
  update private.grants g set refunded_at = at
    where g.kind = 'pack' and g.source_id = transaction_id and g.refunded_at is null
    returning g.seconds into taken;
  if found then
    update private.balances b set extra_seconds = greatest(0, b.extra_seconds - taken) where b.user_id = owner;
  end if;
end $$;

create function private.new_ad_ticket(person uuid, at timestamptz default now()) returns uuid
language plpgsql set search_path = '' as $$
declare ticket uuid;
begin
  perform private.lock_person(person);
  if private.is_unlimited(person, at) then perform private.refuse('subscribed'); end if;
  if private.ads_left(person, at) = 0 then perform private.refuse('ad_limit'); end if;
  insert into private.ad_tickets (user_id, created_at) values (person, at) returning id into ticket;
  return ticket;
end $$;

-- After Google's signature is checked. Each ticket and each Google transaction works once.
create function private.reward_ad(
  ticket uuid, transaction_id text, test boolean, at timestamptz default now()
) returns boolean
language plpgsql set search_path = '' as $$
declare owner uuid;
begin
  loop
    select t.user_id into owner from private.ad_tickets t where t.id = ticket;
    if owner is null then return false; end if;
    perform private.lock_balance(owner);
    exit when exists (select from private.ad_tickets t where t.id = ticket and t.user_id = owner);
  end loop;
  if private.ads_left(owner, at) = 0
    or not exists (select from private.ad_tickets t
      where t.id = ticket and t.used_at is null and t.created_at > at - interval '1 hour')
  then return false; end if;
  insert into private.grants (user_id, kind, seconds, source_id, is_test, created_at)
    select owner, 'ad', s.ad_seconds, transaction_id, test, at from private.settings s
    on conflict do nothing;
  if not found then return false; end if;
  update private.ad_tickets t set used_at = at where t.id = ticket;
  update private.balances b set extra_seconds = b.extra_seconds + s.ad_seconds
    from private.settings s where b.user_id = owner;
  return true;
end $$;
