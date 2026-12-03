# Repository and cloud environment audit

Observed during Phase 0, 2026-12-04 (Asia/Bangkok). Commands were executed in `/workspace/PrepTrack`. Do not treat these observations as permanent entitlements. No secret values were read or written for this audit.

| Capability | Observation | Classification |
| --- | --- | --- |
| Repository | Private `giaminh05/PrepTrack`; only README.md tracked at baseline | COMPLETED AND VERIFIED |
| Default branch | `main`; remote HEAD and API agree; initial commit `bd37477311495b3bb54c63fe3e393dc144cbd3b5` | COMPLETED AND VERIFIED |
| Initial working tree | Clean `work` branch at initial commit | COMPLETED AND VERIFIED |
| Git identity | user.name and user.email configured; values intentionally omitted | COMPLETED AND VERIFIED |
| GitHub read | `git ls-remote --symref origin HEAD`, repository API and file read succeed | COMPLETED AND VERIFIED |
| Reported permission | Repository metadata reports pull/push/admin/maintain/triage true; not proof every integration endpoint is allowed | COMPLETED AND VERIFIED |
| Actual commit/push/PR | See VALIDATION.md for exercised writes and exact refs | Recorded there |
| Main enforcement | Branch API returns `protected=false` | COMPLETED AND VERIFIED |
| Protection detail API | HTTP 403: Resource not accessible by integration | BLOCKED |
| Rulesets | HTTP 403: Upgrade to GitHub Pro or make repository public | BLOCKED |
| Actions enabled/default permissions/allowed actions | Each settings endpoint HTTP 403: Resource not accessible by integration | BLOCKED |
| Workflow runs | Runs API readable; initially total_count=0. Execution evidence tracked separately | COMPLETED AND VERIFIED |
| Private vulnerability reporting | Security advisories API 404; this does not establish availability or absence | IMPLEMENTED BUT NOT VERIFIED |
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

The owner can inspect Settings → Actions → General for Actions enablement, allowed actions, read-only default workflow permissions and fork approval policy. To enforce protections on this private repository, evaluate supported GitHub plan options; no upgrade or visibility change is authorized. Until then, require owner inspection and manual merge only. Secret storage, preview ports, billing and future service access should be configured only after a demonstrated requirement and recorded verification.
