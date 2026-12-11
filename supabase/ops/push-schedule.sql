-- Run on the approved PrepTrack project after adding both named Vault secrets.
select cron.schedule('preptrack-push', '*/5 * * * *', $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name='preptrack_push_url'),
    headers := jsonb_build_object('Content-Type','application/json','x-preptrack-schedule',
      (select decrypted_secret from vault.decrypted_secrets where name='preptrack_schedule_secret')),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
$job$);
