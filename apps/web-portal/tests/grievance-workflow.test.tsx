// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GrievanceWorkOrderCenter } from '../src/app/components/grievance-work-order-center';
import { GrievanceTracker } from '../src/app/components/grievance-tracker';

vi.mock('leaflet', () => {
  const layerGroupInstance = {
    addTo: vi.fn(() => layerGroupInstance),
    clearLayers: vi.fn(),
  };
  const mapInstance = {
    fitBounds: vi.fn(),
    setView: vi.fn(),
    remove: vi.fn(),
  };
  const createMarker = () => {
    const marker = {
      bindTooltip: vi.fn(() => marker),
      on: vi.fn(() => marker),
      addTo: vi.fn(() => marker),
    };
    return marker;
  };
  const api = {
    map: vi.fn(() => mapInstance),
    tileLayer: vi.fn(() => ({ addTo: vi.fn() })),
    layerGroup: vi.fn(() => layerGroupInstance),
    circleMarker: vi.fn(() => createMarker()),
  };
  return { ...api, default: api };
});

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleGrievance = {
  id: 'g-1',
  ticketId: 'GD-CIV-22535',
  citizenName: 'Srinivas Rao',
  citizenPhone: '9876543210',
  village: 'Konaraopet',
  ward: 'Ward 03',
  district: 'Rajanna Sircilla',
  category: 'water_sanitation',
  assetTag: 'OHT-03',
  infraTitle: 'Overhead Tank Valve #3',
  scheme: 'Jal Jeevan Mission (JJM)',
  description: 'Zero pressure at elevated standpost.',
  latitude: 18.4865,
  longitude: 78.7652,
  stage: 4,
  priority: 'High',
  status: 'work_order_issued',
  aiRootCause: 'Main sluice gate seal failure.',
  affectedPopulation: 420,
  recommendedScheme: 'JJM O&M Emergency Grant',
  assignedLineman: {
    name: 'Mallesham K',
    role: 'Pipe Fitter',
    phone: '+91 94401 23456',
  },
  linemanEtaHours: 3,
  createdAt: '2026-12-01T08:00:00Z',
};

const sampleWorkOrder = {
  orderId: 'GP-PIP-2026-089',
  ticketId: 'GD-CIV-22535',
  assetId: 'OHT-03',
  infraType: 'Overhead Tank Valve #3',
  scheme: 'Jal Jeevan Mission (JJM)',
  village: 'Konaraopet, Ward 03',
  district: 'Rajanna Sircilla',
  coordinates: '18.48650 N, 78.76520 E',
  complainantName: 'Srinivas Rao',
  complainantPhone: '+91 9876543210',
  rootCause: 'Main sluice gate seal failure.',
  assignedContractor: 'Telangana Rural Civil Works',
  contractorPhone: '+91 94401 99887',
  slaHours: 36,
  approvedBy: 'MPDO Konaraopet',
  totalBudget: 21500,
  budgetBreakdownJson: JSON.stringify([{ item: 'Sluice Valve Replacement', cost: 21500 }]),
  dateIssued: '2026-12-02T10:00:00Z',
};

describe('GrievanceWorkOrderCenter', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('React', React);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows loading state then renders rows, searches with searchTerm, opens persisted work order, and resolves ticket', async () => {
    let currentTicket = { ...sampleGrievance };
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/grievances/GD-CIV-22535/resolve') && init?.method === 'PATCH') {
        currentTicket = { ...currentTicket, status: 'resolved', stage: 5 };
        return jsonResponse({ data: currentTicket });
      }
      if (url.startsWith('/api/work-orders/ticket/GD-CIV-22535')) {
        return jsonResponse({ data: sampleWorkOrder });
      }
      if (url.startsWith('/api/grievances')) {
        return jsonResponse({ data: { content: [currentTicket] } });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    });

    const onUpdated = vi.fn();
    render(<GrievanceWorkOrderCenter onUpdated={onUpdated} />);

    expect(screen.getByText(/Loading grievances from PostgreSQL database/i)).toBeTruthy();
    await screen.findByText('#GD-CIV-22535');
    expect(screen.getAllByText('Work Order Issued').length).toBeGreaterThanOrEqual(2);

    // Verify search uses searchTerm proxy parameter
    fireEvent.change(screen.getByPlaceholderText(/Search ticket, citizen, village/i), {
      target: { value: 'Konaraopet' },
    });
    await waitFor(() =>
      expect(fetchMock.mock.calls.some(([url]) => String(url).includes('searchTerm=Konaraopet'))).toBe(true),
    );

    // Verify Official PDF opens persisted work order data (not hardcoded defaults) and renders in document.body
    fireEvent.click(screen.getByRole('button', { name: 'Official PDF' }));
    const woMatches = await screen.findAllByText(/GP-PIP-2026-089/);
    expect(woMatches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/18\.48650 N, 78\.76520 E/)).toBeTruthy();
    const dialog = screen.getByRole('dialog');
    expect(dialog.parentElement).toBe(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Resolve Stage 4 -> Stage 5
    fireEvent.click(screen.getByRole('button', { name: 'Mark Resolved' }));
    await waitFor(() => expect(screen.getAllByText('Resolved').length).toBeGreaterThanOrEqual(2));
    expect(onUpdated).toHaveBeenCalled();
  });

  it('displays empty state and backend error state honestly', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ data: { content: [] } }));
    render(<GrievanceWorkOrderCenter />);
    await screen.findByText('No grievances match the current filter.');

    cleanup();
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'Core backend database offline' }, 503));
    render(<GrievanceWorkOrderCenter />);
    await screen.findByText(/Could not connect to core backend PostgreSQL database/i);
  });
});

describe('GrievanceTracker', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('React', React);
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('shows honest not-found error instead of fabricating missing tickets', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('searchTerm=GD-CIV-99999')) {
        return jsonResponse({ data: { content: [] } });
      }
      if (url.startsWith('/api/grievances?')) {
        return jsonResponse({ data: { content: [sampleGrievance] } });
      }
      if (url.startsWith('/api/work-orders/ticket/GD-CIV-22535')) {
        return jsonResponse({ data: sampleWorkOrder });
      }
      if (url.includes('/api/grievances/GD-CIV-99999')) {
        return jsonResponse({ message: 'Not found' }, 404);
      }
      return jsonResponse({ data: sampleGrievance });
    });

    render(<GrievanceTracker />);
    await screen.findByText(/GD-CIV-22535/);

    const input = screen.getByPlaceholderText(/Enter Ticket ID/i);
    fireEvent.change(input, { target: { value: 'GD-CIV-99999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Track Status' }));

    await screen.findByText(/No grievance record found for "GD-CIV-99999"/i);
    expect(screen.queryByText('#GD-CIV-99999')).toBeNull();
  });

  it('loads persisted work order modal details for Stage-4 tracked tickets', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith('/api/grievances?')) {
        return jsonResponse({ data: { content: [sampleGrievance] } });
      }
      if (url.startsWith('/api/work-orders/ticket/GD-CIV-22535')) {
        return jsonResponse({ data: sampleWorkOrder });
      }
      return jsonResponse({ data: sampleGrievance });
    });

    render(<GrievanceTracker initialTicketId="GD-CIV-22535" />);
    const woBtn = await screen.findByRole('button', { name: 'View Official Work Order' });
    fireEvent.click(woBtn);
    const woMatches = await screen.findAllByText(/GP-PIP-2026-089/);
    expect(woMatches.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Telangana Rural Civil Works/)).toBeTruthy();
  });
});
