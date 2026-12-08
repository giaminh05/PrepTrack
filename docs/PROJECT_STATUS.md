# Project status

Last updated: 2026-12-08 (Asia/Bangkok).

## Current phase

The owner merged engineering foundation [PR #1](https://github.com/giaminh05/PrepTrack/pull/1) into main at `7edc0c17150be6bc1a9e9c1de91e94252d3acf3e`. [Repository quality CI](https://github.com/giaminh05/PrepTrack/actions/runs/47184937644) succeeded at that commit. See [historical validation](VALIDATION.md).

The owner approved the two-store MVP workflow, a standalone PWA and managed backend under option B, and a USD 0 monthly application services target. The [approved architecture](superpowers/specs/2026-12-08-preptrack-free-first-design.md) defines PT-01 through PT-08 and their acceptance examples. The [versioned implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md) was approved for direct implementation. The feature branch contains the PWA, PostgreSQL migrations, Edge handlers and tests. See the [pilot runbook](PILOT_RUNBOOK.md).

## Verification status

- The printer sticker establishes USB + Ethernet and ZPL for the store's thermal label printer. The print profile uses 2.25 × 1.25 inch Chowbus media as a starting point. Validate actual dimensions, DPI, the Android print path and physical results at the store.
- A read-only Supabase check returned one Free organization and one visible active project. Confirm creation rights and the intended Free project slot before provisioning. Plan private backup custody and an isolated restore trial before pilot release.
- Phase 0 primary branch protections remain documented in [development workflow](DEVELOPMENT_WORKFLOW.md). Local verification covers the PWA and the PostgreSQL workflows. Hosted CI, actual devices, verified backup custody and owner release approval remain pilot gates. Follow [known verification items](KNOWN_ISSUES.md) and the implementation test gates as evidence arrives.

## Resume checklist

Read the linked requirement, architecture and plan before changing files. Inspect git status and the latest main revision. Verify the selected package versions, exact lockfile and CI when introducing the application foundation. Use synthetic local fixtures and obtain owner authorization before merge or release.
