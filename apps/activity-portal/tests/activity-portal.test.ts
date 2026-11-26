// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { GET as getHealth } from '../src/app/api/health/route';
import { GET as getOverview } from '../src/app/api/activity/overview/route';
import { GET as getEvents } from '../src/app/api/activity/events/route';
import { GET as getExport } from '../src/app/api/activity/export/route';
import { GET as getStream } from '../src/app/api/activity/stream/route';
import { POST as postLogin } from '../src/app/api/auth/login/route';
import { POST as postRevokeSession } from '../src/app/api/activity/sessions/[sessionId]/revoke/route';
import ActivityAuditPortalPage from '../src/app/page';

const auditorUser = {
  id: '00000000-0000-0000-0000-000000000888',
  username: 'auditor',
  email: 'auditor@platform.local',
  fullName: 'Chief Auditor',
  roles: ['AUDITOR'],
  permissions: ['AUDIT_READ'],
};

const adminUser = {
  ...auditorUser,
  roles: ['ADMINISTRATOR'],
  permissions: ['AUDIT_READ', 'USER_MANAGE', 'EVENT_VIEWER'],
};

function authedRequest(url: string, method = 'GET') {
  return new NextRequest(url, {
    method,
    headers: {
      cookie: 'gd_activity_access=valid-jwt',
    },
  });
}

describe('Security & Activity Audit Portal', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('health endpoint responds ok', async () => {
    const res = await getHealth();
    const body = await res.json();
    expect(body).toEqual({ service: 'activity-portal', status: 'ok' });
  });

  it('rejects unauthenticated requests across all activity endpoints', async () => {
    expect(
      (await getOverview(new NextRequest('http://localhost:3002/api/activity/overview'))).status,
    ).toBe(401);
    expect(
      (await getEvents(new NextRequest('http://localhost:3002/api/activity/events'))).status,
    ).toBe(401);
    expect(
      (await getExport(new NextRequest('http://localhost:3002/api/activity/export'))).status,
    ).toBe(401);
    expect(
      (await getStream(new NextRequest('http://localhost:3002/api/activity/stream'))).status,
    ).toBe(401);
  });

  it('rejects non-auditor/non-admin login at /api/auth/login with 403', async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/auth/login')) {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: 'surveyor-jwt',
              refreshToken: 'r',
              expiresIn: 900,
              accessTokenExpiresAt: '',
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/users/me/access-denied') || url.includes('/auth/logout')) {
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          data: {
            ...auditorUser,
            email: 'surveyor@platform.local',
            roles: ['FIELD_SURVEYOR'],
            permissions: ['SURVEY_READ'],
          },
        }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    const res = await postLogin(
      new NextRequest('http://localhost:3002/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'surveyor@platform.local', password: 'Password123!' }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('allows auditor to read activity overview & events, while blocking session revoke without USER_MANAGE', async () => {
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/v1/users/me')) {
        return new Response(JSON.stringify({ data: auditorUser }), { status: 200 });
      }
      if (url.includes('/api/v1/admin/activity/summary')) {
        return new Response(
          JSON.stringify({
            data: {
              windowHours: 24,
              windowEvents: 12,
              loginSucceededCount: 5,
              loginFailedCount: 1,
              passwordChangeCount: 2,
              alerts: [],
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes('/api/v1/admin/activity/events')) {
        return new Response(
          JSON.stringify({
            data: {
              content: [
                {
                  id: 'evt-1',
                  eventType: 'PASSWORD_CHANGED',
                  category: 'PASSWORD',
                  outcome: 'SUCCESS',
                  actorRoles: ['FIELD_SURVEYOR'],
                  createdAt: new Date().toISOString(),
                },
              ],
              page: { totalElements: 1, totalPages: 1 },
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ data: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    const overviewRes = await getOverview(
      authedRequest('http://localhost:3002/api/activity/overview'),
    );
    expect(overviewRes.status).toBe(200);

    const eventsRes = await getEvents(
      authedRequest('http://localhost:3002/api/activity/events?category=PASSWORD'),
    );
    expect(eventsRes.status).toBe(200);
    const eventsJson = await eventsRes.json();
    expect(eventsJson.content[0].eventType).toBe('PASSWORD_CHANGED');

    const revokeRes = await postRevokeSession(
      authedRequest(
        'http://localhost:3002/api/activity/sessions/00000000-0000-0000-0000-000000000001/revoke',
        'POST',
      ),
      { params: Promise.resolve({ sessionId: '00000000-0000-0000-0000-000000000001' }) },
    );
    expect(revokeRes.status).toBe(403);
  });

  it('renders Sign-In Gate when unauthenticated and Security Monitor after sign-in', async () => {
    global.fetch = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
      ) as unknown as typeof fetch;
    render(React.createElement(ActivityAuditPortalPage));
    expect(await screen.findByText('Platform Security & Activity Monitor')).toBeTruthy();

    cleanup();
    global.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/auth/session')) {
        return new Response(JSON.stringify({ authenticated: true, user: adminUser }), {
          status: 200,
        });
      }
      if (url.includes('/api/activity/overview')) {
        return new Response(
          JSON.stringify({
            summary: {
              windowHours: 24,
              totalEventsAllTime: 25,
              windowEvents: 10,
              windowSuccesses: 9,
              windowFailures: 1,
              loginSucceededCount: 4,
              loginFailedCount: 1,
              passwordChangeCount: 2,
              registrationCount: 1,
              logoutCount: 1,
              tokenRefreshCount: 1,
              emailOtpCount: 0,
              adminActionCount: 0,
              activeSessionsCount: 2,
              uniqueActiveUsersWindow: 3,
              uniqueSourceIpsWindow: 1,
              totalUsers: 6,
              activeUsers: 6,
              deactivatedUsers: 0,
              byEventType: [],
              alerts: [],
            },
            sessions: [],
            users: [],
            eventAudit: [],
            outbox: [],
            eventBusAccess: true,
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({ content: [], page: { totalElements: 0, totalPages: 1 } }),
        { status: 200 },
      );
    }) as unknown as typeof fetch;

    render(React.createElement(ActivityAuditPortalPage));
    await waitFor(() => expect(screen.getByText('SECURITY & ACTIVITY AUDIT')).toBeTruthy());
    expect(screen.getByText('Successful Sign-Ins')).toBeTruthy();
    expect(screen.getByText('Password & Credential Events')).toBeTruthy();
  });
});
