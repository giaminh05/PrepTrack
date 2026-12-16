# Phase 0 validation evidence

Date: 2026-12-04 (Asia/Bangkok). This record separates observed execution from intended controls. PR and hosted validation evidence are recorded below.

## Baseline

- Clean checkout with one tracked README at `bd37477311495b3bb54c63fe3e393dc144cbd3b5`; no application tests/build exist.
- Read access, main identity and runtime/registry checks: see ENVIRONMENT_AUDIT.md.
- `actions/checkout` v7.0.1 release/tag resolved through upstream GitHub API to commit `3d3c42e5aac5ba805825da76410c181273ba90b1`; the workflow pins that full SHA. Upstream README documents Node 24 and modern runner requirements; GitHub-hosted Ubuntu runner selected.

## Local checks

- Initial test-first run: FAILED to import missing `scripts.check_repository`; expected pre-implementation absence, not a behavioral assertion result.
- After implementing the validator: 11 behavioral tests PASSED using temporary synthetic repositories.
- Repository-wide validation, negative/recovered hosted runs and independent review evidence are recorded below.

## Phase 0 limitations

No app build, database, deployment, actual PWA or physical-device test is applicable yet. No GitHub enforcement or external platform integration is inferred from a green validator. No production publishing, merging or permission/settings mutation was performed.

## Exercised GitHub writes and hosted validation

| Evidence | Result |
| --- | --- |
| Foundation commit `d61fae6b22b30bb0358aa8b9e0649f925eeea6a4` | Local commit and remote branch creation succeeded |
| [PR #1](https://github.com/giaminh05/PrepTrack/pull/1) | Created against main; open, unmerged; actual PR write verified |
| [Initial push run 47175762495](https://github.com/giaminh05/PrepTrack/actions/runs/47175762495) | COMPLETED AND VERIFIED: success at d61fae6 |
| [Initial PR run 47175857112](https://github.com/giaminh05/PrepTrack/actions/runs/47175857112) | COMPLETED AND VERIFIED: success at d61fae6 |
| [Negative run 47175896397](https://github.com/giaminh05/PrepTrack/actions/runs/47175896397) | Expected failure at `9928464a966efe04791e932a8bc91dda6f8e24df`, branch ci/negative-validation |
| [Recovery run 47176040110](https://github.com/giaminh05/PrepTrack/actions/runs/47176040110) | Success at `e866cd569b2df9bce673571957d64e5953abeed3`; valid README restored |

The intentional broken-link change exists only on the validation branch history, never in the foundation PR. At the time of the negative test, the restored validation branch was retained as evidence without a PR or merge authorization; see the later owner-merge observation below.

Negative job `144501520201` logs were read through the GitHub connector. They show Python 3.12.3, read-only Contents/Metadata token permissions, the exact pinned checkout SHA and credential cleanup before tests. All 11 initial tests passed; `Validate repository` then reported `README.md: missing local link: docs/does-not-exist.md`, one error and exit code 1. Recovery succeeded without disabling checks. CLI log download was blocked at its redirected host, but the connector retrieved the logs successfully; no network policy was changed.

## Independent review and regression evidence

A separate read-only Codex reviewer evaluated original commit d61fae6 against baseline bd37477, the plan, actual diff and tests. It found no Critical/High findings, three Medium defects and one Low documentation inconsistency. It independently reran 11 tests and repository validation. This is independent agent review, not a GitHub human approval or author self-review.

| Finding | Resolution and evidence |
| --- | --- |
| Medium: missing-link diagnostic echoed a detected credential | Sanitize all returned diagnostics; synthetic-token regression assertion failed before the fix and passed after |
| Medium: multiline YAML uses bypassed action pin check | Scan uses values across line breaks; unpinned-action assertion failed before fix, passed after; pinned multiline form also covered |
| Medium: angle-bracket links containing spaces bypassed checks | Parse angle destinations; missing and escaping cases each failed before fix and passed after; existing target covered |
| Low: workflow description implied hosted git diff check | Clarified git diff check is local-only; validator already checks file whitespace in CI |

Final local suite after fixes: 18/18 tests passed; repository validator zero errors; `git diff --check` passed. No known review findings remain unresolved; fixes are verified by regression checks rather than a second independent review. The reviewer did not verify final hosted CI or platform API responses independently.

## Cloud continuity and final-head verification

A fresh remote clone at `/tmp/preptrack-continuity`, checked out at original d61fae6, ran all 11 original tests and repository validation successfully with no installs and a clean working tree. This verifies checkout-based reproducibility within the existing cloud environment, not provisioning a second cloud machine. GitHub-hosted runs additionally verify execution on a separate runner.

Final reviewed-fix/documentation commits are pushed to the same PR. Use the PR's current head and [checks](https://github.com/giaminh05/PrepTrack/pull/1/checks) for exact final SHA/run pairing; later changes invalidate earlier green runs. Do not mark final hosted validation passed until the current head's run succeeds. This avoids committing a self-referential final commit SHA.

## Public visibility recheck

Owner changed visibility after the original handoff. Repository metadata confirms public; GET rulesets succeeds with an empty list, main remains unprotected. Creating the intended main protection ruleset was attempted once and denied with HTTP 403 `Resource not accessible by integration`; no rule was created. Protection details and Actions settings reads remain denied. The previous private-plan restriction is historical, not the current blocker. Manual setup is documented in ENVIRONMENT_AUDIT.md. These follow-up changes affect documentation only; no workflow or application code changed.

## Main ruleset verification after owner setup

COMPLETED AND VERIFIED via GET rulesets, GET rulesets/28687317, GET rules/branches/main and GET branches/main: Protect main is active, targets the default branch main, has no bypass actors, and the integration cannot bypass. Effective gates: no deletion or force push; PR required; review threads resolved; `repository-quality` from GitHub Actions (integration 15368) required with strict up-to-date policy. Required approving review count is 0. Main now reports protected=true. This resolves the previously recorded protection blocker. No destructive enforcement probe or merge was performed. The documentation-only follow-up is tested locally and pushed to PR #1; exact final-head hosted checks are available on its checks tab.

## Owner merged the validation branch

GitHub reports PR #2, head ci/negative-validation, merged by the owner into main at `e4dd899d59b4b5548a9341117fa59e6951923d25`; main CI [47184338007](https://github.com/giaminh05/PrepTrack/actions/runs/47184338007) succeeded. PR #1 remained OPEN. The validation branch's broken-link change had already been restored, so its merge does not introduce the intentional broken link. However, it contains the initial validator with 11 tests, not the later independently identified fixes and 18-test suite. PR #1 remains the required forward integration; no revert or agent merge to main was performed. The agent merged origin/main into the foundation branch, verified 18 tests and repository validation locally, and pushed the synchronization. Final checks must pass for the latest PR #1 head before owner merge.

## Phase 0 integration and implementation plan evidence

The owner merged [PR #1](https://github.com/giaminh05/PrepTrack/pull/1) at `7edc0c17150be6bc1a9e9c1de91e94252d3acf3e`. [PR CI](https://github.com/giaminh05/PrepTrack/actions/runs/47184587611) and [the merge push run](https://github.com/giaminh05/PrepTrack/actions/runs/47184937644) succeeded.

On 2026-12-08 the owner approved the architecture direction and Free budget. In an isolated scratch directory, `npm install --package-lock-only --ignore-scripts` resolved the planned dependency versions on Node 24.22.3 and npm 11.19.1. `npm audit --package-lock-only --json` initially reported four moderate advisories in the Workbox candidate. The native-service-worker candidate resolved and its audit reported zero findings. These checks cover package metadata and a resolved candidate lock. Application build, Edge loading, migrations and actual device operation are planned verification.

## PrepTrack MVP local validation

The reviewed work uses the `feat/preptrack-mvp` worktree based on the Phase 0 main revision. All execution used synthetic data. The private operations in the browser pilot run through the migrated PostgreSQL database using a synthetic HTTP and identity fixture.

| Check | Observed result |
| --- | --- |
| `python3 -m unittest discover -s tests` and `python3 scripts/check_repository.py` | All 18 repository tests passed and the repository validator reported zero errors. |
| `npm run check:app` and `npm audit --audit-level=high` | ESLint, TypeScript, three unit tests and the production build passed. The audit reported zero vulnerabilities. |
| `python3 scripts/test_database.py --container preptrack-sql-test` | Thirteen SQL scenarios and concurrent delivery tests passed against PostgreSQL 17. Two requests using the same ID returned the same result. Two IDs for the same trip posted one debit and one credit. |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` | Eight mobile Chromium tests passed. In the integrated pilot, delivering 3 L raised Duluth from 1 L to 4 L and closed its low-stock alert. The label preview produced one page at 2.25 × 1.25 inches. |
| Isolated Deno 2.9.6 type check | Both inventory and push-worker entry points passed. |
| Isolated export and restore | A synthetic PostgreSQL snapshot was restored in a separate database during implementation. Readback verified the final quantity, one delivery ledger operation and the direct API grant restriction. Hosted custody and restore remain pending. |

Independent review covered `8a2ef7e`. Local regression checks verified the resulting changes. Revision and timestamp checks protect count and delivery corrections. A confirmed late delivery can move an expired jar while preserving its exclusion from usable stock. Open work and unresolved reports remain available after recent history fills. Jar actions retain their request ID through a reload. Membership revocation disables push enrollment, and the service worker checks the active enrolled account before displaying content. The final branch still needs exact-head GitHub CI and pilot verification.

The Supabase CLI could not create its configuration in the protected Cloud home directory. Docker PostgreSQL and the isolated Deno checker verified schema behavior and Edge code. The approved Supabase target, actual Android and Chowbus printing, and app-closed phone notification reception require the [pilot checks](PILOT_RUNBOOK.md).

## Bilingual and Georgia-time verification

- `npm run check:app` passed ESLint, TypeScript, five unit tests, and the production build. Tests cover the Georgia date boundary under EST and EDT and the receiving device's notification language.
- Ten Chromium mobile tests passed. A browser set to Asia/Bangkok showed Georgia time. Switching languages preserved a count draft through reload, and the label used English print fields when selected. A failed background refresh at Georgia midnight preserved the old count and its original date when submitted.
- The full PostgreSQL 17 suite passed all thirteen SQL scenarios and concurrent delivery retries. Both stores observed the asserted Georgia midnight boundaries. The English preview preserves the same size and dates as the Vietnamese label.
- Independent code review found that an automatic day refresh could hide drafts and that a failed background read could reset open forms. The matching browser regression passed after the fixes. The product branch remains subject to GitHub CI and store-device checks before release.

## Phone interface redesign

- `npm run check:app` passed ESLint, TypeScript, five unit tests, and the production build. `PREPTRACK_TEST_PORT=4174 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed all 14 tests. An independent review found accidental submissions from count search, stale store links, and hidden invalid quantities. Tests now exercise search without submitting, separate store drafts after reload, and focus on the invalid quantity when its category is collapsed.
- Chromium verified touch workflows and fit at iPhone SE and iPhone 15 sizes, including landscape, against the packaged demo. It covered count entry, switching to English, and label preview. The demo stayed light with a dark system preference, also asserted in the app-shell regression test. The integrated PostgreSQL test showed a 3 L delivery raising Duluth from 1 L to 4 L and closing the low-stock alert.
- Design references included the Appllama Usage and App Design skills, WCAG target sizing, GOV.UK task-list guidance, the InvenTree stock list, and the owner-provided The Bếp Norcross Reservations design source. The Reservations cream, paper, and sage palette and serif hero heading inform the PrepTrack light theme. The Appllama screenshot service was unavailable in this session.
- The browser tests emulate device dimensions and touch. The Linux runner could not launch a WebKit test session. Safari installation, actual Android and iPhone operation, and Chowbus output remain [pilot checks](PILOT_RUNBOOK.md#physical-pilot-checks).

## English default and interface review

- `npm run check:app` passed ESLint, TypeScript, five unit tests, and the production build. The first lint run included local third-party Unslop scripts. The app lint scope now excludes installed workspace skills. `PREPTRACK_TEST_PORT=4174 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed all 15 tests, including English on first open and the offline screen honoring a saved Vietnamese choice. Unit checks covered English and Vietnamese push text for the enrolled recipient.
- The Unslop walkthrough rendered inventory, count, prep, delivery and alerts at 320, 412 and 1366 px, plus representative sign-in, offline, history, label and settings states. The exact static demo candidate started in English with a Vietnamese browser locale. Selecting Vietnamese persisted after reload in each profile.
- A controlled, delayed assignment response cleared an unsaved 2.75 L prep entry when it arrived. The inactive language button measured 1.51:1 contrast while hovered. On the 320 × 568 px demo, the first stock-count quantity field started 782 px down. These findings describe the interface audit and remain design or repair work for the pilot.

## Same-document navigation and prep entry

- `npm run check:app` passed lint, type checks, five unit tests, and the production build. `PREPTRACK_TEST_PORT=4174 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed all 17 browser tests. The regression tests cover delayed assignment data, Back and Forward, per-store drafts, background revalidation, the offline fallback, and the mobile submit panel while a quantity field is focused.
- On a local Chromium iPhone SE profile, three fresh browser contexts ran six switches per bundle. Median click-to-content time fell from 2,457 ms to 228 ms across the switches. Document reloads per sequence fell from six to zero. Median first inventory load was about five seconds for both builds. The static demo still initializes its browser database. These timings describe the test runner and synthetic Site bundle.
- The 320 × 568 px demo's first quantity input moved from 782 px to 449 px and ended at 493 px, above the 497 px navigation dock. The synthetic pilot assigned 5 L of Classic Milk Tea, generated separate 3 L and 2 L labels, delivered 3 L, and read back Duluth at 4 L after reload. The product's PostgreSQL-backed browser pilot also passed.
- Recent inventory is scoped to the signed-in account in memory. Revalidation after an older visit, a successful write, or a Georgia day boundary uses the existing requests and permission checks. This change carries no database migration. The private Site can roll back to the previous deployed bundle with the same browser database schema. Physical-device and printer checks remain in the pilot runbook.

## Small-phone prep form and label PDF

- On December 10, 2026, the owner reported that the native iPhone date field overlapped the storage selector and the print dialog omitted the label paper size. Browser regression tests confirmed separate date and storage rows at 320 and 390 px with the Vietnamese interface.
- `npm run check:app` passed lint, type checks, five unit tests, and the production build. All 18 Chromium browser tests passed. Label tests cover single-page output, both languages, and exporting the selected jar in a multi-jar batch.
- In the packaged demo, the Vietnamese preview generated a sample Classic Milk Tea label. `pdfinfo` confirmed one page at 162 × 90 points (2.25 × 1.25 inches). Rendering the page preserved the maker's Vietnamese characters and both dates. Physical Chowbus output and the available paper sizes on the store phones still require the [pilot checks](PILOT_RUNBOOK.md#physical-pilot-checks).

## Submitted counts and prep on small phones

- The December 10 phone revision makes locations visible in count entry, groups jars by item, and focuses and highlights added jars in count entry and prep. Count summaries open a dialog with original counted quantities and uncounted entries. The print preview has one print action. The date display and native input now share a bounded field with a width aligned to the location selector.
- The 20 Chromium browser tests passed. They check original report display, an explicit zero, inline locations, new-jar focus, the 320 and 390 px date fields, and a single 162 × 90 pt browser print page. The WebKit download host returned a network policy denial. Native date-picker behavior on an iPhone and actual printer output still require physical verification.
- The PostgreSQL 17 runner passed 14 SQL scenarios plus concurrent delivery retries. Count detail checks cover late inventory changes, permissions by store, the original unit and dates, and multiple blank rows with zero stock movements. The additive migration reads existing report rows and preserves prior client support.
- In the packaged demo, a report submitted on the preceding bundle remained readable after upgrading the browser database with its previous tab open. The new dialog showed one counted zero and all 68 uncounted lines. The 390 px prep date and location controls both measured 324 px wide and aligned within the form.

## Shared store phones and employee PINs

- `npm run check:app` passed lint, TypeScript, seven unit tests, and the production build. The two new gateway tests verify PIN format, preservation of a leading zero, verifier-only RPC input, and rate-limit responses. Both Edge entry points passed isolated Deno type checking.
- `python3 scripts/test_database.py` passed 15 PostgreSQL 17 scenarios plus concurrent delivery retries. The shared-phone scenario checked server-side store restrictions, manager access, two Duluth jars with the employee's name and correct dates, an attributed count, delivery, replay, PIN reset and revocation, and lockout across attempts. The original prep and report history tests also passed.
- All 22 Chromium browser tests passed. The packaged demo was exercised separately using three synthetic accounts at iPhone 13 dimensions. A manager created and revoked a PIN, the same employee sent counts at both stores, and a two-jar Duluth batch showed the employee's name on its label previews. A count written on the preceding demo version stayed readable after upgrading the browser database with the earlier tab open.
- Real Supabase account provisioning, physical phones, printer output, and receiving notifications on the manager's phone remain pilot checks. [Pilot runbook](PILOT_RUNBOOK.md)

## Demo startup and account switching

- The owner reported slow loading on December 10. The shared-phone demo downloaded 16.06 MB of browser database assets and started a new page and worker on every demo-account switch. The updated Site fetches 5.36 MB of compressed database assets in supported browsers. All demo roles reuse the page and worker and retain their separate stored drafts.
- In three fresh Chromium profiles per build, the runner served each large resource at up to one MiB per second. Median first inventory load was 15,715 ms before the change and 8,747 ms after it. Median reload was 11,594 ms before and 2,477 ms after. Median demo-account switch was 11,523 ms before and 830 ms after. Each previous three-switch sequence had three document navigations. Each updated sequence had zero. These timings describe the local runner with iPhone 13 dimensions and synthetic data.
- The packaged demo passed type checking and a browser walkthrough covering manager PIN management, count attribution at Norcross and Duluth, a two-jar Duluth batch, and PIN revocation. A fallback check blocked the compressed resources and opened inventory using the standard resources. A separate test switched between the store accounts and read back the original Duluth count draft. The Site release uses the existing PostgreSQL schema and IndexedDB database.

## Store inventory scope and PIN entry

- `python3 scripts/test_database.py` passed 15 PostgreSQL 17 scenarios and concurrent delivery retries. The shared-phone scenario verifies both store accounts against cross-store inventory requests. It checks store, area, jar and low-stock results and preserves the manager's combined access. It also verifies that a store phone can read and complete a related delivery while the source balance and stock revision are reserved for the manager.
- `npm run check:app` passed lint, TypeScript, seven unit tests and the build. `PREPTRACK_TEST_PORT=4174 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed all 23 browser tests. The regression tests verify the locked inventory view with another store in the URL, the manager's three inventory scopes, and masked numeric PIN entry with autocomplete disabled. All 18 repository tests and `scripts/check_repository.py` passed.
- The packaged demo passed type checking, build and a Chromium walkthrough at iPhone 13 and Pixel 7 sizes. The walkthrough switched among all three sample accounts without a document navigation and submitted a count using the masked PIN field. An upgrade test kept the previous demo tab open and verified that an existing Duluth balance and submitted count were readable after the migration.
- Independent review and readback verified that the PIN control exposes only masking characters to native copy and the accessibility tree, and that editing a digit preserves the other digits. A related delivery reveals only the other store's source jar ID and use-by date. Verify native keyboard and credential prompts on physical devices during the pilot. [Pilot runbook](PILOT_RUNBOOK.md#physical-pilot-checks)
- Private Sites version 10 deployed successfully from Site source `3145b1b7669d3f07a98e87a37b78929f322be258`, built from application source `3dfdfcb7b3d22eeaaed9f39d54fff59d7d8f1e37`. The access policy lists one owner account, zero groups, and zero external viewers. [PrepTrack demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site)

## Store locations and frozen fruit packaging

- `python3 scripts/test_database.py` passed 16 PostgreSQL 17 scenarios and concurrent delivery retries. The catalog scenario checks two active areas in the station response, a legacy report, rejection of a retired location and cross-unit conversion, a count split across both locations, and a bag threshold that excludes cases.
- `npm run check:app` passed lint, TypeScript, seven unit tests, and the build. All 24 Chromium browser tests, 18 repository tests, and the repository check passed. The browser regression retains quantities entered under older draft settings for reference, checks locations and package labels in both languages, and posts bags at both locations plus a case. The site stock view shows five bags and one case from that count.
- The packaged demo passed type checking, build, and a Chromium walkthrough at iPhone 13 and Pixel 7 sizes. The walkthrough checked location controls, PIN submission, stock totals, language switching, and a different store account. A second tab upgraded an existing demo database and read back the original quantity, unit, and location in an earlier report.
- Private Sites version 11 deployed from Site source `b277d786db5e9fdc0310efb0b1d942e972e5f415`, built from application source `25131fbecab2a686c90ace2663dd85aa2ebd9172`. The access policy lists one owner account, zero groups, and zero external viewers. [PrepTrack demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site)

## Taste Skill interface refresh

- Taste Skill 2.5.1 was installed in the project-local `.agents/skills/design-taste-frontend` directory from revision `952435f63acece7d2fcb4b4d3c1786c1c43603e0`. The `start.mjs brand` palette and type scale informed the shared headings, controls, and surfaces. The local `shoot.mjs` runner captured the desktop inventory for visual review. [Taste Skill source](https://github.com/Leonxlnx/taste-skill)
- Lint, TypeScript, seven unit tests, the production build, 18 repository tests, and the repository check passed. `PREPTRACK_TEST_PORT=4174 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed all 25 browser tests, including the PostgreSQL-backed prep and delivery flow. The added regression test verified that switching the manager's prep branch clears the form and keeps keyboard focus on the branch selector.
- Independent review identified the prep selector focus regression, contrast on the desktop navigation and prep fields, a clipped search prompt at 320 px, and the landscape safe area risk. The revised interface uses higher-contrast controls, wraps search on narrow phones, and retains the browser's default safe area handling.
- The private bundle passed type checking and build. In Chromium, inventory, count, prep, delivery, and alert screens fit at widths from 320 to 1440 px in portrait and landscape layouts. The search prompt fit at 320 px in both languages. At 390 px, the first count quantity started at y=526 px compared with y=555 px in version 12. An open-tab upgrade read back a submitted count and its stock balance, then retained an independent draft while switching the language. Physical iPhone and Android checks remain part of the pilot.
- Private Sites version 13 deployed from Site source `5f65c56e87f0813eca154aeee7a9b37330ded6d7`, built from application source `f831760261aec032e7b8bf85beea7abc4749d235`. The access policy lists one owner account, zero groups, and zero external viewers. [PrepTrack demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site)

## Frozen fruit unit picker and mobile cleanup

- The count form presents one unit picker per frozen fruit with multiple units. The selected unit's quantities and locations appear in the form, and location filters scope the summary of other entries. Inventory uses one unrecorded state for a product without observations and identifies an unrecorded unit when the other unit has a balance.
- The browser applied its default outline to the focusable main landmark after keyboard navigation. The outline traced the full container and produced a horizontal line at the bottom of the short Alerts screen. The regression check confirms that the landmark receives focus with its outline suppressed. Phone navigation applies hover styling only on devices that support hover.
- `npm run check:app` passed lint, TypeScript, seven unit tests, and production build. `PREPTRACK_TEST_PORT=4175 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:e2e` passed 26 tests. The frozen fruit cases cover package switching, a draft from the previous catalog, quantity editing after reload, repeat submission of a hidden invalid field, and an uncounted package with existing stock. All 18 repository tests and the repository check passed.
- The packaged demo passed type checking, build, and Chromium checks at phone sizes. An in-browser upgrade retained bag and case balances and drafts from version 13. A store phone submitted one package unit using its sample PIN, and the report kept the other unit uncounted. The photo asset is absent from the build. Physical iPhone verification remains part of the pilot.
- Independent Chromium review checked the area and uncounted filters, explicit zero, repeated invalid-field focus after unit switching, and visible focus on controls after navigation.
- Private Sites version 14 deployed from Site source `68c0fbb74a8be4ebd47797f529d95e911a2260de`, built from application source `2490f15c8d5e991e173a886c42342065a2442eb5`. The access policy lists one owner account, zero groups, and zero external viewers. [PrepTrack demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site)

## Delivery jar references and small-phone counts

- The version 14 mobile walkthrough reproduced an ambiguous delivery with two 3 L Classic Milk Tea jars. Recording 3 L on the first visible line could post H2 even when the manager selected H1 first. The courier and history now display printed references. The migration stores the selection order and recovers archived order for trips that still need action within the write transaction lock.
- Inventory shows usable and on-hand amounts when they differ. The reason quantities use the store business date and the observed unusable amount. The Playwright regression covered an expired jar, a jar usable through today, and a held jar in a different store.
- Lint, TypeScript, seven unit tests, production build, 18 repository tests, and the repository check passed. All 28 Playwright tests passed. The PostgreSQL 17 runner passed all 16 scenarios and concurrent delivery retries. Independent review exercised the transactional upgrade and the related-trip payload for both store phones.
- The packaged demo built successfully. In Chromium at 320 × 568 px, the first 44 px quantity input started at y=433 px and could be tapped without scrolling. The demo account picker is accessible from Inventory on this layout. An upgrade with the version 14 tab open retained a submitted count and its separate draft and recovered the planned order of a pending delivery. The updated store phone showed both references and delivered the selected jar.
- On the final bundle, the iPhone 15 and Pixel 7 Chromium walkthroughs both recorded 3 L for H2 and 0 L for H1 after selecting H2 first. Each run verified branch counts, PIN handling, prep, label preview, active and resolved alerts, and expired-jar disposal.
- Private Sites version 15 deployed from Site source `5576a5c46afdbbb9076333b66a7715448efd7401`, built from application source `06f62390717bcb7ba2a05f42559e878d2b857db6`. The access policy lists one owner account, zero groups, and zero external viewers. [PrepTrack demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site)

## Follow-up to the DevTools phone audit

- Three browser regressions reproduced a hidden trailing jar reference, a combined timestamp without branch attribution, and a second row of store controls at 320 px. The picker now puts the printed reference first and submits the selected stock ID. The inventory screen shows each store's most recent count reflected in active stock. The branch controls share one row with 44 px touch targets.
- Independent review checked the audited changes and advised naming the timestamp as a current stock observation. The English and Vietnamese copy now describes this scope. Reports retain the history of observations for retired items or locations.
- Chrome DevTools MCP exercised the private demo's Vite preview in fresh Chromium contexts. The baseline requested all three compressed runtime files followed by three fallback files, totaling 22.62 MB of requested build assets. The local candidate requested only the three compressed binary files, totaling 6.56 MB of requested build assets. The fresh candidate displayed inventory in 6.41 seconds locally and 14.63 seconds in one Fast 4G test with 4× CPU slowdown. These lab measurements apply to the synthetic browser database.
- Lint, TypeScript, seven unit tests, the production build, 18 repository safeguard tests, and all 31 Chromium browser scenarios passed locally. The dependency audit reported zero advisories.
- The first hosted CI run reproduced a local PostgreSQL test startup failure. The Docker image briefly started a socket-only initialization server, which made the readiness check return before the final server started. The runner now probes the final TCP listener for containers it starts. Two consecutive fresh-container runs passed all 16 SQL scenarios and concurrent delivery retries. [Initial CI run](https://github.com/giaminh05/PrepTrack/actions/runs/48738249758)
- The next hosted run passed the database suite and exposed a sign-in race in the browser fixtures. A 700 ms test-only authentication delay reproduced both failing cases locally. The login helper now waits for the authenticated sign-out control before returning. The same delayed cases and the restored case count passed on retest. Browser tests select the exact count tab name so the branch-specific shortcut can coexist on the loaded inventory screen. [Browser CI run](https://github.com/giaminh05/PrepTrack/actions/runs/48738610823)

## Mobile UX, layout stability, and accessibility pass

- Chrome DevTools MCP audits on `96586e2` (served via a local synthetic backend over the built PWA) measured `CLS: 0.37` on Slow 3G with 4× CPU throttling for mobile manager accounts because the top bar expanded to three rows once `read_context` completed and `manrope-latin.woff2` swapped in. Stabilizing the mobile top bar to a two-row layout with a single-line actor badge and preloading `manrope-latin.woff2` reduced Slow 3G + 4× CPU `CLS` from `0.37` to `0.01`.
- Lighthouse mobile snapshot SEO improved from `67` to `83` after adding the document meta description and aligning the low-stock filter button's accessible label with its full visible text (`Accessibility: 100`, `Best Practices: 100`). The `VI` and `EN` language buttons keep `aria-label="Tiếng Việt"` and `"English"` to preserve existing Playwright selectors.
- Signing out now clears query parameters back to `/`, permission errors include a link back to Inventory, Vietnamese timestamps use short month names (`thg 12`) to avoid confusion alongside `MM/DD/YYYY` business and label dates, Alerts lists configured thresholds with click-to-edit selection, and Prep keeps the label preview and jar action buttons on one row.
- Local verification after the final edit ran `python3 -m unittest discover -s tests -v` (18 passed), `python3 scripts/check_repository.py` (0 errors across 138 files), `git diff --check`, `npm run check:app` (lint, typecheck, 7 unit tests, production build), and 32 of 33 Playwright tests (`pilot-flow.spec.ts` excluded because no PostgreSQL/Docker database suite was run in this pass).

## Inline package unit picker in stock counts

- Frozen fruit items with multiple package variants render their unit selector inline next to the quantity field on every unpinned row (`!line.stockId`) in `CountLine` (`CountPage.tsx`), matching multi-unit prep items (`Classic Milk Tea`, `VN Coffee`). Multiple package units and locations (for example `1 thùng` alongside `2–3 bịch` across `Tủ trước` / `Tủ sau`) are visible and editable simultaneously, every newly added non-prep line keeps its location dropdown unlocked (`Vị trí`), and reassigning a line preserves hidden placeholder uniqueness so `restoreCountDraft` and `prep.submit_count` never see colliding keys or duplicate `(itemId, areaId)` pairs.
- Chrome DevTools MCP verified `Đồ đông lạnh` (`Mango`, `Strawberries`) with multi-unit and location selection on added rows at `390 × 844 px` and `320 × 568 px` with `thùng` / `bịch` / `Tủ trước` fitting cleanly without horizontal overflow.
- Local verification after the final edit ran `python3 -m unittest discover -s tests -v`, `python3 scripts/check_repository.py`, `git diff --check`, `npm run check:app` (lint, typecheck, 7 unit tests, production build), and 32 of 33 Playwright tests (`pilot-flow.spec.ts` excluded because no Docker PostgreSQL suite was run in this pass).

## Catalog synchronization and manager inventory editing

- Migration `20261216000100_catalog_sync_and_manager_inventory_edits.sql` adds `Herbal`, `Matcha Base`, `Thạch trong`, `Sauce Cốm`, and `Sauce Bắp`, retires duplicate `kem-com`, upgrades `Frozen Corn` to `bag`/`case`, adds `bag` variants for `Oranges`/`Avocados`/`Apples` (preserving existing `each` rows), adds `container` variants for `Grass Jelly` and `Pandan Jelly`, and introduces manager-only PostgreSQL RPCs `adjust_stock`, `create_item`, `manage_item_units`, and `retire_item` with optimistic revision/reservation checks, `PTP02`/`PTP03` guards, and `prep.movements` audit logging.
- Edge handler unit tests verify `42501` (`403 permission`), `PTP02` (`409 has_stock`), and `PTP03` (`409 duplicate_item`). Playwright E2E tests verify store phone isolation (no Edit controls) and full manager Inventory popup workflows (create item, edit non-prep and prep-jar on-hand stock, add/remove units, zero-stock guard on retire, and distinct `Grass Jelly` variant labels in Prep).
- Chrome DevTools MCP verified the Inventory item edit menu (`Edit on hand` and `Edit đơn vị` popups) and the Count book-quantity reminder with quick `Out (0)` control at `390 × 844 px` and `320 × 568 px` with zero horizontal overflow (`scrollWidth: 320`, `overflowX: false`).
- Unit tests in `countContract.test.ts` verify zero-quantity non-prep server bins are omitted from subsequent `initialLines` and matched by `findZeroStockBin` on re-entry; Playwright E2E tests verify zero-balance omission, `Out (0)` one-tap fill, and clean submission with matching `stockId` and `basisRevision`.
- Local verification after the final SQL `prep.adjust_stock` column-qualification fix ran `python3 scripts/test_database.py` against PostgreSQL 17 (all 16 SQL scenarios including `store_catalog.sql` and concurrent delivery retries passed), `python3 -m unittest discover -s tests -v` (18 passed), `python3 scripts/check_repository.py` (0 errors across 142 files), `git diff --check`, `npm run check:app` (lint, typecheck, 9 unit tests, production build), and 35 of 36 Playwright tests (`--grep-invert "same PostgreSQL database"`; `pilot-flow.spec.ts` requires a full local Supabase stack).

## Inventory low-stock threshold popup

- Moved low-stock threshold configuration (`set_threshold`) from the Alerts view into the Inventory item Edit menu (`Đặt ngưỡng sắp hết` / `Low-stock threshold`), opening `EditThresholdDialog` alongside `Edit on hand`, `Edit đơn vị`, and `Remove item` with multi-unit variant selection, store/combined scope selection, and clickable configured rules (`Ngưỡng đang áp dụng`) loaded via `read_alerts`. Alerts now retains active alerts, phone push notification toggles, jar activity, and restocked history without a threshold setup form.
- Chrome DevTools MCP verified adding/renaming/adjusting an item, submitting a Norcross stock count with employee PIN `6328`, setting an `8 bịch` Norcross threshold from the Inventory Edit menu, observing the triggered `Sắp hết · Norcross` alert on both Inventory and Alerts at `320 × 568 px` and `390 × 844 px` with zero console errors and zero horizontal overflow against the dedicated local Supabase Auth + Edge Function + PostgreSQL stack (`http://127.0.0.1:5173`).
- Local verification after the code edit ran `npm run check:app` (lint, typecheck, 9 Vitest unit tests, production build) and all 36 of 36 Playwright E2E tests (including `alerts.spec.ts`, `inventory-management.spec.ts`, and `pilot-flow.spec.ts` backed by PostgreSQL 17), followed by `python3 -m unittest discover -s tests -v` (18 passed), `python3 scripts/check_repository.py` (0 errors), `git diff --check`, and `python3 scripts/test_database.py` (all 16 SQL scenarios and concurrent delivery retries passed).
