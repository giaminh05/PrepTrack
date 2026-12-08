# Known issues and verification backlog

| Item | State | Impact / next action |
| --- | --- | --- |
| Phase 3 readiness | REQUIRES USER APPROVAL | Review the [versioned implementation plan](superpowers/plans/2026-12-08-preptrack-mvp.md) before foundation work |
| Main protection | COMPLETED AND VERIFIED | Owner created active ruleset 28687317; effective main rules and protected=true verified. PR/check/thread/force-push/deletion gates active; no bypass actors. Human approval remains procedural (required review count 0). |
| Actions settings inaccessible | BLOCKED | Owner inspects enablement, allowed actions, default token and fork approval policy; actual run results in VALIDATION.md |
| Actual Chowbus label printing | PLANNED | Owner photo establishes thermal, USB + Ethernet, ZPL and individually cut labels. Verify manufacturer/model, DPI, roll dimensions and print from the installed Android PWA |
| Free hosting and recovery | PLANNED | Confirm project creation permission, hosted entitlement, approved private export destination and restore readback |
| Independent review / final CI | See VALIDATION.md | Must use exact final head and resolve material findings before owner merge |
| Private security reporting | BLOCKED | Owner establishes verified confidential reporting route before production |
| Comprehensive secret scanning / SAST | PLANNED | Current check is narrow; assess supported tools, private-repo entitlement and costs after stack selection |
| Physical mobile verification | PLANNED | Browser automation is insufficient for iOS/Android install/service-worker behavior |
| Billing/usage quotas | PLANNED | Connector reports one Free organization and one visible active project. Confirm remaining capacity, authorization and Free hosting limits before use |

Use COMPLETED AND VERIFIED only with recorded evidence; IMPLEMENTED BUT NOT VERIFIED for configurations/procedures not exercised; PLANNED for future work; NOT APPLICABLE with reason; BLOCKED for missing access/input; REQUIRES USER APPROVAL for merge, architecture or release decisions. This document records limitations, not permission to weaken required gates.
