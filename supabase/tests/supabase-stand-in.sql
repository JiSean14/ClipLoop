-- The small part of Supabase that our migrations touch, so they can be tried on a plain Postgres.
-- Copied by hand from github.com/supabase/auth, migrations. Not used on the real server.
do $$ begin
  create role anon nologin; create role authenticated nologin;
  create role supabase_auth_admin nologin;
exception when duplicate_object then null; end $$;
create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  is_anonymous boolean not null default false,
  encrypted_password varchar(255),
  raw_user_meta_data jsonb,
  raw_app_meta_data jsonb,
  created_at timestamptz not null default now()
);
create table auth.identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  provider text not null,
  provider_id text not null,
  identity_data jsonb not null
);
create table auth.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  updated_at timestamptz,
  refreshed_at timestamp
);
-- These two are not linked to the user.
create table auth.audit_log_entries (instance_id uuid, id uuid primary key, payload json, created_at timestamptz);
create table auth.flow_state (id uuid primary key, user_id uuid, provider_access_token text);
-- Supabase's sign-in works as this role, not as the owner of our schema.
grant usage on schema auth to supabase_auth_admin;
grant all on all tables in schema auth to supabase_auth_admin;
-- Supabase gives these two roles rights to anything new in `public`.
grant usage on schema public to anon, authenticated;
