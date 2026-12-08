# Deployment and release workflow

Status: The owner-approved deployment direction is a separate static PWA and managed backend under [option B](superpowers/specs/2026-12-08-preptrack-free-first-design.md). Follow [the implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md) for artifact verification, isolated pilot checks and owner release approval. The Sites-specific procedure below records the evaluated Phase 0 alternative.

## Authoritative source and drift prevention

GitHub is intended to be authoritative. Direct GitHub-to-Sites deployment has not been verified. Sites documents its own source repository and exact source-commit versioning; do not treat those commits as automatically identical to GitHub commits.

Proposed manual process after approval:

1. Verify approved PR merged, exact GitHub commit, successful CI and release approval. Rebuild from a fresh cloud checkout with locked dependencies and recorded runtime/tool versions; no dirty files.
2. Prepare Sites using its then-current supported source helper. Synchronize only the reviewed release tree; exclude credentials, Git metadata, caches and runtime data. Include required tracked hosting configuration through a reviewed follow-up change if registration first introduces an ID.
3. Record a deterministic source-file digest manifest, GitHub SHA/PR, Sites source SHA, build commands/runtime versions and artifact SHA-256. Compare the transferred source to the reviewed tree; explicitly allowlist and review any platform metadata differences. Stop on drift.
4. Push exact Sites source before saving a version; package output from that same source. Record saved version and source provenance. Saving is not deployment. Do not edit independently in Sites; bring proposed edits back through GitHub PRs.
5. Verify isolated staging/preview capability and audience before relying on it; a private Sites deployment URL is still production. Verify secrets and data targets before publication. Do not use production as a test sandbox.
6. Execute only owner-approved release; verify terminal deployment outcome, effective access policy, health, authenticated critical workflow and persistence readback. Record deployment/version/URL, timestamps, schema state and smoke results.

This is a reproducible procedure proposal, not an implemented GitHub automation. A later approved spike must demonstrate it end to end before production use.

## Recovery and environment gates

Identify development/test/staging/production isolation, owners, service accounts, secret stores, data retention, monitoring, recovery objectives and backup export before release. Use synthetic data in automated checks. Test restore into an isolated environment and measure recovery. Verify Sites resource/export/backup entitlements; do not infer them from Cloudflare product documentation.

Choose a known-good saved version only after verifying source/artifact provenance and current-schema compatibility. Confirm a supported republish/redeploy path at release time. Sites version history suggests code recovery, not automatic database restoration. Migrations can apply before Worker upload; failed deployment may leave schema changes. Prefer compatible expand/contract migrations, record applied migration state, and use tested forward repair or a separately approved data restore. Stop on uncertain state. Assess data loss and access changes before rollback.
