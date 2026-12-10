# Known issues and verification backlog

| Item | State | Impact / next action |
| --- | --- | --- |
| Hosted pilot availability | PLANNED | Apply the reviewed design and [runbook](PILOT_RUNBOOK.md) after target account and owner release authorization |
| Main protection | COMPLETED AND VERIFIED | Owner created active ruleset 28687317; effective main rules and protected=true verified. PR/check/thread/force-push/deletion gates active; no bypass actors. Human approval remains procedural (required review count 0). |
| Actions settings inaccessible | BLOCKED | Owner inspects enablement, allowed actions, default token and fork approval policy; actual run results in VALIDATION.md |
| Actual hosted Supabase gateway | PLANNED | The CLI needs a writable home configuration. PostgreSQL tests and independently typed Edge handlers are available in Cloud. Verify real Supabase Auth and Functions in an approved pilot environment. |
| Actual Chowbus label printing | BLOCKED | The owner's iPhone test opened the system print sheet and reported “No AirPrint Printers Found.” Confirm the printer's connection and same-network discovery. The sticker establishes USB, Ethernet and ZPL. Android discovery and physical output still need verification. Follow the [phone print calibration](../tests/fixtures/print-calibration.md). |
| Free hosting and recovery | PLANNED | Confirm project creation permission, hosted entitlement, approved private export destination and restore readback |
| Independent review / final CI | IMPLEMENTED BUT NOT VERIFIED | Independent review covered the initial MVP head. Local regressions passed after fixes. Exact final PR head and hosted CI are pending. See [validation](VALIDATION.md#preptrack-mvp-local-validation). |
| Private security reporting | BLOCKED | Owner establishes verified confidential reporting route before production |
| Comprehensive secret scanning / SAST | PLANNED | Current check is narrow; assess supported tools, private-repo entitlement and costs after stack selection |
| Physical mobile verification | PLANNED | Browser automation is insufficient for iOS/Android install/service-worker behavior |
| Prep entry while assignments load | COMPLETED AND VERIFIED | A delayed assignment response preserves the manager's in-progress jar quantities, unit, and date. See [workflow verification](VALIDATION.md#same-document-navigation-and-prep-entry). |
| Billing/usage quotas | PLANNED | Connector reports one Free organization and one visible active project. Confirm remaining capacity, authorization and Free hosting limits before use |

Use COMPLETED AND VERIFIED only with recorded evidence; IMPLEMENTED BUT NOT VERIFIED for configurations/procedures not exercised; PLANNED for future work; NOT APPLICABLE with reason; BLOCKED for missing access/input; REQUIRES USER APPROVAL for merge, architecture or release decisions. This document records limitations, not permission to weaken required gates.
