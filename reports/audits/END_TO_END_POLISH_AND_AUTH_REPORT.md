# End-to-End Polish and Local Email Authentication

## Scope

This pass polished the existing civic-facing web portal and added an optional, locally testable email-code authentication path. Existing survey, evidence, AI, RAG, recommendation, evaluation, governance, and dataset behavior remains behind the existing API contracts and permission checks.

## Product Surface

- Public overview at `/` with clear Rural Intelligence identity, field-to-decision trace, governance language, responsive layout, accessible image alt text, reduced-motion support, and a direct workspace entry point.
- Dedicated `/signin` flow with password sign-in, email-code sign-in, verified registration, explicit loading/error/success states, password visibility control, resend cooldown, and session-expiry messaging.
- Protected `/app` workspace with permission-aware navigation, active state, compact workspace identity, sign-out, responsive navigation, and protected-state cleanup when a token expires or is rejected.
- Survey library with authenticated read/search/pagination and separate authoring controls for users who hold the existing survey permissions.
- Evidence, AI Inspection Lab, root-cause, recommendation, training-review, human-evaluation, report, profile, and settings views retain their existing functionality while using clearer empty, disabled, unauthorized, loading, and error states.
- Report downloads now use the authenticated API client instead of exposing unauthenticated download links.

## Email Authentication

Local Compose starts Mailpit on:

- Inbox: `http://localhost:8025`
- SMTP: `localhost:1025`

The portal reads `GET /api/v1/auth/email/capabilities` and keeps email sign-in and registration independently switchable. The backend provides:

- `POST /api/v1/auth/email/login`
- `POST /api/v1/auth/email/register`
- `POST /api/v1/auth/email/verify`

Codes are hashed at rest, expire after ten minutes, are single-use, and are protected by resend, attempt, HTTP, and no-store controls. Registration does not accept a role from the client; verified users receive the existing default field role. The legacy direct registration endpoint requires email verification when the feature is enabled.

Migration V35 adds `identity.email_challenges` and was validated through PostgreSQL/Testcontainers. No existing user, review decision, dataset, evaluation artifact, or AI result was modified by this work.

## Local Startup

Run from the repository root:

```powershell
.\scripts\start-platform.ps1
```

The script checks Docker, starts the existing Compose topology, waits for the portal, backend, AI, and RAG readiness endpoints, and prints the Mailpit inbox URL. Use `-NoBuild` when local images are already current.

For local email authentication, open `/signin`, choose **Register** or **Email code**, then read the code from Mailpit. The local organization code is `PLATFORM`; it is not a password.

## Verification

- Backend package: passed.
- Focused backend suite: 14 tests passed, including email challenge unit/integration tests, HTTP rate limiting, real Mailpit delivery, RBAC, authentication, and PostgreSQL/Flyway migration validation through V35.
- Web portal unit tests: 24 passed across 3 files.
- Web portal typecheck: passed.
- Web portal lint: passed with warnings denied.
- Web portal production build: passed.
- Admin portal test: 1 passed.
- Admin portal production build: passed.
- Browser E2E: 1 passed using the installed Chrome executable, covering public overview, protected-route redirect, password sign-in, and workspace entry.
- Local HTTP checks: `/`, `/signin`, `/app`, backend health, email capabilities, and Mailpit API responded successfully. The rebuilt backend returned `emailCodeEnabled=true`, `registrationEnabled=true`, and `localInbox=true`.
- Root npm dependency audit: 0 vulnerabilities.

## Remaining Operational Boundary

Mailpit is intentionally local-only and must not be exposed outside development. A production deployment still needs a trusted SMTP provider, TLS, sender verification, secret injection, and a multi-instance rate-limit strategy. No production SMTP secret is committed.
