# Security policy

No application or supported release exists yet. Report suspected vulnerabilities privately to the repository owner through GitHub private vulnerability reporting if enabled; otherwise contact the owner through an already established private channel. Private reporting availability has not been verified. Do not open an issue containing credentials, sensitive data or exploit details. No separate security email address or response SLA is established.

If a secret is exposed, revoke/rotate it with its owner first, assess access and affected data, then arrange history cleanup. Deleting a file alone is insufficient. Never paste secrets into an AI chat, logs, source or PR.

## Engineering controls

- Server-side authorization on every protected operation; authentication alone is insufficient.
- Validate inputs and outputs, enforce database invariants and transactions where applicable, assess concurrency/idempotency and audit needs.
- Review session handling, XSS, injection, CSRF, sensitive data, rate limiting, dependency risks and least privilege during architecture selection.
- Isolate development, test, staging/private preview and production. Use synthetic data and sandbox services; never production credentials in CI.
- Use platform secret stores, document variable names only, redact diagnostics and keep server secrets out of browser bundles.
- Before production, approve a threat model, backup/restore drill, incident ownership, monitoring and recovery objectives.

Phase 0 contains a limited credential-pattern check, not comprehensive secret detection or a security audit. History scanning, push protection, dependency scanning and application SAST remain to be evaluated. See [testing strategy](docs/TESTING_STRATEGY.md).
