# Email Authentication and Local Inbox

## Local Use

The portal supports existing password sign-in, email-code sign-in, and verified registration. Email codes are an alternative sign-in method, not mandatory multi-factor authentication.

1. Start Docker Desktop and use the existing `scripts/start-platform.ps1` launcher, or run `docker compose up -d --build` from the repository root.
2. Open http://localhost:3000/signin.
3. Choose **Register** for a new account. Enter a name, username, email, password of at least 12 characters, and your organization code. The existing local platform organization code is `PLATFORM`; this is not a password or an administrator invitation.
4. Choose **Send verification code**. Open http://localhost:8025 and find the message addressed to your email. Local Mailpit captures mail; it does not deliver to your personal inbox.
5. Enter the six-digit code in the portal. Registration creates a `FIELD_SURVEYOR` account only. Additional authority must be assigned by an existing administrator through the existing role-management workflow.
6. For later access, choose **Email code** or use your password. Sign out from the sidebar when finished.

Existing accounts, reviews, datasets, and models are not reset. Do not create administrator roles by changing request payloads or database rows. A fresh environment without an administrator requires the project's separately controlled initial-administrator bootstrap, not privilege escalation through public registration.

## Delivery Configuration

Compose uses `axllent/mailpit:v1.27.8`. Its inbox and SMTP ports are bound to host loopback only. Messages are temporary local development data, capped at 100 messages.

| Variable                      | Local Compose default | Purpose                                                                            |
| ----------------------------- | --------------------- | ---------------------------------------------------------------------------------- |
| EMAIL_AUTH_ENABLED            | true                  | Enables email-code endpoints and requires email verification for new registrations |
| SMTP_HOST                     | mailpit               | Mail service hostname; use 127.0.0.1 when running the backend on the host          |
| SMTP_PORT                     | 1025                  | SMTP port                                                                          |
| SMTP_USERNAME / SMTP_PASSWORD | empty                 | Configure outside Git for an authenticated provider                                |
| SMTP_AUTH                     | false                 | Enable for an authenticated provider                                               |
| SMTP_STARTTLS                 | false                 | Set true for a STARTTLS provider; TLS then becomes required                        |
| EMAIL_AUTH_FROM               | no-reply@rural.local  | Sender address                                                                     |

The default application configuration leaves email authentication disabled until explicitly enabled. If mail delivery fails, the API returns `EMAIL_DELIVERY_UNAVAILABLE`; it never returns a code or silently logs one instead. With email authentication enabled, the legacy direct-registration endpoint returns `EMAIL_VERIFICATION_REQUIRED`. Existing password sign-in and token response contracts remain intact.

Use a verified sender and TLS-protected provider before external deployment. Do not expose Mailpit publicly. Mailpit is not a production mail provider. See the [Spring Boot email documentation](https://docs.spring.io/spring-boot/3.3/reference/io/email.html) and [Mailpit Docker documentation](https://mailpit.axllent.org/docs/install/docker/).

## API and Security

| Endpoint                            | Result                                                        |
| ----------------------------------- | ------------------------------------------------------------- |
| GET /api/v1/auth/email/capabilities | Available email methods and local-inbox indicator; no secrets |
| POST /api/v1/auth/email/login       | Email challenge; no access token                              |
| POST /api/v1/auth/email/register    | Pending registration challenge; no user created               |
| POST /api/v1/auth/email/verify      | Existing token contract after successful verification         |

Verification requires `challengeId` and a six-digit `code`. Registration uses the existing registration fields; it accepts no role/permission selection.

V35 adds `identity.email_challenges`. Codes and pending passwords are hashed. Challenges expire after 10 minutes. Verification uses a database write lock, supports one successful use, and permits at most five incorrect attempts per email/purpose hourly window. Resending does not reset this attempt budget. Resend cooldown is 60 seconds; at most five sends are allowed per email/purpose/hour. The existing HTTP limiter applies a tighter ten-request window to email-auth routes, using the actual remote peer rather than trusting arbitrary forwarded headers. Authentication responses are not cacheable. Add a trusted ingress limiter for multi-instance production deployments; the existing HTTP limiter is process-local.

Registration details are cleared after successful account creation. Expired challenge rows are deleted after one day by an hourly cleanup. Identity audit events record challenge IDs and outcomes, not codes. Verification rules follow the single-use, expiry, and rate-limit principles in the [OWASP token guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

## Verification

Run focused identity tests with the repository Maven wrapper. For Docker Engine 29 with the existing docker-java client, pass `-Dapi.version=1.44` to the migration test; this changes test-client negotiation, not Docker security or production behavior.

```powershell
$env:JAVA_HOME = 'C:\Program Files\Java\jdk-24'
.\mvnw.cmd -pl services/core-backend -am '-Dtest=EmailChallengeTests,EmailAuthenticationIntegrationTests,EmailAuthRateLimitTests,AuthenticationIntegrationTests,RbacIntegrationTests,JwtTokenServiceTests,TokenHashingServiceTests,PostgreSqlMigrationIntegrationTests' '-Dapi.version=1.44' '-Dsurefire.failIfNoSpecifiedTests=false' test
docker compose up -d mailpit
$env:EMAIL_DELIVERY_SMOKE = 'true'
.\mvnw.cmd -pl services/core-backend -am '-Dtest=LocalEmailDeliverySmokeTests' '-Dsurefire.failIfNoSpecifiedTests=false' test
Remove-Item Env:EMAIL_DELIVERY_SMOKE
```

The SMTP smoke test exercises the real API service and real Mailpit delivery but creates its test account only in an isolated in-memory test database. It does not create a live user or modify governed data. The project's container build remains Java 21; the host command above reflects the installed JDK used for this validation.

Related: [Security Constitution](../../.ceos/constitutions/security-constitution.md), [Coding Standards](../../.ceos/standards/coding-standards.md), and [Portal Readme](../../apps/web-portal/README.md).
