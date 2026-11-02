# GramDrishti Productization Report

## Outcome

The Rural Intelligence portal is productized as GramDrishti, an evidence-led rural decision-support workspace. The existing survey, evidence, RAG, constrained Qwen, multimodal, recommendation, human-review, governance, dataset, reporting, and audit capabilities remain intact behind their existing API and permission boundaries.

## Product Identity

- Product name: GramDrishti
- Positioning: From field evidence to better rural decisions.
- Public description: A rural intelligence and decision-support platform for evidence-led public action.
- Shared brand implementation: `apps/web-portal/src/app/components/brand.tsx`
- Metadata and title: `GramDrishti | From field evidence to better rural decisions.`
- Local documentary imagery remains presentation-only and is never treated as governed evidence.

## Information Architecture

- `/` is a public overview with product purpose, operating model, decision trace, governance controls, and workspace entry.
- `/signin` is the explicit authentication surface.
- `/login` remains a compatibility route that redirects to `/signin`.
- `/app` is protected and redirects anonymous visitors to sign-in.
- Unknown routes use a branded not-found state with public overview and sign-in actions.
- Primary navigation is outcome-oriented: Overview, Field Intelligence, Evidence, AI Analysis, Recommendations, Evaluation, and Governance.
- Specialist tools remain in the permission-filtered secondary navigation.

## Role-Aware Workspaces

The frontend now presents distinct information lenses for existing and future organizational roles without granting authority:

| Role | Workspace lens | Primary focus |
| --- | --- | --- |
| `PANCHAYAT` | Panchayat Operations Workspace | Local conditions, evidence, and service issues |
| `MUNICIPALITY` | Municipality Coordination Workspace | Local service-area coordination |
| `BLOCK` | Block Coordination Workspace | Cross-village coordination |
| `DISTRICT` | District Intelligence Workspace | Cross-locality patterns and priorities |
| `STATE` | State Strategy Workspace | District comparison and program strategy |

The legacy `ADMINISTRATOR`, `AI_OPERATOR`, `AUDITOR`, `ANALYST`, and `FIELD_SURVEYOR` mappings remain supported. Every navigation item is still filtered by the permissions returned by the backend; role names are presentation metadata, not an authorization bypass.

## Authentication

- Existing password login remains available.
- Local email-code login and verified registration are available when the backend capability flag is enabled.
- Codes are delivered to local Mailpit in development, hashed at rest, expiring, single-use, rate-limited, and not exposed in the UI.
- New registrations do not self-select privileged roles; they receive the existing default field role after verification.
- Session expiry clears protected state and routes the user back to sign-in with an actionable message.
- Production email delivery still requires a trusted SMTP provider and secret injection; Mailpit is local-only.

## Workflow Surfaces

The application shell and individual views retain the existing API-backed functionality while presenting clearer hierarchy and state handling:

- Dashboard: workflow progress, status cards, next action, recent activity, and permission-aware empty states.
- Survey: library, search, pagination, creation, response submission, validation, and empty states.
- Evidence / RAG: upload/retrieval status, source metadata, citations, and failure states.
- AI Analysis and multimodal inspection: observations, retrieved evidence, source IDs, uncertainty, root causes, recommendations, and fail-closed states.
- Recommendations: actionable options with feasibility, risks, dependencies, evidence, and review state.
- Training Review: authenticated approve/correct/reject controls with provenance and safe review states.
- Human Evaluation and Multimodal Evaluation Lab: separate trace-review workflows with rubric and reviewer status.
- Governance / Dataset: governed records, approvals, and immutable-data context.
- Reports: authenticated downloads and explicit unavailable states.
- Profile and Settings: minimal account and workspace information without secrets.

## Accessibility and Responsive Behavior

- Semantic landmarks, headings, labelled controls, navigation names, and live status regions are retained across public and protected surfaces.
- Keyboard focus is visible and high contrast.
- Loading, empty, success, error, disabled, and unauthorized states are represented intentionally.
- Layouts use stable responsive constraints and avoid horizontal overflow at desktop, tablet, and mobile widths.
- Reduced-motion preferences are respected on the public overview.
- Images have descriptive alternative text and fixed responsive sizing behavior.
- The palette uses neutral surfaces, institutional green, muted blue, amber status emphasis, and restrained borders/shadows instead of decorative gradients.

## Files Added or Updated

- Brand and route surfaces: `apps/web-portal/src/app/components/brand.tsx`, `apps/web-portal/src/app/layout.tsx`, `apps/web-portal/src/app/login/page.tsx`, `apps/web-portal/src/app/not-found.tsx`, `apps/web-portal/src/app/signin/`
- Portal shell and workspace views: `apps/web-portal/src/app/page.tsx`, `apps/web-portal/src/app/globals.css`, `apps/web-portal/src/app/app/`
- Authentication UI: `apps/web-portal/src/app/components/account-access.tsx`
- Local email authentication: `services/core-backend/src/main/java/com/airural/platform/core/identity/`, `services/core-backend/src/main/resources/db/migration/V35__email_authentication_challenges.sql`
- Local operations: `docker-compose.yml`, `scripts/start-platform.ps1`, `config/env/local.example.env`, `docs/engineering/EMAIL_AUTH_LOCAL_SETUP.md`
- Verification: `apps/web-portal/tests/`, `apps/web-portal/playwright.config.ts`

## Verification

| Check | Result |
| --- | --- |
| Web portal unit tests | PASS: 25/25 |
| TypeScript typecheck | PASS |
| Web portal lint | PASS with warnings denied |
| Next.js production build | PASS |
| Browser E2E | PASS: 1/1 using installed Chrome |
| Public/protected route flow | PASS: `/` -> `/signin` -> `/app` |
| Role-aware navigation regression | PASS |
| Git diff whitespace check | PASS; existing LF-to-CRLF warning only |
| Focused backend authentication/RBAC/migration suite | PASS: 14 tests from the preceding auth pass |
| Backend package and Docker/health validation | PASS from the preceding auth/runtime pass |

The browser E2E uses mocked authentication responses for deterministic frontend coverage. It does not replace the focused backend integration suite or a production deployment verification.

## Remaining Product Boundaries

- The current backend exposes the legacy roles in local data; the new organizational role lenses are ready for profiles that return those role identifiers but do not invent role assignments.
- The single-page protected workspace remains the existing view-state architecture; no backend or AI workflow was redesigned.
- Local Mailpit email delivery is suitable for development only.
- A production release still needs real SMTP configuration, deployment secrets, operational dashboards, and live verification against the target environment.
