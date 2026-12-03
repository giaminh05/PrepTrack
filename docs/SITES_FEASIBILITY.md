# Initial ChatGPT Sites feasibility assessment

Assessment date: 2026-12-04 (Asia/Bangkok). No Site was created, listed, inspected, deployed or modified; no previous project data was accessed. Sites is preferred, not an approved architecture. Evidence below is the current connected Sites tool schema and official bundled skill references available in this session, not an exercised PrepTrack deployment.

## Evidence sources

- [Sites workflow](skill://plugin_connector_1p_689987207de08191979cf68eca2941c6/sites/SKILL.md): hosting manifest, static/Worker outputs, packaging/source helper, publication and limits.
- [Storage](skill://plugin_connector_1p_689987207de08191979cf68eca2941c6/sites/references/storage.md): D1/R2 bindings and schema migration behavior.
- [Identity and secrets](skill://plugin_connector_1p_689987207de08191979cf68eca2941c6/sites/references/identity-and-secrets.md): hosted identity, service access and runtime variables.
- [Recurring updates](skill://plugin_connector_1p_689987207de08191979cf68eca2941c6/sites/references/recurring-updates.md): separately authorized unattended writers and cloud tasks.
- Native tool declarations: `create_source_repository_write_credential`, `save_site_version`, `get_site_version`, `list_site_versions`, `deploy_site_version`, `deploy_private_site_version`, `get_deployment_status`, runtime-variable and access-policy operations.

Skill URIs identify evidence read by the agent; they may require the connected plugin to reopen. Revalidate this evidence and current public official documentation during architecture selection; platform contracts can change.

| Topic | Documented/tool evidence | Verification still required |
| --- | --- | --- |
| Frameworks/runtime | Static output supported; server output is Cloudflare Worker ES module with fetch handler. A Vinext starter is supplied | Evaluate stable alternatives and supported build/runtime combinations from requirements; starter is not a selection |
| Worker constraints | 128 MB per isolate; HTTP external connections; raw TCP unavailable | CPU/request/size/time/subrequest quotas, compatibility flags and long-running behavior |
| Storage | D1 structured data and R2 files can be declared in hosting manifest; Sites provisions them | Transactions/concurrency suitability, quotas, isolation, region, export/retention/restore, cost |
| APIs | HTTP-based external connectivity; private HTTP tunnel bindings exposed by deployment tool | Destination reachability, egress policies, credentials, timeouts and costs |
| Secrets | Native production runtime-variable tools; no secrets in hosting manifest/client code | Scope, masking, access control, rotation and environment isolation; avoid assuming generic variables are a dedicated vault |
| Authentication | Sites-managed ChatGPT identity headers/sign-in and access policies documented; per-operation authorization still needed | Actual user populations, role/membership model, identity trust boundary and any external provider support |
| Background/schedules | Recurring updates can use authorized cloud tasks/writers without republishing | Native cron/queues/background limits and unattended access with exact requirements; no assumption of Supabase Cron |
| PWA | Static/Worker delivery is a plausible basis; no installability guarantee observed | Manifest/service-worker MIME/scope, response headers/cache, update behavior, Android/iOS and physical devices |
| Source export/import | Supported source repository credential/helper opens checkout, commits/pushes/packages; version tools record source SHA | Round-trip portability, complete export/reimport and independent reproducible build |
| GitHub authority | Sites uses its configured source branch and requires pushed source SHA to save a version | Direct GitHub source/deployment integration not verified; use proposed mapping/digest safeguards in DEPLOYMENT_WORKFLOW.md |
| Automation | Native version-save and deploy operations exist | No verified supported GitHub Actions deployment credential/API path; no auto-deploy configured |
| Private preview | Private owner-only publication tools exist; every deployment URL is production per tool contract | Dedicated staging/ephemeral preview and data isolation are unverified; never label private production as staging |
| History/rollback | Saved versions expose source provenance; deploy tools accept saved version IDs | Re-deploy/republish behavior, access settings and schema compatibility in an authorized spike |
| Backup/recovery | Source versioning exists; migrations may apply before Worker upload | No demonstrated database/file backup, point-in-time recovery or restore tooling; define/test before production |
| Cost/limits | Only Worker memory/network constraints above confirmed | Current account entitlement, traffic/storage/build quotas, overage, custom domains and support pricing |

## Conclusion and next evidence gate

Sites is a credible candidate for a static or Worker-compatible PWA. Full suitability is unproven until requirements establish data consistency, identity, offline behavior, operations and budgets. GitHub authority is a proposed governance decision; synchronized source/version mapping must be demonstrated. A future approved nonproduction feasibility test should verify the chosen runtime, authenticated persistence, source round-trip, PWA delivery, secret isolation and recovery without paid or production resources unless separately authorized.

No final technology or provider recommendation is made. Costs cannot be estimated responsibly without workload and verified current account pricing; no paid service or additional infrastructure was purchased.
