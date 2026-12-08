# Agent instructions

## Resume safely

Read README.md, docs/PROJECT_STATUS.md, docs/KNOWN_ISSUES.md and the documents relevant to the task before editing. Read docs/PRODUCT_REQUIREMENTS.md, docs/ARCHITECTURE.md and docs/DECISION_LOG.md to identify approved scope, architecture and milestone. Inspect existing implementation and git status; preserve unrelated edits and validated behavior. Repository records take precedence over assumptions from chat history. Communicate with the owner in Vietnamese; use professional English in repository artifacts.

## Product and release approvals

Follow the approved requirements and architecture linked in docs/PROJECT_STATUS.md. Present major stack decisions and the implementation plan for owner review before application foundation work. The approved cost target is USD 0 per month for application services. Get separate owner approval for spend, production resources, merge and release. Use synthetic data during development.

## Every material change

1. Understand approved requirements, inspect affected implementations, identify modules, business invariants and regression/security risks.
2. Define observable acceptance criteria and prepare an implementation/testing plan proportional to risk.
3. Use a short-lived descriptive branch; never develop application features on main. Keep changes focused; no unrelated refactoring.
4. Implement appropriate behavioral tests, including regression tests for confirmed bugs when feasible. Use synthetic data and isolated resources; never production credentials/data.
5. Run relevant local checks in the cloud and report actual commands/results. Phase 0 commands are in CONTRIBUTING.md. Never suppress failures, weaken assertions or claim unexecuted checks passed.
6. Self-review, open a PR, run CI, obtain independent review where available, resolve findings and rerun affected checks. Author self-review is not independent review.
7. Update relevant documentation, current status, unresolved risks and limitations. Preserve release/migration traceability.
8. Obtain owner approval before merge or release. Never auto-merge, force-push main, or enable automatic production publishing.

## Adaptive engineering rule

Any change to languages, frameworks, dependencies, databases, auth, APIs, jobs, infrastructure, architectural patterns or critical workflows must assess CI, tests, security, environment, documentation, monitoring, backup/recovery, deployment and rollback. Implement essential corresponding safeguards in the same effort. Record justified NOT APPLICABLE decisions rather than silently omitting safeguards.

## Completion and security

Apply the definition of done in docs/DEVELOPMENT_WORKFLOW.md. Critical/high findings block release unless the owner explicitly reviews and approves a documented exception. Never report persistence success before required storage succeeds. Code rollback does not restore database state. Never expose secrets in source, logs, PRs or client code. Disclose missing capabilities and approval requirements; do not claim procedural protections are enforced by GitHub.
