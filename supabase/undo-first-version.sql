-- Takes out everything our first migrations added, with all minutes and purchases in it.
-- Only for a test project, or with the user's approval. Supabase's own users stay.
do $$ begin
  if exists (select from pg_extension where extname = 'pg_cron') then perform cron.unschedule('clean-up'); end if;
end $$;
drop trigger forget_profile on auth.users;
drop trigger forget_profile on auth.identities;
drop schema private cascade;
alter default privileges grant execute on functions to public;
