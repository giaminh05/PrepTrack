# Development workflow and governance

## Required lifecycle

1. Read approved requirements/current status, inspect existing code and identify affected components, invariants and regression/security risks.
2. Define acceptance criteria and an implementation/testing plan; use a short-lived `feat/`, `fix/`, `chore/`, `docs/` or `ci/` branch from current main.
3. Implement focused changes and meaningful tests, preserving validated behavior. Avoid unrelated rewrites.
4. Execute relevant cloud-local checks, self-review and update documentation. Record actual pass/fail/skipped/blocked results.
5. Push and open a PR against main using the template. Wait for CI; obtain independent review where available and security/architecture review for high-risk changes.
6. Classify findings Critical, High, Medium, Low or Informational. Resolve findings and rerun affected checks; Critical/High block release absent an explicit owner-reviewed exception with rationale, scope, mitigation and expiry.
7. Obtain owner approval before merge. Do not auto-merge or force-push main. Assess deployment readiness independently; release requires owner approval and smoke checks.

## Enforcement and review

Main currently reports `protected=false`. The owner changed the repository to public; listing rulesets now succeeds with an empty list, but creation and protection/settings API reads are denied by the integration (403). Passing checks and approval are procedural safeguards, not enforced GitHub guarantees. The owner must inspect the exact PR head, CI and review before manually merging; no agent is authorized to merge. The owner should manually configure PRs, the exact check context `repository-quality`, appropriate independent approvals where an eligible reviewer is available, stale-review dismissal and force-push/deletion prevention; see ENVIRONMENT_AUDIT.md. Recheck actual settings after configuration; never assume enforcement.

Self-review checks the diff against requirement IDs/acceptance criteria, unintended files, failure paths, security, adaptive safeguards and evidence. Independent reviewers inspect approved scope, actual diff and tests from a separate context; do not count author self-review as independence. A separate Codex reviewer is suitable for Phase 0. Codex Review integration availability/cost is not assumed; Qodo is not installed. Security and architecture specialists are conditional on risk. See TESTING_STRATEGY.md for CodeQL and Dependabot scope.

## Definition of done

Approved scope and acceptance criteria verified; relevant meaningful tests implemented and executed; required CI passing for the exact PR head; review findings resolved or explicitly accepted; regressions protected; docs/status updated; security/data integrity assessed; limitations disclosed; deployment/migration/rollback readiness evaluated where applicable. A file being written is not completion. Unavailable checks remain BLOCKED or IMPLEMENTED BUT NOT VERIFIED.

Maintain reviewed commit, PR and release identity. Document breaking changes/migrations before approval; never assume code rollback undoes data changes. Use the release procedure in DEPLOYMENT_WORKFLOW.md only after later authorization.
