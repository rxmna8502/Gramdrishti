// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { GET as getStatus } from '../src/app/api/status/route';
import { GET as getStream } from '../src/app/api/status/stream/route';
import { POST as postAudit } from '../src/app/api/audit/route';
import AdminPortalPage from '../src/app/page';

describe('Admin Operations Command Center', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('API Endpoints', () => {
    it('GET /api/status returns structured platform telemetry', async () => {
      // Mock global fetch
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'UP',
          success: true,
          models: [{ name: 'qwen2.5:0.5b', size: 100 }],
          result: { collections: [{ name: 'rural_knowledge_v1' }] },
          total: 0,
          data: { content: [], page: { totalElements: 5 } },
        }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const res = await getStatus();
      const body = await res.json();

      expect(body.platform).toBe('GramDristi');
      expect(body.tagline).toBe('Insight Beyond the Obvious.');
      expect(Array.isArray(body.services)).toBe(true);
      expect(body.kpis).toBeDefined();
    });

    it('POST /api/audit returns aggregated diagnostic probe report', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          status: 'UP',
          success: true,
          models: [{ name: 'qwen2.5:0.5b' }, { name: 'moondream:1.8b' }],
          result: { collections: [{ name: 'rural_knowledge_v1' }] },
          data: { content: [{ id: '1' }] },
        }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const res = await postAudit();
      const body = await res.json();

      expect(body.platform).toBe('GramDristi');
      expect(body.summary).toBeDefined();
      expect(body.summary.operationalStatus).toBe('100% OPERATIONAL');
      expect(Array.isArray(body.checks)).toBe(true);
      expect(body.checks.length).toBeGreaterThan(0);
    });

    it('GET /api/status/stream proxies backend Server-Sent Events', async () => {
      const mockStream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('event: connection.established\ndata: {"status":"CONNECTED"}\n\n'));
          controller.close();
        },
      });

      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        body: mockStream,
        headers: new Headers({ 'Content-Type': 'text/event-stream' }),
      });
      global.fetch = mockFetch as unknown as typeof fetch;

      const res = await getStream(new Request('http://localhost:3001/api/status/stream') as any);
      expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    });
  });

  describe('Dashboard UI', () => {
    it('renders GramDristi Operations Command header and tabs', () => {
      // Mock fetch for client mount
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          platform: 'GramDristi',
          tagline: 'Insight Beyond the Obvious.',
          status: 'HEALTHY',
          healthyServices: 8,
          totalServices: 8,
          kpis: {
            totalGrievances: 7,
            totalWorkOrders: 1,
            activeModelsCount: 3,
            activeModels: ['qwen2.5:0.5b'],
            activeCollectionsCount: 1,
            activeCollections: ['rural_knowledge_v1'],
            notificationsSpool: 0,
          },
          services: [],
          grievancesSample: [],
        }),
      }) as unknown as typeof fetch;

      render(React.createElement(AdminPortalPage));

      expect(screen.getByText('GramDristi')).toBeTruthy();
      expect(screen.getByText('OPERATIONS COMMAND')).toBeTruthy();
      expect(screen.getByText('Insight Beyond the Obvious.')).toBeTruthy();
      expect(screen.getByText('Microservice Fleet Topology')).toBeTruthy();
      expect(screen.getByText('PostgreSQL Grievances & Work Orders')).toBeTruthy();
    });
  });
});

