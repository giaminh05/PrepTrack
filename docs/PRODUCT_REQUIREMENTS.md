# Product requirements

Status: PLANNED. Business requirements have not been supplied; no product functionality, user roles, data entities or business invariants are approved. The name PrepTrack supplies no requirements.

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
