# Known issues and verification backlog

| Item | State | Impact / next action |
| --- | --- | --- |
| Business requirements absent | BLOCKED | Product architecture and feature implementation await owner requirements |
| Main protection | COMPLETED AND VERIFIED | Owner created active ruleset 28687317; effective main rules and protected=true verified. PR/check/thread/force-push/deletion gates active; no bypass actors. Human approval remains procedural (required review count 0). |
| Actions settings inaccessible | BLOCKED | Owner inspects enablement, allowed actions, default token and fork approval policy; actual run results in VALIDATION.md |
| Sites runtime/data/PWA/recovery fit | PLANNED | Revalidate evidence and perform approved feasibility test after requirements |
| GitHub-to-Sites automation | PLANNED | Only source-traceability procedure documented; no pipeline or API integration implemented |
| Independent review / final CI | See VALIDATION.md | Must use exact final head and resolve material findings before owner merge |
| Private security reporting | BLOCKED | Owner establishes verified confidential reporting route before production |
| Comprehensive secret scanning / SAST | PLANNED | Current check is narrow; assess supported tools, private-repo entitlement and costs after stack selection |
| Physical mobile verification | PLANNED | Browser automation is insufficient for iOS/Android install/service-worker behavior |
| Billing/usage quotas | BLOCKED | Owner checks GitHub Actions allowance and Sites entitlement; no spending authorized |

Use COMPLETED AND VERIFIED only with recorded evidence; IMPLEMENTED BUT NOT VERIFIED for configurations/procedures not exercised; PLANNED for future work; NOT APPLICABLE with reason; BLOCKED for missing access/input; REQUIRES USER APPROVAL for merge, architecture or release decisions. This document records limitations, not permission to weaken required gates.
