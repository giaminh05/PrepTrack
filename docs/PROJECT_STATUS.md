# Project status

Last updated: 2026-12-04 (Asia/Bangkok).

## Current phase

Owner merged PR #2 (ci/negative-validation) into main at e4dd899d59b4b5548a9341117fa59e6951923d25. That branch had its intentional failure restored before merge, but contains only the initial foundation; the later review fixes and full handoff remain in PR #1. PR #1 has been synchronized with this main and must still be reviewed/merged to finish integration. See VALIDATION.md.

Phase 0: technology-independent engineering foundation. Branch: `chore/project-foundation`, based on initial main commit `bd37477311495b3bb54c63fe3e393dc144cbd3b5`. Commit/PR/run identities are maintained in [validation evidence](VALIDATION.md) to avoid duplication and self-referential commit hashes.

## Delivered scope

Governance documents, agent continuity instructions, PR conventions, repository validator and behavioral tests, least-privilege SHA-pinned Actions workflow, weekly Actions Dependabot configuration, requirements/architecture approval process, adaptive security/testing/release strategy and evidence-based Sites assessment.

Local 18-test suite and repository validation pass. Initial hosted push/PR CI, deliberate negative CI and recovery are verified. Independent review findings were fixed with regression checks. Exact current-head CI is linked from VALIDATION.md; verify it before merge. Dependabot is configured but its scheduled operation is not verified before default-branch activation. Repository visibility is now verified public. COMPLETED AND VERIFIED: owner-created active ruleset Protect main (28687317) applies to the default branch main; branch API reports protected=true. It enforces PRs, resolved review threads, current-branch CI repository-quality, and blocks deletion/force pushes, with no bypass actors. Required approving review count is zero; owner authorization remains procedural. No application stack, dependencies, database, business features, Site or deployment has been created. No production credentials or paid services were introduced.

## Decisions and gates

Accepted Phase 0 constraints and implemented maintenance-tool choices are in DECISION_LOG.md. Application architecture has no approval. GitHub authoritative source with manual Sites source mapping is proposed and untested.

- REQUIRES USER APPROVAL: merge this Phase 0 PR after review and passing CI.
- BLOCKED: business requirements; Actions settings permissions; verified pricing and platform recovery/preview capabilities.
- PLANNED: requirements discovery, architecture alternatives and owner approval before application foundation.
- NOT APPLICABLE: application build/unit/database/E2E/deployment smoke testing, because no application exists.

## Resume checklist

Read AGENTS.md and linked docs, inspect git status and latest remote PR head, rerun CONTRIBUTING.md checks and verify current CI. Preserve unrelated work. Do not repeat completed work or start application scaffolding. See KNOWN_ISSUES.md for blockers.

Stop after this foundation PR. Next action is owner review and provision of actual business requirements; follow the gated roadmap thereafter.
