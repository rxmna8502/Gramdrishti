# Navigation, Routing, and UX Consistency Audit

Date: 2026-09-15
Scope: `apps/web-portal` and `apps/admin-portal` frontend navigation and interaction surfaces.

## Architecture Contract

The web portal intentionally uses a small route surface and a protected workspace shell:

| Route         | Contract                                              | Access        |
| ------------- | ----------------------------------------------------- | ------------- |
| `/`           | Public GramDrishti overview                           | Public        |
| `/signin`     | Password, email-code, and registration entry          | Public        |
| `/login`      | Compatibility redirect to `/signin`                   | Public        |
| `/app`        | Authenticated workspace; view selected in shell state | Authenticated |
| `/api/health` | Frontend health contract                              | Service       |
| `/_not-found` | Branded unknown-route state                           | Public        |

The workspace has one canonical `navigationConfig` with 15 protected view destinations. The
primary and secondary sidebar groups are derived from that config. The browser URL remains `/app`
while the selected workspace view is stateful by design; this preserves the existing architecture
and API boundary instead of creating unsupported pseudo-routes.

## Findings and Changes

### Fixed: protected CTA intent was discarded

Public CTAs for Live Decision Trace and AI Inspection Lab accepted a view argument, but the parent
handler ignored it and always navigated to `/app`. The handler now:

- carries an unauthenticated requested view as `/signin?next=...`;
- carries an authenticated requested view as `/app?view=...`;
- validates the requested view against the canonical navigation config and the authenticated
  profile permissions;
- falls back to Overview with the existing access message for unauthorized or unknown views.

The intent is consumed after session establishment, then the URL is normalized back to `/app`.

### Fixed: existing AI Analysis view was unreachable

An existing `AI Analysis` view and `AiAnalysisView` renderer remained in the application, but no
current navigation item could activate it. It is now exposed as the permissioned secondary
`Analysis console` destination. This preserves the existing view rather than removing behavior.

### Confirmed: navigation and interaction coverage

- Sidebar primary navigation is generated from the canonical config and exposes active state with
  `aria-current="page"`.
- Secondary tools use the same config and preserve permission filtering.
- Role-specific workspace lenses filter presentation only; backend RBAC remains authoritative.
- Dashboard workflow CTAs call the same guarded `navigateTo` handler as the sidebar.
- Survey pagination, selection, creation, submission, evidence upload, AI execution, review,
  report generation, downloads, profile, settings, and sign-out controls have concrete handlers.
- Loading, disabled, error, success, empty, and unauthorized states are present in the inspected
  workflow surfaces.
- Public anchors `#top`, `#purpose`, `#approach`, `#governance`, and `#decision-trace` resolve to
  existing sections.
- `/login` remains a deliberate compatibility alias, not a duplicate login implementation.
- No dead `TODO`, `FIXME`, “coming soon”, or “not implemented” UI text was found in the inspected
  frontend source.

### Confirmed: authentication and authorization boundaries

- Anonymous access to `/app` is redirected client-side to `/signin`.
- Invalid or expired sessions clear local state and redirect to `/signin?reason=session-expired`.
- Reviewer, AI, governance, evidence, survey, and reporting navigation entries are hidden unless
  the profile has one of the existing backend permission names required by that view.
- Navigation filtering is a UX aid only; API requests still use the authenticated access token and
  backend authorization.
- Reviewer identity is displayed from the authenticated profile and is not an editable navigation
  field.

## Interaction Inventory

| Surface                             | Result                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------- |
| Public overview                     | Working; CTAs reach sign-in or validated protected view intent            |
| Sign-in / email code / registration | Working; real account API handlers and explicit states                    |
| Protected workspace entry           | Working; session verification and redirect behavior covered               |
| Overview                            | Working; permission-aware workflow actions and empty states               |
| Survey                              | Working; create, submit, select, pagination, and failure states           |
| Evidence / RAG                      | Working; upload and gated retrieval workflow                              |
| Live Decision Trace                 | Working; guarded AI/RAG action and structured result rendering            |
| AI Inspection Lab                   | Working; existing multimodal component and gated action                   |
| Analysis console                    | Previously unreachable; now permissioned and reachable                    |
| Root-cause records                  | Working; existing structured result view                                  |
| Recommendations                     | Working; existing review actions and grounded-result states               |
| Training review                     | Working; existing paged loading and review controls                       |
| Human evaluation                    | Working; existing server-backed evaluation controls                       |
| Model evaluation                    | Working; existing evaluation-history presentation                         |
| Governance / Dataset                | Working; permission-scoped existing view                                  |
| Reports                             | Working; gated generation and format downloads                            |
| User profile / Settings             | Working; existing protected views                                         |
| Admin portal                        | Intentionally a read-only service-topology overview with no dead controls |

## Verification

- Web unit tests: **26/26 passed**.
- Admin unit tests: **1/1 passed**.
- Root typecheck: **passed** for both portals.
- Root lint: **passed** for both portals.
- Web production build: **passed**.
- Admin production build: **passed**.
- E2E navigation smoke: **2/2 passed** using the installed Chrome executable, including the new
  protected view-intent flow.
- Running web portal container: rebuilt from current source and healthy.
- Live route probes: `/` 200, `/signin` 200, `/login` 307 compatibility redirect, `/app` 200,
  unknown route 404.
- API contracts: no backend or API files were changed by this audit.
- `git diff --check`: passed; only the existing PowerShell LF-to-CRLF warning remains.

## Remaining Notes

No broken frontend route was found after the fixes. Workspace views are intentionally not separate
browser routes, so browser back/forward cannot select individual tabs; adding URL routes would be an
architectural change outside this audit. There are also no detail-page breadcrumbs or back buttons
because the current application has no detail-page route hierarchy. The local Mailpit link at
`http://localhost:8025` is intentionally development-only and is not exposed as a production
secret or authentication dependency.
