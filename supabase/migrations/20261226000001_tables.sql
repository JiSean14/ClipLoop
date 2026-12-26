-- Everything here is in a schema that Supabase does not offer to the internet.
-- Only our server functions, which connect as the owner, can use it.
create schema private;
revoke all on schema private from public;
-- Without this, Postgres lets everyone run a new function. It counts for later ones too.
alter default privileges revoke execute on functions from public;
alter default privileges in schema private revoke all on tables from public;

-- One row. Changing an amount needs no app update.
create table private.settings (
  only_row boolean primary key default true check (only_row),
  account_free_seconds int not null default 600 check (account_free_seconds >= 0),
  guest_free_seconds int not null default 300 check (guest_free_seconds >= 0),
  ad_seconds int not null default 180 check (ad_seconds > 0),
  ads_a_month int not null default 5 check (ads_a_month >= 0),
  pack_seconds int not null default 3600 check (pack_seconds > 0)
);
insert into private.settings default values;

create table private.balances (
  user_id uuid primary key references auth.users on delete cascade,
  extra_seconds int not null default 0 check (extra_seconds >= 0),
  -- Guests only: this phone has told what it used before.
  guest_started boolean not null default false
);

create table private.free_use (
  user_id uuid not null references auth.users on delete cascade,
  month date not null check (extract(day from month) = 1),
  seconds_used int not null default 0 check (seconds_used >= 0),
  -- Guests only: what this phone had already used and watched this month. Never moves to an account.
  carried_seconds int not null default 0 check (carried_seconds >= 0),
  carried_ads int not null default 0 check (carried_ads >= 0),
  primary key (user_id, month)
);

create table private.usage (
  user_id uuid not null references auth.users on delete cascade,
  run_id uuid not null, -- Made by the phone, so sending a run twice counts once.
  seconds int not null check (seconds between 1 and 86400),
  unlimited boolean not null,
  -- What the run really took, so that a run counted for a guest and again for the account can be given back.
  from_free int not null check (from_free >= 0),
  from_extra int not null check (from_extra >= 0),
  started_at timestamptz not null,
  primary key (user_id, run_id)
);
create index on private.usage (started_at);

create table private.grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  kind text not null check (kind in ('pack', 'ad')),
  seconds int not null check (seconds > 0),
  source_id text not null, -- The store's or Google's transaction.
  is_test boolean not null,
  created_at timestamptz not null default now(),
  refunded_at timestamptz,
  unique (kind, source_id)
);
create index on private.grants (user_id);

create table private.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  store_id text not null unique,
  product text not null check (product in ('monthly', 'yearly')),
  store text not null check (store in ('apple', 'google')),
  state text not null check (state in ('active', 'ended', 'refunded')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at >= starts_at),
  will_renew boolean not null,
  is_test boolean not null
);
create index on private.subscriptions (user_id);

create table private.billing_customers (
  customer_id text primary key, -- RevenueCat's.
  user_id uuid not null references auth.users on delete cascade
);
create index on private.billing_customers (user_id);

create table private.merged_guests (
  guest_id uuid primary key references auth.users on delete cascade,
  account_id uuid not null references auth.users on delete cascade,
  merged_at timestamptz not null default now(),
  check (guest_id <> account_id)
);
create index on private.merged_guests (account_id);

-- A store transaction, scrambled with a secret key and without a user. Kept after an account is deleted,
-- so that a pack cannot be claimed twice.
create table private.used_purchases (
  scrambled_id text primary key,
  created_at timestamptz not null default now()
);

create table private.ad_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index on private.ad_tickets (user_id);

create table private.request_counts (
  who text not null, -- A person, internet address or email address, always scrambled.
  request text not null,
  since timestamptz not null, -- The start of the hour, or of the day.
  count int not null default 1,
  primary key (who, request, since)
);

-- A second lock: even with rights to a table, nobody but the owner sees a row.
do $$
declare name text;
begin
  for name in select tablename from pg_tables where schemaname = 'private' loop
    execute format('alter table private.%I enable row level security', name);
  end loop;
end $$;
