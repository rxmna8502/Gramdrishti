import { expect, test } from '@playwright/test';

test.describe.configure({ timeout: 90_000 });

const accessToken = 'e2e-access-token';
const refreshToken = 'e2e-refresh-token';

const profile = {
  id: 'e2e-user',
  username: 'field.officer',
  email: 'field.officer@example.test',
  fullName: 'Field Officer',
  organizationId: 'e2e-organization',
  organizationCode: 'LOCAL-01',
  roles: ['FIELD_SURVEYOR'],
  permissions: ['SURVEY_READ', 'EVIDENCE_READ'],
};

test('moves from the public overview through sign-in into the protected workspace', async ({
  page,
}) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.goto('/');
  await expect(page).toHaveTitle('GramDrishti | From field evidence to better rural decisions.');
  await expect(page.getByRole('heading', { name: 'GramDrishti', level: 1 })).toBeVisible();
  await expect(page.getByText('Field observation', { exact: true })).toBeVisible();
  await expect(page.getByText('Human review', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Enter decision workspace' }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole('heading', { name: 'Sign in to GramDrishti.' })).toBeVisible();

  await page.goto('/app');
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.getByRole('heading', { name: 'Account sign in' })).toBeVisible();

  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Overview' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Local Field Workspace' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('button', {
      name: /^Field Intelligence/,
    }),
  ).toBeVisible();
  await expect(page.getByText('Scope: LOCAL-01', { exact: true })).toBeVisible();
});

test('preserves a permissioned workspace view requested before sign-in', async ({ page }) => {
  await page.route('http://localhost:8080/api/v1/auth/login', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          accessToken,
          refreshToken,
          expiresIn: 3600,
          accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
        },
      }),
    });
  });

  await page.route('http://localhost:8080/api/v1/users/me', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ data: profile }),
    });
  });

  await page.goto('/signin?next=Survey');
  await page.getByLabel('Email').fill(profile.email);
  await page.getByRole('textbox', { name: 'Password' }).fill('test-password');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole('heading', { level: 2, name: 'Field Intelligence' })).toBeVisible();
});
