# Product requirements

Status: Owner approved the MVP workflows. See [PT-01 through PT-08 and acceptance examples](superpowers/specs/2026-12-08-preptrack-free-first-design.md#business-scope-and-acceptance).

## PT-09. Language and store time

The owner requested English and Vietnamese on December 9, 2026. English is the default for a browser with no saved choice. Staff can switch between VI and EN in place. The browser remembers the selection for navigation, reloads, labels, offline messages, and alerts. Keep store catalog names and staff-entered text as recorded. Translate application controls, categories, status messages, and default storage positions.

Norcross and Duluth use `America/New_York` for business dates and timestamps. A label's printed use-by date is inclusive through midnight in Georgia, with daylight saving handled by the timezone. Changing a phone's language or timezone preserves the business date and audit timestamps. A count started before midnight retains its original date and entered values. A new count uses the new business date.

## PT-10. Phone workflows

The owner requested an easier phone interface on December 9, 2026, and simplified the count and label flows on December 10. Staff can filter inventory by store, item name, and low stock, then start a count at the selected store. Counting starts with one item category open. The search, location filter, and uncounted filter are visible. Each item groups its jars with inline quantities, units, and locations. Staff type a zero to count an empty item and leave quantities blank for uncounted lines. Entries survive changes to filters, language, and views. Invalid entries are revealed and focused before submission.

Normal navigation changes views in the current document. The browser Back and Forward buttons restore the view and store from the URL. Views share recent inventory for the signed-in account and revalidate in the background when older stock is shown on navigation or return to the app. The first quantity field of the standard count remains visible on a 320 × 568 px phone layout.

Support Android and iPhone with the same installable PWA and one light theme. The owner identified The Bếp Norcross Reservations as a visual reference. PrepTrack uses its cream background and green accents.

Tapping a submitted count opens a dialog with separate lists of counted and uncounted lines. It shows the store, submitter, business date, and original quantities and units, including zero. The original observations remain visible after a correction or later stock change. Details load for the selected report, subject to store permissions. PrepTrack detects stock conflicts and retains manager reconciliation for affected records.

Managers can start a batch while assignments load. The arrival of the assignment list preserves the current batch entries. The preparation date and storage location have separate rows on narrow screens. The date field contains the native picker within the form. Adding a jar in counts or prep scrolls to its quantity, focuses it, and briefly highlights the row. When staff save a batch, the label preview lets them move through each saved jar and print a 2.25 × 1.25 inch label with its quantity, preparer, preparation date, and use-by date. The delivery screen surfaces active trips ahead of history and shows the recorded amount when the courier finishes a trip.

Delivery lines show the printed jar reference in the trip, actual-quantity field, and history. New trips read in the manager's entry order. Existing trips that still need action recover that order from the recorded creation request when available. Inventory distinguishes usable from on-hand quantity and identifies expired and held amounts within the selected store scope.

## PT-11. Shared store phones

The owner approved one sign-in per store and a separate manager account. Staff use the phone at the store where they work. Its account can see inventory, jars, and count reports for that store only. The manager can see each branch and combined inventory. A manager provisions a four-digit PIN per employee so counts and prep records identify the person. PIN entry uses a numeric keypad and disables browser autocomplete. Both stores can make batches when needed from a direct prep form. See the [shared-phone design](superpowers/specs/2026-12-10-shared-store-phones-design.md) for store scope, manager access, and verification examples.

## PT-12. Storage locations and frozen fruit packaging

Both stores use Fridge (Tủ trước) and Walk-in Cooler (Tủ sau). Count entry, batch preparation, and new delivery destinations show those two storage locations.

Frozen mango, strawberries, dragon fruit, pineapple, grapes, and bananas can be counted in bags or cases. Count both when both are present. Inventory, delivery quantities, and thresholds track each package unit independently. Passion fruit and kumquat use bottles. Durian uses boxes. Frozen corn and fresh produce keep their existing units.

Count entry presents a unit selector for each item with multiple package units. The form shows the quantities and locations for the selected unit and retains entries made in the other unit. A blank line remains uncounted.

Keep historical locations and units from submitted counts and movements. Current stock uses observations at the active locations and in the current units. Amounts recorded with retired locations or units remain in the original reports. Retain the quantities in an incompatible local draft for reference when the employee re-enters them.

## PT-13. Catalog synchronization and inline manager inventory editing

On December 16, 2026, the owner approved aligning the active catalog with store count reporting (`Herbal`, `Matcha Base`, `Thạch trong`, `Sauce Cốm`, and `Sauce Bắp`; retiring duplicate `Kem Cốm` in favor of `Green Rice Foam`; adding `bag`/`case` variants for frozen corn, `bag` alongside `each` for fresh oranges, avocados, and apples, and `container` alongside `tray` for grass jelly and pandan jelly; keeping liquid prep entries in `L`/`qt`/`mL`, and mapping `Tủ trên` to `Tủ trước`).

Managers can also add items, adjust on-hand stock quantities, add/replace/remove item units, configure low-stock alert thresholds per store or combined scope, and retire unused items directly from the Inventory view via an inline edit menu and dedicated popups while preserving historical ledger records and blocking deletions while stock or active deliveries remain. Store phones and staff accounts remain read-only for catalog structure, threshold rules, and direct stock adjustments. The Alerts view focuses on active low-stock items, jar activity, restocked history, and device push notifications.

On stock counts, non-prep bins that already have a `0` book balance are omitted from subsequent count forms until new inventory arrives via `+ Add unit or location` (with existing zero-stock bin metadata attached when re-counted), while any bin with a positive book balance shows a subtle book reminder (`Book: X · enter 0 if empty`) and a quick `Out (0)` action to prevent accidental uncounted blanks.

## Discovery and approval process

1. Capture owner goals, intended users, success measures, constraints and operational context. Assign requirement IDs and record source, confidence and open questions.
2. Map real workflows, handoffs, user roles, access boundaries and exception handling. Clarify ambiguity with the owner rather than inventing behavior.
3. Define functional requirements and measurable non-functional targets: availability, latency, concurrency, volume, accessibility, privacy, residency, retention, cost and recovery objectives.
4. Describe data lifecycle, invariants, transaction boundaries, duplicate prevention, authorization, audit needs and conflict policy. Determine which offline behavior is actually required.
5. Define edge/failure cases: invalid input, unauthorized access, expired sessions, duplicate/retried requests, concurrent updates, network loss, interrupted transactions and external service failure.
6. Write independently observable acceptance criteria and representative synthetic examples; associate risk level and planned unit/integration/database/E2E verification with each requirement.
7. Assess technical feasibility and platform constraints; compare architecture alternatives using ARCHITECTURE.md. Record tradeoffs and unresolved evidence.
8. Present requirements, architecture, major technology decisions, phased implementation/testing/release roadmap and estimated costs for owner approval before application foundation implementation.

## Requirement record template

ID / source / workflow and actors / preconditions / behavior / data invariants / permissions / measurable acceptance criteria / failure cases / verification method / risk / dependencies / owner approval and date.

Track unresolved questions separately from approved requirements. Changes to approved behavior require impact analysis, updated acceptance tests and an ADR when architectural consequences are significant.
