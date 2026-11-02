# Web Portal

## Purpose

Provides the Next.js frontend foundation for government officials, analysts, administrators, and future user-facing workflows.

## Why It Exists

The approved monorepo blueprint requires a React/TypeScript frontend boundary before business feature implementation.

## Architecture Fit

This app consumes the approved backend API contracts and renders survey, evidence, recommendation, report, and AI-assistant experiences.

## Verification

Run the unit and browser checks from the repository root:

```powershell
npm run typecheck
npm run test
npm run test:e2e
```

The browser suite starts the Next.js dev server on port `3100` and mocks only the login/profile API calls needed to prove public overview, protected-route redirect, sign-in, and workspace entry. CI installs the managed Chromium revision with `npx playwright install --with-deps chromium`.

For local environments that already provide Chromium but cannot download Playwright browsers, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to that executable before running `npm run test:e2e`.
