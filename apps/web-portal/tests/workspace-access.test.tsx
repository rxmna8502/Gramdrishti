// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Portal from '../src/app/page';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/image', () => ({
  default: (props: React.ImgHTMLAttributes<HTMLImageElement>) => <img {...props} />,
}));
const storageKey = 'rural-intelligence.web-session';
const token = {
  accessToken: 'test-access',
  refreshToken: 'test-refresh',
  accessTokenExpiresAt: new Date(Date.now() + 3_600_000).toISOString(),
};
const profile = {
  id: 'test-user',
  fullName: 'Test Reviewer',
  email: 'test@example.test',
  username: 'test-user',
  organizationCode: 'TEST-ORG',
  organizationId: 'test-org',
  roles: ['ADMINISTRATOR'],
  permissions: [
    'SURVEY_READ',
    'SURVEY_MANAGE',
    'SURVEY_PUBLISH',
    'EVIDENCE_READ',
    'EVIDENCE_MANAGE',
    'DECISION_ANALYZE',
    'DECISION_READ',
    'DECISION_REVIEW',
    'AI_ADMIN',
    'SERVING_INFER',
    'AI_GOVERNANCE_REVIEW',
    'LEARNING_REVIEW',
    'EVALUATION_READ',
    'DATASET_READ',
    'GOVERNANCE_READ',
    'REPORT_READ',
    'REPORT_GENERATE',
  ],
};
const fetchMock = vi.fn();
function reply(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data, message: status === 401 ? 'Expired' : undefined }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
beforeEach(() => {
  vi.stubGlobal('React', React);
  vi.stubGlobal('fetch', fetchMock);
  sessionStorage.clear();
  router.push.mockClear();
  router.replace.mockClear();
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    if (url.endsWith('/users/me')) return reply(profile);
    if (url.includes('/email/capabilities'))
      return reply({ emailCodeEnabled: false, registrationEnabled: false });
    if (url.includes('/human/examples'))
      return reply({ examples: [], total: 0, scored: 0, remaining: 0 });
    return reply({ content: [], totalPages: 0, totalElements: 0 });
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('protected workspace', () => {
  it('redirects an anonymous visitor without fetching protected records', async () => {
    render(<Portal initialExperience="workspace" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/signin'));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull();
  });
  it('renders every permitted workspace tab without an error', async () => {
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    const nav = await screen.findByRole('navigation', { name: 'Primary navigation' });
    const account = screen.getByRole('navigation', { name: 'Account navigation' });
    const extra = screen.getByRole('navigation', {
      name: 'Additional permitted navigation',
      hidden: true,
    });
    for (const label of [
      'Overview',
      'Field Intelligence',
      'Evidence',
      'AI Analysis',
      'Recommendations',
    ]) {
      fireEvent.click(within(nav).getByRole('button', { name: new RegExp(`^${label}`) }));
      expect(screen.getByRole('heading', { level: 2, name: label })).toBeTruthy();
    }
    for (const label of ['Reports', 'User profile', 'Settings']) {
      fireEvent.click(within(account).getByRole('button', { name: new RegExp(`^${label}`) }));
      expect(screen.getByRole('heading', { level: 2, name: label })).toBeTruthy();
    }
    for (const label of [
      'Evaluation',
      'Governance',
      'Image inspection',
      'Root-cause records',
      'Training review',
      'Human evaluation',
      'Model evaluation',
    ]) {
      fireEvent.click(
        within(extra).getByRole('button', { name: new RegExp(`^${label}`), hidden: true }),
      );
      expect(screen.getByRole('heading', { level: 2, name: label })).toBeTruthy();
    }
    await waitFor(() => expect(screen.queryByText('Workflow stopped.')).toBeNull());
  });
  it('clears the session and protected workspace on sign out', async () => {
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    expect(screen.queryByText('Test Reviewer')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/signin');
  });
  it('hides restricted specialist tools from standard user-portal accounts', async () => {
    fetchMock.mockImplementation(async () =>
      reply({
        ...profile,
        roles: ['FIELD_SURVEYOR'],
        permissions: ['SURVEY_READ', 'EVIDENCE_READ', 'EVALUATION_READ', 'GOVERNANCE_READ'],
      }),
    );
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    const nav = await screen.findByRole('navigation', { name: 'Primary navigation' });
    expect(within(nav).queryByRole('button', { name: /^Evaluation/ })).toBeNull();
    expect(within(nav).queryByRole('button', { name: /^Governance/ })).toBeNull();
    expect(within(nav).getByRole('button', { name: /^Field Intelligence/ })).toBeTruthy();
    expect(
      screen.queryByRole('navigation', { name: 'Additional permitted navigation', hidden: true }),
    ).toBeNull();
  });
  it('closes rejected sessions instead of showing an authenticated badge', async () => {
    fetchMock.mockResolvedValue(reply(null, 401));
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    await waitFor(() => expect(sessionStorage.getItem(storageKey)).toBeNull());
    expect(router.replace).toHaveBeenCalledWith('/signin?reason=session-expired');
    expect(screen.queryByRole('navigation', { name: 'Primary navigation' })).toBeNull();
  });
  it('submits self-service password change from Settings workspace', async () => {
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/users/me')) return reply(profile);
      if (url.endsWith('/users/me/password') && init?.method === 'POST') {
        return reply({
          updatedAt: new Date().toISOString(),
          revokedRefreshSessions: 1,
          message: 'Password updated successfully.',
        });
      }
      if (url.includes('/users/me/activity')) {
        return reply({
          content: [
            {
              id: 'a1',
              eventType: 'PASSWORD_CHANGED',
              outcome: 'SUCCESS',
              ipAddress: '127.0.0.1',
              createdAt: new Date().toISOString(),
            },
          ],
          totalElements: 1,
        });
      }
      if (url.includes('/email/capabilities')) {
        return reply({ emailCodeEnabled: false, registrationEnabled: false });
      }
      if (url.includes('/human/examples')) {
        return reply({ examples: [], total: 0, scored: 0, remaining: 0 });
      }
      return reply({ content: [], totalPages: 0, totalElements: 0 });
    });
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    const account = await screen.findByRole('navigation', {
      name: 'Account navigation',
    });
    fireEvent.click(within(account).getByRole('button', { name: /^Settings/ }));
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'OldStrongPassword123!' },
    });
    fireEvent.change(screen.getByLabelText('New password (min 12 characters)'), {
      target: { value: 'NewStrongPassword456!' },
    });
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'NewStrongPassword456!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() => expect(screen.getByText(/Password updated successfully\./)).toBeTruthy());
    expect(screen.getByText('PASSWORD_CHANGED')).toBeTruthy();
  });
  it('enables evidence upload and AI analysis without requiring a selected survey', async () => {
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    const nav = await screen.findByRole('navigation', { name: 'Primary navigation' });
    fireEvent.click(within(nav).getByRole('button', { name: /^Evidence/ }));
    expect(await screen.findByLabelText(/Evidence file/i)).toBeTruthy();
    fireEvent.click(within(nav).getByRole('button', { name: /^AI Analysis/ }));
    const analyzeBtn = (await screen.findByRole('button', {
      name: /Analyze Problem|Run AI Analysis/,
    })) as HTMLButtonElement;
    expect(analyzeBtn.disabled).toBe(false);
  });
  it('hydrates dashboard metrics from live grievance stats', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/users/me')) return reply(profile);
      if (url.includes('/api/grievances/stats')) {
        return reply({
          totalGrievances: 25,
          activeGrievances: 24,
          pendingReview: 12,
          dispatched: 7,
          workOrdersIssued: 5,
          resolved: 1,
        });
      }
      if (url.includes('/email/capabilities')) {
        return reply({ emailCodeEnabled: false, registrationEnabled: false });
      }
      if (url.includes('/human/examples')) {
        return reply({ examples: [], total: 0, scored: 0, remaining: 0 });
      }
      return reply({ content: [], totalPages: 0, totalElements: 0 });
    });
    sessionStorage.setItem(storageKey, JSON.stringify(token));
    render(<Portal initialExperience="workspace" />);
    expect(await screen.findByText('24')).toBeTruthy();
    expect(screen.getByText(/12 pending review · 7 dispatched/)).toBeTruthy();
  });
});
