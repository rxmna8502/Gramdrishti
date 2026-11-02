# Baseline Lighthouse Audit Summary

Audit execution time: 2026-10-26T08:07:48.146Z
Target Environment: `http://127.0.0.1:3000` (Next.js 16 Production Build)

| Route | Profile | Runs | Perf | A11y | Best Practices | SEO | LCP | FCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|---|
| Public Landing (/) | desktop | 3 | 100% | 96% | 100% | 100% | 0.6 s | 0.2 s | 0 ms | 0 |
| Public Landing (/) | mobile | 1 | 97% | 96% | 100% | 100% | 2.5 s | 0.8 s | 50 ms | 0 |
| Civic Sign-in (/signin) | desktop | 1 | 86% | 96% | 100% | 100% | 2.6 s | 0.2 s | 0 ms | 0.018 |
| Civic Sign-in (/signin) | mobile | 1 | 98% | 96% | 100% | 100% | 2.4 s | 0.8 s | 50 ms | 0 |
| Authenticated Workspace (/app) | desktop | 3 | 87% | 96% | 100% | 100% | 2.5 s | 0.2 s | 0 ms | 0.012 |
| Authenticated Workspace (/app) | mobile | 1 | 100% | 96% | 100% | 100% | 1.7 s | 0.8 s | 50 ms | 0 |

## Methodology & Observation Notes
- Audits executed against local production server (`npm run start`).
- Authenticated route `/app` audited by authenticating with synthetic user credentials via Playwright remote debugging port 9222.
- 3 runs performed for critical journeys (`/` and `/app`) on Desktop with median scores reported; supplementary single runs for mobile and sign-in profiles.
- Error Recovery (/_not-found): Lighthouse explicitly requires an HTTP 200 response to audit a page and exits with error on 404, which is expected behavior for error routes.
- Key findings: High baseline performance across all routes (86-100% desktop). Identified color-contrast (WCAG 1.4.3) and label-in-name mismatch (WCAG 2.5.3) on civic brand lockup & kickers.
