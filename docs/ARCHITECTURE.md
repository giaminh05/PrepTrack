# Architecture

Status: The owner approved [option B and a USD 0 monthly application services target](superpowers/specs/2026-12-08-preptrack-free-first-design.md) on 2026-12-08. The proposed versioned stack and checks are in the [implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md). Python supports the existing repository maintenance checks.

## Confirmed constraints

- Cloud-first development with a fresh-workspace recovery path.
- Mobile-first PWA; Android Chrome and iOS Safari compatibility require explicit verification.
- Option B uses a separately hosted static PWA and managed data services. The [Sites feasibility assessment](SITES_FEASIBILITY.md) records the alternate evaluated in Phase 0.
- GitHub is the authoritative source. Map reviewed GitHub source to the exact build artifact and deployed version.
- No business functionality, infrastructure or production deployment during Phase 0.

## Selection process

Use approved requirements to compare at least two viable architectures, including a simpler option. For each candidate, verify current official versions, support lifecycle, stable releases, maintenance, security advisories and compatible combinations. Document evidence date and distinguish documented support from an exercised capability. Do not adopt beta technology without a justified, explicitly approved exception.

Compare Sites/runtime compatibility; PWA assets, service worker and header control; maturity/security/performance; data model, database constraints, transaction isolation and concurrency; auth/session boundaries; testability; cloud developer experience; predictable operating cost; portability/vendor lock-in; export/migration and long-term maintenance. Reject candidates that cannot meet critical invariants even if deployment is convenient.

Capture decisions in ADRs using DECISION_LOG.md. Owner approval of architecture and major technology choices is required before application scaffolding.

## PWA evaluation after selection

Test responsive layouts, icons/manifest, installability, standalone mode, touch and accessibility; service-worker lifecycle, cache invalidation and version updates; session persistence and network interruption; Android/iOS/tablet/desktop behavior. Prevent caching private or decision-critical stale responses. A UI success state requires confirmed persistence. Offline writes, synchronization, conflict handling, background sync and push are conditional on requirements, never default features.

Automated browser emulation does not prove physical-device installation or OS background behavior. Plan real Android Chrome and iOS Safari checks before release.
