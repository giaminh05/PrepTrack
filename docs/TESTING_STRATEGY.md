# Testing and adaptive CI strategy

## Implemented Phase 0 checks

Run `python3 -m unittest discover -s tests -v`, `python3 scripts/check_repository.py` and `git diff --check`. The workflow runs the test suite and repository validator; `git diff --check` is a local pre-commit check. Hosted validation runs on pull requests and pushes to main, chore/project-foundation and ci/negative-validation; manual dispatch is defined but available only after the workflow reaches the default branch. No deploy job exists.

The repository validator checks mandatory nonempty records, UTF-8/LF/final newline/trailing whitespace, inline local Markdown file links, selected dangerous filenames, common credential markers and immutable external workflow action pins. It checks tracked and nonignored new files. It rejects symlinks. It does not validate Markdown anchors/reference links, remote URLs, YAML semantics, every credential format, binary secrets or Git history. Adding an asset must explicitly assess scanning and validation needs. The real GitHub run is the workflow execution evidence.

Behavior tests use temporary synthetic repositories and assert valid input, missing/empty documents, broken/escaping links, whitespace/encoding, credential redaction and action pinning. No placeholder business tests exist. Evidence and negative CI runs belong in [validation](VALIDATION.md).

## Risk-based expansion, part of each architectural change

| Trigger | Required evaluation and appropriate gates |
| --- | --- |
| Language/framework/dependencies | Pin supported runtime/tool versions, commit lockfile, frozen install, formatting, lint, type checks, build, vulnerability scanning and applicable SAST |
| Business rules | Unit tests for independent expected calculations, validation, transformations and invariants; set meaningful coverage targets once risks are known |
| Services/auth/external APIs | Integration and API contracts; valid/invalid/expired identity; server authorization; retries, timeouts, sandbox or deterministic mocks |
| Persistence/migrations | Constraints, referential integrity, transactions, concurrent updates, duplicate prevention, authorization, fresh/upgrade migrations, failure recovery and consistency |
| Critical user workflow | E2E across UI/backend/persistence, negative paths, repeat submission, interrupted requests and regression protection |
| UI/PWA | Accessibility, touch/responsive and cross-browser checks, service-worker update/cache behavior; distinguish automation from real devices |
| Workload/availability targets | Performance/load tests, observability, alerting and deployment smoke checks with measured budgets |
| Confirmed bug | Regression test reproducing the defect where feasible; document any technical exception |

All changes also evaluate security, environment isolation, documentation, monitoring, backup, release and rollback. Record applied gates or a reasoned NOT APPLICABLE decision in the PR. No arbitrary coverage target substitutes for invariant coverage.

## CI security and release gate

Use `pull_request`, not `pull_request_target`, for contributor code. Run only on disposable GitHub-hosted runners with read-only contents permission and no deployment/production credentials. Pin external Actions to verified full commit SHAs; disable checkout credential persistence; bound timeout and cancel superseded branch runs. Fork PRs may require GitHub owner approval under account policy, which is not inspected here. Avoid secrets, cache publishing, artifact execution from untrusted workflows and interpolating PR content into shell commands.

No continue-on-error or suppressed failures. CI success cannot prove PR code is benign: reviewers must inspect workflow/check modifications themselves. The active main ruleset enforces the exact status-check context `repository-quality` from GitHub Actions with strict up-to-date checks. Owner approval remains procedural because the required approving review count is zero. Preserve this job identifier when extending CI or update required-check configuration with owner coordination.

Dependabot for GitHub Actions is configured for weekly updates; verify each changed SHA against its upstream release. Application dependency updates and vulnerability/SAST tools will be chosen after stack selection. CodeQL is deferred: no application language/build exists and private-repository entitlement is unverified. Codex Review or a separate reviewer can provide independent review; Qodo is optional pending benefit, permissions, privacy and cost assessment. None replaces human release approval.
