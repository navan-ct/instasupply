-- Every 5 minutes, pg_cron calls the expire-orders Edge Function (PLAN.md Section 4.2, step 8).
--
-- The function's URL and the shared secret it checks are read from Vault, so no secret is kept in
-- the repository. Set them once per project (see README):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<random secret>', 'cron_secret');
-- and set the same secret on the function: supabase secrets set CRON_SECRET=<random secret>

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'expire-orders',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
      || '/functions/v1/expire-orders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
