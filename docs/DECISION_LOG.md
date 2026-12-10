# Decision log

| ADR | Decision | Status | Basis |
| --- | --- | --- | --- |
| 0001 | Technology-independent Phase 0 | Accepted for this authorized task | Business requirements absent; avoid premature stack and infrastructure |
| 0002 | Standard-library repository checks and GitHub Actions | Implemented; execution evidence in VALIDATION.md | Existing Python available; no package install or application dependency required |
| 0003 | GitHub authoritative source with traceable deployments | Source adopted in option B, Sites retained as an evaluated alternative | [Phase 0 Sites assessment](SITES_FEASIBILITY.md) records the previous proposal |
| 0004 | Free-first standalone PWA with independently managed backend | Owner approved option B on 2026-12-08 | [Architecture decision and tradeoffs](superpowers/specs/2026-12-08-preptrack-free-first-design.md) |
| 0005 | Node, React, TypeScript, Vite, Supabase and static hosting pins | Proposed for implementation-plan review | [Version evidence and implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md) |
| 0006 | Store-account sessions and separate staff PINs for operational attribution | Proposed for owner review | [Shared phone workflow, manager access, and verification](superpowers/specs/2026-12-10-shared-store-phones-design.md) |

## ADR template for significant decisions

ID / title / date / status (proposed, accepted, rejected, superseded) / approved requirement IDs / context and constraints / alternatives / evidence and version dates / decision and rationale / why alternatives rejected / security, consistency, concurrency and cost impact / portability and migration / testing, CI and operations impact / rollback / unresolved questions / owner approval / supersedes.

Use a separate file under `docs/adr/` when the decision warrants detail; add its link here. Preserve rejected alternatives and superseded history rather than rewriting past decisions as if current.
