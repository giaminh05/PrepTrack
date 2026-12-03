# Repository and cloud environment audit

Observed during Phase 0, 2026-12-04 (Asia/Bangkok). Commands were executed in `/workspace/PrepTrack`. Do not treat these observations as permanent entitlements. No secret values were read or written for this audit.

| Capability | Observation | Classification |
| --- | --- | --- |
| Repository | Originally private; owner changed to public, confirmed by repository API; only README.md tracked at baseline | COMPLETED AND VERIFIED |
| Default branch | `main`; remote HEAD and API agree; initial commit `bd37477311495b3bb54c63fe3e393dc144cbd3b5` | COMPLETED AND VERIFIED |
| Initial working tree | Clean `work` branch at initial commit | COMPLETED AND VERIFIED |
| Git identity | user.name and user.email configured; values intentionally omitted | COMPLETED AND VERIFIED |
| GitHub read | `git ls-remote --symref origin HEAD`, repository API and file read succeed | COMPLETED AND VERIFIED |
| Reported permission | Repository metadata reports pull/push/admin/maintain/triage true; not proof every integration endpoint is allowed | COMPLETED AND VERIFIED |
| Actual commit/push/PR | See VALIDATION.md for exercised writes and exact refs | Recorded there |
| Main enforcement | Owner-created active ruleset 28687317; effective rules verified and branch API now returns `protected=true` | COMPLETED AND VERIFIED |
| Protection detail API | HTTP 403: Resource not accessible by integration | BLOCKED |
| Rulesets | Owner-created Protect main active; detail/effective-rule GET succeeds; prior agent POST denied (403) | COMPLETED AND VERIFIED |
| Actions enabled/default permissions/allowed actions | Each settings endpoint HTTP 403: Resource not accessible by integration | BLOCKED |
| Workflow runs | Runs API readable; initially total_count=0. Execution evidence tracked separately | COMPLETED AND VERIFIED |
| Private vulnerability reporting | Security advisories API 404; this does not establish availability or absence | BLOCKED |
| Existing runtime | Python 3.12.14, Node v24.22.3, npm 11.19.1, Git 2.56.1, gh executable available | COMPLETED AND VERIFIED |
| Registry access | HTTPS HEAD npm registry and PyPI simple endpoints each HTTP 200; no dependencies installed | COMPLETED AND VERIFIED |
| General internet | Cloud status reports enforced restricted outbound policy with package-manager/GitHub hosts; successful allowed requests do not prove unrestricted access | COMPLETED AND VERIFIED |
| Secret configuration | Environment status reports empty secret bindings and runtime variables; supported configuration surface exists, injection/rotation untested | IMPLEMENTED BUT NOT VERIFIED |
| Inbound access | Only SSH portal reported; no HTTP preview portal configured; no app server started | COMPLETED AND VERIFIED |
| Cloud continuity | Local checks use standard tools and repository instructions; no personal-machine dependency | Implemented; fresh independent checkout evidence in VALIDATION.md |

## Reproduce permission checks

Use `gh api` (or the configured GitHub connector) for `repos/giaminh05/PrepTrack`, `branches/main`, `branches/main/protection`, `rulesets`, `actions/permissions`, `actions/permissions/workflow`, `actions/permissions/selected-actions` and `actions/runs`. Do not print authentication headers, credentials or full environment variable listings. Endpoint errors must be recorded; a repository admin flag does not override integration scopes or plan restrictions.

The selected cloud configuration reports connected/running, an enforced restricted network policy and a shared desktop available on demand. Its writable task checkout and temporary directories support this work. Cloud-local state is not the knowledge store; committed docs and GitHub refs are. Runtimes and portals can change across environments; rerun the audit after configuration changes.

## Manual follow-up

The owner can inspect Settings → Actions → General for Actions enablement, allowed actions, read-only default workflow permissions and fork approval policy. The owner has changed the repository to public. The prior private-plan limitation no longer occurs when listing rulesets, but the configured integration cannot create a ruleset (HTTP 403). Configure protection manually using the instructions below; no upgrade is currently indicated by this endpoint. Until protection is verified, require owner inspection and manual merge only. Secret storage, preview ports, billing and future service access should be configured only after a demonstrated requirement and recorded verification.

## Public-repository follow-up

The owner reported changing visibility to public; the GitHub connector independently confirmed `visibility=public`. Rechecks: rulesets GET returns HTTP 200 with `[]`; main still reports `protected=false`; protection details and all three Actions settings reads still return HTTP 403. A single authorized attempt to create an active main ruleset returned HTTP 403 `Resource not accessible by integration`; no rule was created or existing setting changed. This is a GitHub integration permission denial, not an automatic sandbox approval rejection.

Owner setup: open Settings → Rules → Rulesets and create an active branch ruleset for `refs/heads/main`. Require pull requests and the exact status-check context `repository-quality`; require branches to be up to date; block branch deletion and force pushes; require review threads resolved. Avoid broad bypasses. Require an approving reviewer only if another eligible reviewer is available: an author cannot approve their own PR. Owner authorization and independent agent review remain procedural requirements even when the approving-review count is zero. After saving, re-read rules and verify effective protection before calling it enforced. Do not merge PR #1 as part of setup.

## Owner-created protection verified

After the owner reported saving the ruleset, API checks verified ruleset `28687317`, name `Protect main`, enforcement `active`, target `branch`, condition `~DEFAULT_BRANCH` (main), no exclusions and empty bypass actors. The current integration reports `current_user_can_bypass=never`. `GET rules/branches/main` returns deletion, non_fast_forward, pull_request and required_status_checks rules from that ruleset; branch metadata reports `protected=true`.

PR parameters: required approving review count 0; required review thread resolution true; stale-review dismissal, code-owner review and last-push approval false. Required check: `repository-quality`, integration 15368 (GitHub Actions), strict up-to-date policy true, enforcement on creation enabled. Owner approval remains a procedural gate, not an enforced approving-review requirement. No destructive push/delete or merge was attempted to test these settings; verification is readback of active/effective GitHub rules. This supersedes the earlier empty/unprotected observations and resolves the main-protection blocker without granting additional integration access.
