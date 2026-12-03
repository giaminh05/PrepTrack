# Decision log

| ADR | Decision | Status | Basis |
| --- | --- | --- | --- |
| 0001 | Technology-independent Phase 0 | Accepted for this authorized task | Business requirements absent; avoid premature stack and infrastructure |
| 0002 | Standard-library repository checks and GitHub Actions | Implemented; execution evidence in VALIDATION.md | Existing Python available; no package install or application dependency required |
| 0003 | GitHub authoritative source, traceable manual Sites handoff | Proposed; hosting path not exercised | Native Sites tooling has source/version provenance; direct GitHub deployment unverified |

No application architecture ADR is approved. ADR 0001/0002 do not select the eventual product language or framework. ADR 0003 requires validation and owner approval alongside architecture.

## ADR template for significant decisions

ID / title / date / status (proposed, accepted, rejected, superseded) / approved requirement IDs / context and constraints / alternatives / evidence and version dates / decision and rationale / why alternatives rejected / security, consistency, concurrency and cost impact / portability and migration / testing, CI and operations impact / rollback / unresolved questions / owner approval / supersedes.

Use a separate file under `docs/adr/` when the decision warrants detail; add its link here. Preserve rejected alternatives and superseded history rather than rewriting past decisions as if current.
