// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextRequest } from 'next/server';
import { GET as getStatus } from '../src/app/api/status/route';
import { GET as getStream } from '../src/app/api/status/stream/route';
import { POST as postAudit } from '../src/app/api/audit/route';
import { POST as postLogin } from '../src/app/api/auth/login/route';
import AdminPortalPage from '../src/app/page';

const adminUser = {
  id: '00000000-0000-0000-0000-000000000999',
  username: 'admin',
  email: 'admin@platform.local',
  fullName: 'Platform Admin',
  roles: ['ADMINISTRATOR'],
  permissions: ['USER_MANAGE', 'AUDIT_READ'],
};

function authedRequest(url: string, method = 'GET') {
  return new NextRequest(url, {
    method,
    headers: {
      cookie: 'gd_admin_access=valid-admin-jwt',
    },
  });
}

describe('Admin Operations Command Center', () => {
  beforeEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  describe('Security & API Endpoints', () => {
    it('rejects unauthenticated requests to /api/status, /api/audit, and /api/status/stream', async () => {
      const statusRes = await getStatus(new NextRequest('http://localhost:3001/api/status'));
      expect(statusRes.status).toBe(401);

      const auditRes = await postAudit(
        new NextRequest('http://localhost:3001/api/audit', { method: 'POST' }),
      );
      expect(auditRes.status).toBe(401);

      const streamRes = await getStream(new NextRequest('http://localhost:3001/api/status/stream'));
      expect(streamRes.status).toBe(401);
    });

    it('rejects non-administrator logins with 403 at /api/auth/login', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/v1/auth/login')) {
          return new Response(
            JSON.stringify({
              data: {
                accessToken: 'field-jwt',
                refreshToken: 'field-refresh',
                expiresIn: 900,
                accessTokenExpiresAt: '',
              },
            }),
            { status: 200 },
          );
        }
        if (url.includes('/api/v1/users/me/access-denied') || url.includes('/api/v1/auth/logout')) {
          return new Response(JSON.stringify({ success: true }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            data: {
              ...adminUser,
              email: 'surveyor@platform.local',
              roles: ['FIELD_SURVEYOR'],
              permissions: ['SURVEY_READ'],
            },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const res = await postLogin(
        new NextRequest('http://localhost:3001/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'surveyor@platform.local', password: 'Password123!' }),
        }),
      );
      expect(res.status).toBe(403);
    });

    it('GET /api/status returns structured platform telemetry for authenticated admins', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/v1/users/me')) {
          return new Response(JSON.stringify({ data: adminUser }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            status: 'UP',
            success: true,
            models: [{ name: 'qwen2.5:0.5b', size: 100 }],
            result: { collections: [{ name: 'rural_knowledge_v1' }] },
            total: 0,
            data: { content: [], page: { totalElements: 5 } },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const res = await getStatus(authedRequest('http://localhost:3001/api/status'));
      expect(res.status).toBe(200);
      const body = await res.json();

      expect(body.platform).toBe('GramDristi');
      expect(body.tagline).toBe('Insight Beyond the Obvious.');
      expect(Array.isArray(body.services)).toBe(true);
      expect(body.kpis).toBeDefined();
    });

    it('POST /api/audit returns aggregated diagnostic probe report for authenticated admins', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/v1/users/me')) {
          return new Response(JSON.stringify({ data: adminUser }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            status: 'UP',
            success: true,
            models: [{ name: 'qwen2.5:0.5b' }, { name: 'moondream:1.8b' }],
            result: { collections: [{ name: 'rural_knowledge_v1' }] },
            data: { content: [{ id: '1' }] },
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      const res = await postAudit(authedRequest('http://localhost:3001/api/audit', 'POST'));
      expect(res.status).toBe(200);
      const body = await res.json();

      expect(body.platform).toBe('GramDristi');
      expect(body.summary.operationalStatus).toBe('100% OPERATIONAL');
      expect(Array.isArray(body.checks)).toBe(true);
    });

    it('GET /api/status/stream proxies backend SSE when authenticated', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            new TextEncoder().encode(
              'event: connection.established\ndata: {"status":"CONNECTED"}\n\n',
            ),
          );
          controller.close();
        },
      });

      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/v1/users/me')) {
          return new Response(JSON.stringify({ data: adminUser }), { status: 200 });
        }
        return new Response(mockStream, {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        });
      }) as unknown as typeof fetch;

      const res = await getStream(authedRequest('http://localhost:3001/api/status/stream'));
      expect(res.status).toBe(200);
      expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    });
  });

  describe('Dashboard Authentication Gate UI', () => {
    it('shows Operations Command Sign-In gate when unauthenticated and hides dashboard telemetry', async () => {
      global.fetch = vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ authenticated: false }), { status: 401 }),
        ) as unknown as typeof fetch;

      render(React.createElement(AdminPortalPage));

      expect(await screen.findByText('Operations Command Sign-In')).toBeTruthy();
      expect(screen.queryByText('Microservice Fleet Topology')).toBeNull();
    });

    it('renders GramDristi Operations Command dashboard after session check succeeds', async () => {
      global.fetch = vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/auth/session')) {
          return new Response(JSON.stringify({ authenticated: true, user: adminUser }), {
            status: 200,
          });
        }
        if (url.includes('/api/users')) {
          return new Response(JSON.stringify({ users: [adminUser], roles: [] }), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            platform: 'GramDristi',
            tagline: 'Insight Beyond the Obvious.',
            status: 'HEALTHY',
            healthyServices: 8,
            totalServices: 8,
            kpis: {
              totalGrievances: 47,
              totalWorkOrders: 9,
              activeModelsCount: 3,
              activeModels: ['qwen2.5:0.5b'],
              activeCollectionsCount: 1,
              activeCollections: ['rural_knowledge_v1'],
              notificationsSpool: 0,
            },
            services: [],
            grievancesSample: [],
          }),
          { status: 200 },
        );
      }) as unknown as typeof fetch;

      render(React.createElement(AdminPortalPage));

      await waitFor(() => expect(screen.getByText('OPERATIONS COMMAND')).toBeTruthy());
      expect(screen.getByText('Microservice Fleet Topology')).toBeTruthy();
      const usersTab = await screen.findByText('Identity & User Access (1)');
      fireEvent.click(usersTab);
      expect(
        await screen.findByText('Platform Accounts & RBAC Clearance Administration'),
      ).toBeTruthy();
    });
  });
});
