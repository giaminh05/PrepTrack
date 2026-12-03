# Phase 0 implementation plan

**Goal:** Create a technology-independent, cloud-first engineering foundation.
**Authority:** User's Phase 0 specification supplied on 2026-12-04 (Asia/Bangkok).
**Architecture:** Documentation and repository validation only. No application, provider, database or hosting selection.
**Tooling:** Existing Python 3 standard library and Git; GitHub Actions hosted runner.

## Constraints and decisions

- Work on `chore/project-foundation`; preserve `main`; create a PR, never merge.
- Execute in the existing dedicated cloud checkout; a second checkout adds no isolation benefit to this empty repository.
- Use focused Python repository checks rather than installing a framework or dependency ecosystem.
- Record unavailable permissions and platform verification as limitations, never as implemented controls.
- User explicitly authorized this execution; application architecture approval is a later gate.

## Tasks

1. Audit repository, runtime, registry access and GitHub capability endpoints. Record evidence in `ENVIRONMENT_AUDIT.md`.
2. Establish required governance documents, PR template, editor settings and ignore rules. Keep each topic authoritative in one file.
3. Write validator behavioral tests first: valid repository, absent/empty mandatory document, broken/escaping local link, whitespace, invalid UTF-8, credential indicator, unsafe secret file, unpinned action. Run before implementation; implement `scripts/check_repository.py`; run all tests and repository check.
4. Add a read-only, SHA-pinned workflow with PR/push/manual triggers, timeouts and concurrency. Verify the checkout release SHA against upstream GitHub.
5. Commit and push; open PR. Demonstrate an intentionally broken document on isolated `ci/negative-validation` branch, then restore and verify green without merging. Keep run evidence in `VALIDATION.md`.
6. Obtain independent whole-branch review; resolve material findings, rerun checks, update status and evidence, push final commits. No merge or deployment.

## Verification boundaries

- Python is maintenance tooling, not the selected application language.
- Markdown checks cover inline local file links, not remote availability, reference-style links or anchor correctness.
- Credential detection is a small heuristic, not comprehensive scanning or incident response.
- Review risks: PR code executes on disposable GitHub-hosted runners; no secrets or privileged triggers; no persistent checkout credentials.
- Workflow settings access, branch enforcement, billing, Sites deployment/PWA/data recovery require separate evidence.

## Execution ledger

Tasks 1–4 complete: audit and foundation implemented; initial local/hosted checks passed. Task 5 complete: push/PR succeeded, isolated negative CI failed as intended and recovery passed. Task 6: independent review completed; all findings addressed with regression checks; final push/current-head CI verification remains the handoff gate. Ruling: execute in the dedicated cloud checkout on the requested branch, with no additional worktree or application design approval round; user explicitly authorized Phase 0. No merge or deployment. See VALIDATION.md for execution evidence.
