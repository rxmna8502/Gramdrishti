# P0/P1 CI Validation Report

Date: 2026-08-28  
Branch: `main`  
Repository: `SAIRAMANALADI/root-cause-detector`

## Commits

- P0/P1 implementation: `db2de9f8cd2c9deddefe329ec1bf40689dc9a414`
- Backend CI trigger and Docker validation: `e733efb2f536e2bd0f41e28cfd625a5e46751b47`
- CI attestation workflow adjustments: `56ce41111592452d39e6e5b9f2e1876f3dd5b84c`, `9ffc98cc28c30e881b4e14fd2374a964ca466025`
- Final private-repository workflow gates: `5883ecd17ad76f7ccfe5cd4dbef72b0c9e9c23e8`

The current branch was pushed to `main`. No merge operation was performed. The unrelated frontend redesign/generated changes remained unstaged and uncommitted.

## CI runs

- [Backend run 33187973186](https://github.com/SAIRAMANALADI/root-cause-detector/actions/runs/33187973186) — passed
- [Production Hardening run 33188916276](https://github.com/SAIRAMANALADI/root-cause-detector/actions/runs/33188916276) — image/SBOM jobs passed; quality gate stopped at existing formatter drift
- [Security Scan run 33188916284](https://github.com/SAIRAMANALADI/root-cause-detector/actions/runs/33188916284) — passed
- [Top-level CI run 33188916146](https://github.com/SAIRAMANALADI/root-cause-detector/actions/runs/33188916146) — failed only at repository-wide format check

## Migration result

Passed in the Backend run on GitHub Ubuntu with Docker/Testcontainers:

- `PostgreSqlMigrationIntegrationTests` executed against PostgreSQL 16, not H2 and not compilation-only.
- A clean PostgreSQL instance applied V1 through V34 successfully.
- Flyway reported `Successfully applied 34 migrations ... now at version v34`.
- Flyway validation reported `Successfully validated 34 migrations`.
- The test passed: 1 test, 0 failures, 0 errors, 0 skipped.
- The final schema/table assertions passed, and Maven verify completed successfully.

## Security contract result

Passed in the same Backend run:

- `SecurityEndpointPermissionContractTests` passed: 3 test methods, 0 failures, 0 errors, 0 skipped.
- All 26 protected endpoint cases assert the required three states: no token → 401, unrelated permission → 403, required permission → allowed.
- The identity endpoint no-token case and public login/register/refresh cases also passed.
- No application security behavior was changed.

## Maven and Docker result

- Maven verify passed with 162 tests, 0 failures, 0 errors, 0 skipped.
- Backend `docker info` passed on the GitHub runner with Docker Engine 28.0.4.
- Production Hardening built all six configured images successfully: core-backend, web-portal, admin-portal, ai-inference-service, rag-service, and agent-orchestrator.
- SBOM generation/upload and license policy scan passed.
- Security Scan dependency scan, npm audit, container image builds, and Trivy scans passed.
- Trivy SARIF upload is explicitly skipped for this private user-owned repository because GitHub returned `Resource not accessible by integration`; the scans themselves still execute.
- Signed provenance is explicitly skipped for this private user-owned repository because GitHub returned `Feature not available for user-owned private repositories`; image builds still pass.

## Failures and remaining issues

- The top-level CI and Production Hardening quality gate fail at `npm run format:check` because 41 existing files are not Prettier-clean. The gate prevents Compose/frontend checks from running. Those unrelated files were not reformatted or committed.
- Full local `git diff --check` still reports an unrelated pre-existing blank line at EOF in `apps/web-portal/src/app/globals.css`; staged P0/P1/workflow diffs passed `git diff --cached --check`.
- On Windows, Docker CLI health is available locally, but Testcontainers cannot start through the selected Docker Desktop named pipe. This is distinct from CI: GitHub Ubuntu connected Testcontainers to Docker and executed the PostgreSQL migration test successfully.
- No datasets, AI/RAG logic, training code, or frontend redesign work was modified for this milestone.
