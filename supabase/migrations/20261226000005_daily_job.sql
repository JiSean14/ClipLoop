create extension if not exists pg_cron;
select cron.schedule('clean-up', '17 3 * * *', 'select private.clean_up()');
