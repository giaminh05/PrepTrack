# PrepTrack MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver an installable PWA for daily counts, Norcross prep and per-jar labels, delivery to Duluth, expiry disposal, and manager stock alerts.

**Architecture:** A static HTTPS PWA calls a Supabase Edge gateway using individual Auth sessions. PostgreSQL commits verified inventory operations with audits and paired movements. A scheduled Edge worker sends Web Push, and Android handles physical label printing on the store network.

**Tech Stack:** Node 24.22.3 LTS, npm 11.19.1, React 19.3.1, TypeScript 6.0.3, Vite 8.4.2, Supabase Free with PostgreSQL 17 as the local target, Deno-compatible Edge Functions, and Cloudflare Workers Static Assets Free.

**Spec:** [Owner-approved architecture and acceptance criteria](../specs/2026-12-08-preptrack-free-first-design.md).

## Global constraints

- Build around PT-01 through PT-08 and the owner-approved USD 0 monthly application services budget. Check quota and target before creating a dedicated hosted project. Treat the existing reservation app as an independent system.
- Staff read both stores and submit counts for their active roster locations. Norcross produces prep. Managers assign work, set thresholds, and reconcile. The assigned courier posts actual quantities after leaving goods at Duluth.
- New jar labels use preparation date plus seven calendar days and remain usable through that date in the local store timezone. Save work in progress locally during short outages. The app reports a successful submission after confirmed database persistence.
- Use precise decimal quantities and catalog-approved conversions. Keep device drafts scoped to account and store. Keep operational data, device identifiers, and secrets outside public Git history, build artifacts, and repository CI.
- Start on a feature branch from the approved baseline. Keep the protected `repository-quality` job identifier and GitHub as the release source. Owner approval applies to merge and release. Authorize additional spend or a change in the physical printing approach separately.

## Stack and evidence

| Layer | Planned choice |
| --- | --- |
| Frontend | React and React DOM 19.3.1, Vite 8.4.2, its React plugin 6.3.1, TypeScript 6.0.3. TypeScript 6 fits the selected `typescript-eslint` peer range. Use built-in browser navigation, form and storage APIs where appropriate. |
| PWA | A native Web Manifest and Service Worker. Cache only a small public navigation fallback. Use standard HTTP caching for immutable assets and keep private API data network-only. Present an update action that preserves an open draft. |
| Database and services | Supabase CLI 3.5.0 for isolated local development. Use PostgreSQL migrations and pgTAP. Use `@supabase/supabase-js` 2.120.0 in the browser and the Edge gateway. Use `web-push` 4.0.0 to generate VAPID requests in the worker after a Deno compatibility test. Use an authenticated Cron invocation for expiry evaluation and push delivery. |
| Validation | ESLint 10.16.0 with `typescript-eslint` 8.75.0, Vitest 5.1.2, Playwright 1.65.2, Python repository checks, and an npm lockfile across local and GitHub CI. |
| Hosting | Cloudflare Workers Static Assets and Wrangler 4.171.1. Deploy the reviewed static artifact to HTTPS with controlled cache headers. Verify Supabase's hosted PostgreSQL version and matching migration behavior before pilot release. |

Evidence date is 2026-12-08. Versions and peer requirements came from npm registry metadata. Node 24 is in maintenance LTS through April 2028. The Cloud environment reports Node 24.22.3, npm 11.19.1, and Docker client and server 29.9.2. A scratch-only lockfile resolution for the chosen versions succeeded and npm audit reported zero known findings on 2026-12-08. The initial Workbox-based candidate returned four moderate dependency findings and was replaced with native Web APIs. Verify app build, Deno package loading, migration compatibility, and the final committed lockfile advisory report during the relevant tasks. Verify the local and hosted Postgres majors before provisioning migrations. The connector reported one Free organization and one visible active project. Confirm account creation rights and the available slot on the target organization. [Node release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) · [Supabase Edge dependencies](https://supabase.com/docs/guides/functions/dependencies) · [Free plan](https://supabase.com/docs/guides/platform/billing-on-supabase) · [Static asset billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [Static asset headers](https://developers.cloudflare.com/workers/static-assets/headers/)

## File and interface map

| Files | Responsibility |
| --- | --- |
| `package.json`, `package-lock.json`, `.node-version`, `vite.config.ts`, `tsconfig.json`, `eslint.config.js` | Pinned app toolchain, checks, static build and PWA configuration. |
| `src/App.tsx`, `src/app.css`, `src/registerWorker.ts`, `public/sw.js`, `public/offline.html`, `public/manifest.webmanifest`, `public/_headers`, `wrangler.jsonc` | Phone-first shell, view navigation, install/update, push display, and host headers. |
| `src/auth/session.ts`, `src/data/api.ts`, `src/features/{inventory,count,prep,transfer,alerts}` | Sign-in and store context, request API, and workflow UI. |
| `supabase/functions/_shared/contracts.ts`, `supabase/functions/inventory/{index.ts,deno.json}` | Shared frontend-safe types and authenticated command gateway. |
| `supabase/config.toml`, `supabase/migrations/`, `supabase/seed.sql`, `supabase/tests/` | Isolated synthetic local resources, database rules and tests. Use the pinned CLI to generate migration filenames. |
| `supabase/functions/push-worker/{index.ts,deno.json}`, `tests/e2e/`, `tests/fixtures/` | Authenticated push sender, browser flows, and synthetic physical validation fixtures. |
| `.github/workflows/repository-quality.yml`, `docs/PILOT_RUNBOOK.md` | App CI, physical verification, approved export and restore, version traceability and release. |

The app sends a typed `Command<Action, Payload>` with `requestId` (UUID), `action`, and `payload` through `invoke<ApiResult<T>>(command, signal?)` in `src/data/api.ts`. Each mutation has `ApiResult<T> = {status: "committed" | "needs_review", value: T}`. Invalid data, unauthorized access, and a reused request ID with a different payload return typed errors. The gateway validates the user token and passes a verified actor to service-only `api.run_command(actor_id uuid, request_id uuid, action text, payload jsonb) returns jsonb`. The transaction checks current membership, revision and action privileges. Individual operations follow the contracts below.

Use ISO `YYYY-MM-DD` for civil dates, ISO UTC timestamps for event instants, and decimal strings for quantities. Store quantities as `numeric(24,9)`. Use `Quantity = {value: string, unitId: string}` and `StockKey = {storeId: string, itemId: string, areaId: string | null, jarId: string | null}`. Store operation, actor, original quantity and unit, affected stock keys, timestamps and linked corrections in the audit trail.

## Review focus

- A count captured before delivery enters review for the affected line and preserves the posted destination balance. Tasks 3 and 5.
- A repeated delivery posts one paired movement. A changed payload under the same request ID is rejected. Task 5.
- A jar dated November 25 becomes expired at midnight starting December 3 in the branch timezone and a disposal retry affects physical inventory once. Task 4.
- Revocation takes effect against retained sessions, including access on a phone shared between workers. Task 2.
- A push service outage leaves one alert with an auditable retry, and recovery above threshold rearms the next low episode. Task 6.

---

### Task 1 — Reproducible PWA foundation

**Files:** Create the toolchain, PWA and static host files above, `src/main.tsx`, `tests/e2e/shell.spec.ts`, and `playwright.config.ts`. Modify `.gitignore` and `.github/workflows/repository-quality.yml`. Use the existing Phase 0 validator and tests.

**Interfaces:** `App()` mounts the shell with `Tồn kho`, `Kiểm kê`, `Làm mẻ`, and `Giao hàng` entry points. `readStoreSelection(): string | null` is scoped to the signed-in account once Task 2 connects it. Register `public/sw.js` through `src/registerWorker.ts` with an update path that waits for a safe reload. A same-origin navigation can display the public fallback after a network failure. Serve `/sw.js` with revalidation and hashed assets with immutable cache headers.

- [ ] Add `shell has touch navigation, a manifest and a versioned worker`. Assert `await expect(page.getByRole('link', {name: 'Kiểm kê'})).toBeVisible()`, the manifest has `display: "standalone"`, and a private API reply never appears in Cache Storage.
- [ ] Run `npm run test:e2e -- shell.spec.ts` and observe the missing shell or manifest failure after creating the minimal test runner configuration.
- [ ] Implement the shell, phone-first CSS, icons, manifest, static host config, public headers, and cache/update rules. Use keyboard-focus-visible controls, readable tap targets, Vietnamese action labels, and status text with color as reinforcement.
- [ ] Run `npm ci`, `npm run check:app` (lint, typecheck, Vitest and build), `npm run test:e2e -- shell.spec.ts`, and npm audit on the resolved lock. Extend the existing CI job with pinned dependencies and the same commands. Inspect the build output for privileged environment values.
- [ ] Commit the runnable foundation and CI together.

### Task 2 — Staff identity, catalog and inventory read

**Files:** Create `supabase/config.toml`, `supabase/seed.sql`, `supabase/migrations/`, `supabase/tests/identity_inventory.test.sql`, `supabase/functions/inventory/index.ts`, `supabase/functions/inventory/deno.json`, `supabase/functions/_shared/contracts.ts`, `src/auth/session.ts`, `src/data/api.ts`, `src/features/inventory/InventoryPage.tsx`, and `tests/e2e/session.spec.ts`.

**Interfaces:** Define `read_context` and `read_inventory`. Context returns authenticated user ID, role, roster stores and their timezones. Use synthetic sign-in fixtures in browser tests. Inventory returns both permitted stores' physical and usable totals, pending lines, and latest actual count time for each item. Supabase Auth handles sign-in. Identity comes from the verified session. Read and write RPCs require active membership and action-specific grants in the transaction. The elevated gateway key stays in the server secret store. Enroll and recover pilot accounts through an authorized manager/operator flow.

- [ ] Add pgTAP and browser tests. Assert `read_inventory` returns both stores for active staff, the centralized authorization rule denies the `set_threshold` action to staff, revoked membership is denied on the next request even with the old session, and `expect(draftOwnerAfterSwitch).toBe(nextUserId)` for the empty or newly created draft on a shared device.
- [ ] Start the isolated local Supabase stack after checking CLI help. Run `npm exec -- supabase test db` and `npm run test:e2e -- session.spec.ts` and observe missing functions/routes.
- [ ] Add private tables for catalog, sites, areas, unit conversions, membership, ledger, balances and audit. Expose narrowly granted service-only RPCs via the gateway. Set private response cache headers and restrict trusted origins. Use approved production account enrollment only during Task 7.
- [ ] Re-run the pgTAP and browser tests. Validate both anonymous/private-data denial and manager/staff authorization from the normal app entry point. Record a confirmed synthetic migration reset.
- [ ] Commit identity and inventory read.

### Task 3 — Counts, drafts and reconciliation

**Files:** Create `src/features/count/CountPage.tsx`, `src/features/count/draftStore.ts`, `src/features/count/countContract.ts`, `supabase/tests/counts.test.sql`, and `tests/e2e/counts.spec.ts`. Append a generated migration in `supabase/migrations/` and extend `contracts.ts` and the gateway.

**Interfaces:** `submit_count` accepts `{storeId, businessDate, lines: CountLine[]}`. Each `CountLine` carries `StockKey`, `observedAt`, `basisRevision`, `state: "counted" | "uncounted" | "needs_review"`, and quantity when known. Zero is an explicit counted quantity. `reconcile_count` takes `{lineId, finalQuantity, observedAt, reason}` and requires a manager. `loadDraft(accountId, storeId, businessDate)` and `saveDraft(accountId, storeId, businessDate, draft)` use IndexedDB and keep revisions for retries.

- [ ] Assert a blank and a counted zero remain distinguishable, `8 US qt + 10 L` evaluates to `17.570823568 L` with the catalog-approved factor, and a count based on a superseded stock revision becomes `needs_review` while the newer `4 L` balance remains usable. Seed the newer revision directly for these count tests and test the complete delivery conflict through the API in Task 5. Browser-test interrupted submission with a retained draft and one submitted report after retry.
- [ ] Run `npm exec -- supabase test db` and `npm run test:e2e -- counts.spec.ts`. Verify failures correspond to the missing workflow.
- [ ] Implement count-by-location sections, multiple lots per item, explicit missing/review states and final review before send. Commit clear lines and preserve disputed observations. Compare line revision and open transfer reservations inside the posting transaction. Reconciliation requires a later observation or verified evidence and a linked audit adjustment.
- [ ] Re-run the tests and confirm the online acknowledgement follows the transaction. Measure draft isolation and freshness display in the integrated flow.
- [ ] Commit counts and draft recovery.

### Task 4 — Prep, expiry, disposal and Android print view

**Files:** Create `src/features/prep/PrepPage.tsx`, `src/features/prep/JarLabel.tsx`, `src/features/prep/label-print.css`, `tests/e2e/label.spec.ts`, `supabase/tests/prep_expiry.test.sql`, and `tests/fixtures/print-calibration.md`. Append a generated migration. Extend gateway contracts for prep and waste.

**Interfaces:** `assign_prep` takes `{itemId, assignedUserId, quantity}` for Norcross. `finish_prep` takes `{jobId, preparedOn, jars: {quantity: Quantity}[]}`, records the verified actual actor, and returns each `JarLabelData` with `id, itemName, makerName, quantity, preparedOn, useBy, jarRef`. `report_jar` takes `{jarId, disposition: "expired_disposed" | "needs_review", quantity, reason}`. The manager resolves review using `resolve_jar({jarId, resolution, preparedOn, useBy, quantity, reason})`. Resolution is `confirm_dates` or `dispose`. The selected resolution requires verified original dates or actual disposal quantity respectively. The read-only label view opens the device print UI from a user tap.

- [ ] Assert `finish_prep` for `2026-11-25` and jars `3 L` and `2 L` returns `useBy: "2026-12-02"` for both. Assert `2026-12-02 23:59:59` local is usable and `2026-12-03 00:00:00` local is expired. Replaying a `2 L` disposal produces one physical movement and one event for the manager.
- [ ] Add `one synthetic jar yields one page`. Assert item, maker, amount and both dates are present, Chromium print-preview PDF geometry is `162 × 90 pt` (2.25 × 1.25 inches) within one point on each axis, and reprint does not invoke a stock mutation. Run `npm exec -- supabase test db` and `npm run test:e2e -- label.spec.ts` and observe the missing implementation failures.
- [ ] Implement prep at Norcross, immutable jar identity and dates, per-jar expiry/disposal handling, and calibration label with safe margins. Apply `@page` size `2.25in 1.25in` as the starting Chowbus profile. Print from the saved jar, use readable text and include a compact jar reference.
- [ ] Re-run automated tests. Begin the authorized physical print test when a phone and the active printer are available. Verify media dimensions or packaging, service detection and one label with all four required values readable. The observed printer is thermal, USB + Ethernet, ZPL, and labeled 150 mm/s. The photo shows individually cut rounded-rectangle labels. Confirm manufacturer/model, DPI and Android print-service compatibility independently of the catalog reference. Evaluate a supported compatible print path with the owner if Android's system flow fails.
- [ ] Commit prep, expiry, and label layout with bench evidence and the physical verification status in the runbook.

### Task 5 — Manager transfer and actual delivery

**Files:** Create `src/features/transfer/TransferPage.tsx`, `supabase/tests/transfers.test.sql`, `tests/e2e/delivery.spec.ts`, and append an isolated migration. Extend `contracts.ts` and the gateway.

**Interfaces:** `create_trip({originId, destinationId, courierId, lines})` reserves plan quantities. `record_delivery({tripId, actualLines, deliveredAt})` is restricted to the assigned courier. Each actual line has `itemId, sourceJarId, quantity, destinationAreaId`, with jar ID optional for goods that have no prep lot. `resolve_delivery({tripId, observedSource, reason})` and `cancel_trip({tripId, reason})` are manager actions. Generated child jars carry original batch dates when splitting a container.

- [ ] Assert an actual `3 L` with an initial Duluth balance of `1 L` adjusts Norcross by `-3 L` and Duluth to `4 L` atomically. Assert an identical retry yields the original response and a different payload under the same request ID yields conflict. Test concurrent completion, canceled reservation, partial actual delivery, prior count overlap, and a source balance conflict with a persisted `needs_review` report.
- [ ] Run `npm exec -- supabase test db` and `npm run test:e2e -- delivery.spec.ts` and observe the missing transfer behavior.
- [ ] Implement the manager assignment screen and courier confirmation screen. Lock affected stock keys in deterministic order. A single commit posts both ledgers after rechecking source balance, reservation and actor. Release unused reservation when closing the trip. Provide manager reconciliation and preserve the original reported quantities.
- [ ] Re-run transfer, count, and identity tests. Confirm the courier can see the committed delivery and its actual quantities from Android-size UI.
- [ ] Commit transfers and recovery flows.

### Task 6 — Threshold episodes and phone notification

**Files:** Create `src/features/alerts/AlertsPage.tsx`, `src/features/alerts/pushSubscriptions.ts`, `supabase/functions/push-worker/index.ts`, `supabase/functions/push-worker/deno.json`, `supabase/tests/alerts.test.sql`, and `tests/e2e/alerts.spec.ts`. Append a generated migration and extend `public/sw.js`.

**Interfaces:** `set_threshold({itemId, scope, quantity})` accepts `scope: "norcross" | "duluth" | "combined"`. `register_push({endpoint, p256dh, auth})` binds the current opted-in manager and device. `disable_push({subscriptionId})` removes the association. `evaluate_alerts(as_of timestamptz)` writes durable episode and queue entries. `deliverPendingPush(now, limit)` claims pending rows and records the result. Browser data contains a public VAPID key. Worker secrets provide the signing key and trusted job authentication.

- [ ] Assert a Duluth `1 L` threshold crossing with Norcross at `6 L` sends one Duluth episode, shows `7 L` combined, and a later recovery then fall starts one new episode. Assert simulated push failure retains one episode and a retryable send. Assert recipient revocation blocks a send, and unsubscribed or expired endpoints are retired. Test store expiry around midnight and re-evaluation without app traffic.
- [ ] Run `npm exec -- supabase test db`, the push worker's Deno tests, and `npm run test:e2e -- alerts.spec.ts` to observe missing processing.
- [ ] Implement verified-recipient Web Push, expiry and delivery scheduling, and alert readback. Use the same stable alert tag on retry to avoid duplicate displayed notifications. Validate HTTPS provider origins for push endpoints and keep redirects out of the sender path. Restrict the worker to authenticated scheduler calls. Cap batch size, record retries and inspect jobs and failures. Test the pinned library's API/encryption in the local Supabase Edge runtime before enabling the worker.
- [ ] Re-run all alert tests. Verify notification permission and app-closed behavior on actual Android and installed iOS with isolated test data. Target evaluation within five minutes and measure phone delivery separately.
- [ ] Commit push and alert controls.

### Task 7 — Release preparation and free-tier pilot

**Files:** Create `docs/PILOT_RUNBOOK.md` and `tests/e2e/pilot-flow.spec.ts`. Update `docs/PROJECT_STATUS.md`, `docs/KNOWN_ISSUES.md` and operational verification records as evidence arrives. Keep production access and data in separately authorized services.

**Interfaces:** GitHub source SHA, exact asset digest, deployed version, schema history, designated backup owner, last export and last measured restore are the release record. The pilot uses downloadable, encrypted backups in an approved private destination with access scoped to the recovery operator.

- [ ] Add a complete synthetic scenario. Assert count, prep, actual delivery, alert and disposal appear in named histories, e.g. `expect(deliveredToDuluth).toBe('4 L')` after the `3 L` trip and earlier `1 L` count. Exercise mobile touch targets, reconnect, protected data, service worker update, old count conflict, concurrent posting, and a failed/retried operation.
- [ ] Run full Python checks, `npm run check:app`, `npm exec -- supabase test db`, the Edge runtime checks and `npm run test:e2e` in a fresh checkout. Collect CI results for the exact reviewed PR head, including dependency audit and applicable scanning.
- [ ] Confirm the target Free capacity, enabled access, deployed database version and HTTPS asset headers. Authorize a release after validating the actual Android print path, actual manager notifications, capacity monitoring, and backup/restore readback in an isolated environment. Compare the `500 MB` database budget and documented pause behavior with observed pilot use. Measure the proposed two-second p95 count submission target at five concurrent users with a 100-line representative fixture.
- [ ] Write recovery steps for reconnecting or restoring a paused Free project, approving compatible code rollback with schema state, and restoring encrypted data in isolation. Rebuild the reviewed source to verify its digest. Use a first verified count in each store when switching operational data.
- [ ] Commit reproducible runbook evidence and record the owner decision before releasing. Capture the actual post-release health, access checks and critical workflow readback after an authorized deployment.

## Requirement coverage

| Requirement | Delivery task |
| --- | --- |
| PT-01 staff identity and permissions | 2, with mutation authorization verified again in 3 through 6 |
| PT-02 counts and corresponding lot observations | 3 and 7 |
| PT-03 Norcross prep, jars and expiry calculation | 4 and 7 |
| PT-04 actual inter-store delivery and reconciliation | 5 and 7 |
| PT-05 stocks and threshold notification | 2, 6 and 7 |
| PT-06 expired jar disposal and manager awareness | 4, 6 and 7 |
| PT-07 Android label printing | 4 and 7 |
| PT-08 interruption and draft recovery | 1, 3 and 7 |

## Current execution checks

A label image establishes the physical format, while the equipment sticker establishes USB, Ethernet and ZPL support. The sticker's barcode identifies the unit serial, so actual manufacturer model, print DPI, Android driver recognition and roll dimensions remain physical checks. Synthetic label rendering and stock workflows can advance independently of the device test. Track exact outcomes in the pilot runbook. [Chowbus label dimensions](https://intercom.help/chowbus-pos/en/articles/10346047-printer-related-faqs) · [Android browser printing](https://support.google.com/chrome/answer/1069693?co=GENIE.Platform%3DAndroid) · [Chromium communication limits](https://developer.chrome.com/docs/iwa/direct-sockets)
