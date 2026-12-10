# Product requirements

Status: Owner approved the MVP workflows. See [PT-01 through PT-08 and acceptance examples](superpowers/specs/2026-12-08-preptrack-free-first-design.md#business-scope-and-acceptance).

## PT-09. Language and store time

The owner requested English and Vietnamese on December 9, 2026. English is the default for a browser with no saved choice. Staff can switch between VI and EN in place. The browser remembers the selection for navigation, reloads, labels, offline messages, and alerts. Keep store catalog names and staff-entered text as recorded. Translate application controls, categories, status messages, and default storage positions.

Norcross and Duluth use `America/New_York` for business dates and timestamps. A label's printed use-by date is inclusive through midnight in Georgia, with daylight saving handled by the timezone. Changing a phone's language or timezone preserves the business date and audit timestamps. A count started before midnight retains its original date and entered values. A new count uses the new business date.

## PT-10. Phone workflows

The owner requested an easier phone interface on December 9, 2026. Staff can filter inventory by store, item name, and low stock, then start a count at the selected store. Counting starts with one item category open. The form shows progress, supports filtering to uncounted entries, and accepts an explicit zero. It retains entries when filters, language, or pages change. Invalid entries are revealed and focused before the form is sent.

Normal navigation changes views in the current document. The browser Back and Forward buttons restore the view and store from the URL. Views share recent inventory for the signed-in account and revalidate in the background when older stock is shown on navigation or return to the app. The first quantity field fits above the navigation dock on a 320 × 568 px phone layout with filters closed. Staff can open the location and uncounted-line filters as needed.

Support Android and iPhone with the same installable PWA and one light theme. The owner identified The Bếp Norcross Reservations as a visual reference. PrepTrack uses its cream background and green accents.

Managers can start a batch while assignments load. The arrival of the assignment list preserves the current batch entries. On narrow screens the preparation date and storage location have separate rows. When staff save a batch, the label preview lets them move through each saved jar. Each jar has a downloadable, single-page PDF at 2.25 × 1.25 inches with its quantity, preparer, preparation date, and use-by date. The delivery screen surfaces active trips ahead of history and shows the recorded amount when the courier finishes a trip.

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
