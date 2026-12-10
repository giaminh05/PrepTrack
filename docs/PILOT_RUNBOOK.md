# PrepTrack pilot runbook

The pilot uses two store accounts and a separate manager account in a dedicated Supabase Free project with static HTTPS hosting. Operational data belongs in the authorized PrepTrack project. Release and shared branch merge require the owner's approval.

## Developer verification

Use Node from `.node-version`, npm 11.19.1, Docker, and a supported Chromium. Use the npm lockfile.

```sh
npm ci
python3 -m unittest discover -s tests -v
python3 scripts/check_repository.py
npm run check:app
python3 scripts/test_database.py
npm exec -- playwright install chromium
npm run test:e2e
```

Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to the absolute binary path when using a compatible installed Chromium. The SQL runner creates a disposable PostgreSQL 17 container, applies the committed migrations, and checks authorization, count and delivery reconciliation, expiry, disposal, concurrent delivery retries and push revocation. Browser tests use synthetic identity and HTTP fixtures, including a pilot scenario backed by the migrated PostgreSQL database and a lost-response retry after reloading. The production Edge functions provide the normal API. The physical printer and operating-system push reception require a store-device check.

## Local Supabase and account setup

Use the approved Supabase CLI on a developer environment with a writable CLI configuration directory. In the hosted Cloud workspace, the CLI needs its home configuration and exits if that location is read-only. The PostgreSQL test runner remains usable in that environment.

Check the CLI help and start the local stack. Serve `inventory` using `supabase functions serve` with a local ignored environment file containing `PREPTRACK_ALLOWED_ORIGINS=http://localhost:5173` and a separate development `PREPTRACK_PIN_KEY`. Copy `.env.example` into an ignored `.env.local`, enter the local API URL and publishable key, and run `npm run dev`. The isolated fixture logins are `manager@preptrack.test`, `norcross@preptrack.test`, and `duluth@preptrack.test` with the shared synthetic password `preptrack-local-fixture`. Create an employee PIN using the manager's local session.

For the live pilot, use Supabase Auth to provision Norcross, Duluth, and the named manager. Map the two phone identities to their locations in `prep.store_accounts`. Enroll the manager in `prep.members` with the manager role and both store IDs. From their own session, the manager creates employee records and PINs. Employees enter their own PIN when completing a count, batch, delivery, or disposal on a store phone. Verify PIN reset and revocation, and disable the store mapping and revoke its Auth sessions if a phone is lost. Run an initial verified count in both stores under America/New_York business dates.

## Free project, deployment and push

Confirm a Free project slot, account creation access, and owner-approved private backup custody. Use the project's own Auth and database. Apply the versioned SQL through the reviewed migration path and verify intended grants and roles. Use only the publishable browser key with the PWA build.

Apply `20261210000100_count_details.sql` before serving the submitted-count dialog. It reads existing observations and adds a scoped command for one report. Earlier app versions remain compatible with the updated command and report summaries.

Apply `20261210000200_shared_store_phones.sql` and `20261210000300_scope_store_inventory.sql` before deploying the matching inventory function and PWA. Store a random key of at least 32 bytes in the Edge-only `PREPTRACK_PIN_KEY` secret, then create employee PINs. Keep the key with approved recovery secrets. A changed key requires reissuing the PINs. Verify that accounts are provisioned by a manager or administrator and that public sign-up is disabled. Test signed-out access, each store's read scope, and the manager's combined view before cutover. Preserve the store-account and inventory restrictions during a rollback.

Apply `20261210000400_store_locations_and_frozen_packages.sql` before serving the matching count and inventory views. The migration retains legacy records and retires the common area and superseded frozen fruit units from current inventory. Review open deliveries involving retired stock before cutover. Use a verified count to establish the balances by actual location and package, and configure thresholds in the new units where needed. Verify one mixed bag and case count, an older submitted report, and the manager's combined view. Preserve the original units in movement and count records during recovery.

Apply `20261211000100_delivery_jar_references.sql` in one transaction before serving the delivery reference update. It serializes with gateway writes, derives the line order of open deliveries from their archived creation requests, and adds the printed reference to related trips. Verify a two-jar delivery with the jars entered in reverse reference order. An earlier PWA build can read the migrated schema during rollback.

Set the Edge secret `PREPTRACK_ALLOWED_ORIGINS` to the exact authorized HTTPS app origin. Use the provider's server-only role secret and scoped project credentials. Keep the VAPID private key, scheduler secret, and any database/backup credentials in approved secret storage. Expose the public VAPID key to the PWA through `VITE_PREPTRACK_VAPID_PUBLIC`. Configure `PREPTRACK_VAPID_SUBJECT`, `PREPTRACK_VAPID_PUBLIC`, `PREPTRACK_VAPID_PRIVATE` and a dedicated random `PREPTRACK_SCHEDULE_SECRET` on the push worker. Configure the two named Vault secrets referenced in [push schedule](../supabase/ops/push-schedule.sql), enable Cron and pg_net as needed, then install the five-minute job in the approved environment. Check job failures, the queue's last success, and a manager-only push subscription.

Build the reviewed Git commit with HTTPS backend settings, then record the source SHA, schema migrations, static asset digest and exact deployed version. Use the free static asset host and confirm manifest/service-worker headers. Verify Auth and a database write readback before announcing access. Test service-worker update with a saved count draft.

## Physical pilot checks

- Install the PWA using Chrome on the store Android phone and Safari on an iPhone. Verify that the account fixes the inventory view and operating store, the employee PIN identifies the counted and prepared records, and the manager's separate login can manage both stores. Enter a synthetic PIN and verify a numeric keypad, masked digits, and the absence of a native credential save prompt on both devices. Check the light layout, draft recovery, and signed-out access.
- Switch VI and EN with a count entry in progress, and verify that values survive navigation and reload. Confirm the timestamps use Georgia time on a phone configured for another timezone. Start a count before midnight and open a new count afterward. Verify both business dates.
- Use [the print calibration](../tests/fixtures/print-calibration.md) with the actual phones and Chowbus printer. The starting profile is 2.25 × 1.25 inches. Verify the media and the operating system's printer connection for each device. Record a physical label from each verified print path with readable Vietnamese text, item, maker, amount, dates and jar reference.
- Enable notifications on the manager's actual phone. Receive a Duluth low alert with the PWA closed, deliver a replenishment, and observe the next threshold crossing after recovery. Check the combined rule and expired-jar alert. Verify the lock screen displays the intended content.
- Execute count, prep, delivery, reconciliation and expiry scenarios in isolated synthetic data. Measure a 100-line count submission on store Wi-Fi with five concurrent users against the proposed two-second p95 target.
- If an agreed capability fails on the store's actual device, retain its exact test evidence for the owner before release. A paid service or a new hardware/software adapter requires its own approval.

## Backup and recovery

Confirm who holds export and restore access. Use regular encrypted exports stored in the approved private location. Verify each export and exercise a restore into an isolated database, including role and count/transfer readback. Record export schedule, retention, last valid backup and measured restore time. Track Free project database size against 500 MB and the account's pause notifications. Restore a paused project through the account path and check jobs, Auth and persisted records before resuming.

For a code rollback, choose a verified asset version compatible with the current migrations. For data problems, use the reviewed forward repair or an approved restore and record the resulting schema and data state. Complete owner-authorized release with smoke checks and verify critical workflow persistence from a separate session.
