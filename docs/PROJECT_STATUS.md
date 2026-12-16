# Project status

Last updated: 2026-12-16 (Asia/Bangkok).

## Current phase

The owner merged engineering foundation [PR #1](https://github.com/giaminh05/PrepTrack/pull/1) into main at `7edc0c17150be6bc1a9e9c1de91e94252d3acf3e`. [Repository quality CI](https://github.com/giaminh05/PrepTrack/actions/runs/47184937644) succeeded at that commit. See [historical validation](VALIDATION.md).

The owner approved the two-store MVP workflow, a standalone PWA and managed backend under option B, and a USD 0 monthly application services target. The [approved architecture](superpowers/specs/2026-12-08-preptrack-free-first-design.md) defines PT-01 through PT-08 and their acceptance examples. The [versioned implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md) was approved for direct implementation. The feature branch contains the PWA, PostgreSQL migrations, Edge handlers and tests. See the [pilot runbook](PILOT_RUNBOOK.md).

The owner added [PT-09](PRODUCT_REQUIREMENTS.md#pt-09-language-and-store-time) for Vietnamese and English and confirmed Georgia time for both stores. English is the initial language. The in-app selector immediately updates labels and controls. The phone remembers its choice. The build verifies both Eastern offsets and retains work when a background refresh around midnight fails.

The owner requested a phone usability redesign. The `feat/preptrack-mobile-redesign` branch implements [PT-10](PRODUCT_REQUIREMENTS.md#pt-10-phone-workflows). The [owner-only demo](https://preptrack-bilingual-demo.earnedsage16.chatgpt.site) uses synthetic data stored in the browser. See [redesign verification](VALIDATION.md#phone-interface-redesign).

The owner approved faster navigation, a smaller stock-count header, and the fix for prep fields lost during a slow assignment load. See [workflow and performance verification](VALIDATION.md#same-document-navigation-and-prep-entry).

The owner simplified phone workflows on December 10. Submitted count details open in a dialog, count locations appear beside quantities, and a new jar receives focus and a visible highlight. The prep date picker fits within its field. The label preview offers one print action for the selected jar. See [mobile count and prep verification](VALIDATION.md#submitted-counts-and-prep-on-small-phones).

The owner approved [shared store phones and staff PINs](superpowers/specs/2026-12-10-shared-store-phones-design.md) with a separate manager account. The implementation locks the operating branch to the store account, allows direct prep at either branch, and records the person identified by the PIN.

The private demo compresses the browser database runtime and keeps its worker active while switching among sample accounts. See [demo load measurements](VALIDATION.md#demo-startup-and-account-switching).

Each store account now receives inventory, jars, low-stock flags, and count history for its own location. The named manager can view each branch and the combined inventory. PIN entry uses a masked numeric field with browser autocomplete disabled. See [store access and PIN verification](VALIDATION.md#store-inventory-scope-and-pin-entry).

Both branches use Fridge and Walk-in Cooler in new transactions. Frozen fruit packaging follows the owner's update. Bags and cases have separate balances, and a count can include the same package in both locations. See [storage and packaging requirements](PRODUCT_REQUIREMENTS.md#pt-12-storage-locations-and-frozen-fruit-packaging).

The owner requested a Taste Skill interface refresh. Inventory brings the stock-count action and filters forward. Count entry uses a compact item list, and the desktop prep view puts the batch form beside the store's jars. See [interface verification](VALIDATION.md#taste-skill-interface-refresh).

Frozen produce count entry now has a unit selector for separate bag and case quantities. The inventory photo panel was removed, and the count shortcut is in the inventory controls. Page navigation keeps keyboard focus in the main content with the full-width browser outline suppressed. See [follow-up verification](VALIDATION.md#frozen-fruit-unit-picker-and-mobile-cleanup).

Delivery lines display each jar's printed reference and follow the manager's selection order. Inventory explains expired or held amounts. The demo gives the first count quantity room on 320 × 568 px screens. See [delivery and mobile verification](VALIDATION.md#delivery-jar-references-and-small-phone-counts).

The phone audit follow-up puts jar references first in the delivery picker and fits the three store controls on one row at 320 px. Inventory shows the latest count reflected in current stock for each visible store. Submitted counts retains the report history. A local demo candidate serves compressed database files as binary assets to prevent duplicate runtime requests in Vite preview. See [audit verification](VALIDATION.md#follow-up-to-the-devtools-phone-audit).

The UX and layout stability pass stabilizes the mobile header to two rows while loading, preloads the Latin webfont, clears restricted routes on sign-out, adds an Inventory return link on permission notices, formats Vietnamese timestamps with short month names, surfaces configured alert thresholds, aligns prep jar action buttons on one row, and adds page metadata and accessible filter naming. See [UX and CLS verification](VALIDATION.md#mobile-ux-layout-stability-and-accessibility-pass).

Frozen package count entry places the unit selector inline next to the quantity field on each unpinned line so multiple package units and locations (`1 thùng`, `3 bịch`) can be entered and viewed simultaneously, and any newly added unpinned line keeps both its unit and location selectors editable. See [inline unit picker verification](VALIDATION.md#inline-package-unit-picker-in-stock-counts).

The catalog now includes `Herbal`, `Matcha Base`, `Thạch trong`, `Sauce Cốm`, and `Sauce Bắp`, retires duplicate `Kem Cốm`, splits `Frozen Corn` into `bag`/`case`, adds `bag` variants for fresh oranges/avocados/apples, and adds `container` variants for grass jelly and pandan jelly. Managers can create items, open an inline Edit menu on any inventory item to adjust on-hand stock (`Edit on hand`), manage units/rename (`Edit đơn vị`), configure low-stock thresholds (`Đặt ngưỡng sắp hết` / `Low-stock threshold`), and retire zero-stock items directly from Inventory popups, while Alerts focuses on active alerts, jar activity, restocked items, and push notifications. Count sheets hide zero-balance non-prep server rows on later counts and show a book-quantity reminder with a quick `Out (0)` button on positive-balance rows. See [catalog sync and manager inventory editing verification](VALIDATION.md#catalog-synchronization-and-manager-inventory-editing).

## Verification status

- The printer sticker establishes USB + Ethernet and ZPL for the store's thermal label printer. The print profile uses 2.25 × 1.25 inch Chowbus media as a starting point. Validate actual dimensions, DPI and physical printing from Android and iPhone at the store.
- A read-only Supabase check returned one Free organization and one visible active project. Confirm creation rights and the intended Free project slot before provisioning. Plan private backup custody and an isolated restore trial before pilot release.
- Local verification covered the mobile PWA, both Edge entry points and PostgreSQL transactions. An independent review of the first MVP head identified workflow and retry issues. Regression tests exercise the fixes, including concurrent delivery requests and a disposal retry after the browser loses its reply. See [MVP validation evidence](VALIDATION.md#preptrack-mvp-local-validation).
- The owner merged [PR #4](https://github.com/giaminh05/PrepTrack/pull/4) into main at `083e7fc`. Work on `fix/preptrack-inline-unit-picker` is committed locally at `685cc9a`, and current local work is on branch `feat/catalog-sync-and-inventory-edit`. Hosted PR/CI, the Docker PostgreSQL test run, real Supabase Auth and Functions, store-device checks, approved backup custody and owner release approval are pending. Follow the [development workflow](DEVELOPMENT_WORKFLOW.md) and [verification backlog](KNOWN_ISSUES.md).

## Resume checklist

Read the linked requirement, architecture and plan before changing files. Inspect git status and the latest main revision. Verify the selected package versions, exact lockfile and CI when introducing the application foundation. Use synthetic local fixtures and obtain owner authorization before merge or release.
