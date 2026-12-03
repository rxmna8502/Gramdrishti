// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { RuralGisMap } from '../src/app/components/rural-gis-map';

const fitBoundsMock = vi.fn();
const setViewMock = vi.fn();
const clearLayersMock = vi.fn();

vi.mock('leaflet', () => {
  const layerGroupInstance = {
    addTo: vi.fn(() => layerGroupInstance),
    clearLayers: clearLayersMock,
  };
  const mapInstance = {
    fitBounds: fitBoundsMock,
    setView: setViewMock,
    remove: vi.fn(),
  };
  const tileLayerInstance = {
    addTo: vi.fn(),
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
    tileLayer: vi.fn(() => tileLayerInstance),
    layerGroup: vi.fn(() => layerGroupInstance),
    circleMarker: vi.fn(() => createMarker()),
  };
  return {
    ...api,
    default: api,
  };
});

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const sampleLiveGrievances = {
  data: {
    content: [
      {
        ticketId: 'GD-CIV-22535',
        assetTag: 'OHT-03',
        infraTitle: 'Overhead Tank Valve #3',
        category: 'water_sanitation',
        status: 'work_order_issued',
        scheme: 'Jal Jeevan Mission (JJM)',
        village: 'Konaraopet',
        ward: 'Ward 03',
        district: 'Rajanna Sircilla',
        latitude: 18.4865,
        longitude: 78.7652,
        createdAt: new Date().toISOString(),
      },
      {
        ticketId: 'GD-CIV-58291',
        assetTag: 'TX-112',
        infraTitle: '25 kVA Distribution Transformer',
        category: 'rural_energy_livelihood',
        status: 'pending',
        scheme: 'PM-KUSUM Feeder Solarization',
        village: 'Mustabad',
        ward: 'Ward 02',
        district: 'Rajanna Sircilla',
        latitude: 18.3951,
        longitude: 78.7902,
        createdAt: new Date().toISOString(),
      },
    ],
  },
};

describe('RuralGisMap', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('React', React);
    vi.stubGlobal('fetch', fetchMock);
    fitBoundsMock.mockClear();
    setViewMock.mockClear();
    clearLayersMock.mockClear();
    fetchMock.mockReset().mockResolvedValue(jsonResponse(sampleLiveGrievances));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('loads Telangana live pins, retains viewport during polling, and refits when sector changes', async () => {
    render(<RuralGisMap />);

    await screen.findByText(/Live Sync \(15s\)/i);
    expect(screen.getByText('2 Monitored Assets')).toBeTruthy();
    expect(screen.getByText(/Overhead Tank Valve #3/i)).toBeTruthy();
    expect(screen.getByText(/18\.4865/)).toBeTruthy();
    expect(screen.getByText(/78\.7652/)).toBeTruthy();

    await waitFor(() => expect(fitBoundsMock).toHaveBeenCalledTimes(1));
    const initialFitCount = fitBoundsMock.mock.calls.length;

    // Switching sector filters rendered pins and intentionally re-fits viewport
    fireEvent.click(screen.getByRole('button', { name: /^energy$/i }));
    await waitFor(() => expect(screen.getByText('1 Monitored Assets')).toBeTruthy());
    await waitFor(() => expect(setViewMock).toHaveBeenCalledTimes(1));

    // Switch back to all
    fireEvent.click(screen.getByRole('button', { name: /^all$/i }));
    await waitFor(() => expect(screen.getByText('2 Monitored Assets')).toBeTruthy());
    await waitFor(() => expect(fitBoundsMock.mock.calls.length).toBeGreaterThan(initialFitCount));
    const fitCountBeforePolling = fitBoundsMock.mock.calls.length;

    // Trigger refresh (same path as 15s background polling) without changing sector filter
    fireEvent.click(screen.getByRole('button', { name: /Refresh Map/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    // Viewport must NOT reset during polling refreshes
    expect(fitBoundsMock).toHaveBeenCalledTimes(fitCountBeforePolling);
  });

  it('gracefully keeps baseline pins when live grievance fetch fails', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    render(<RuralGisMap selectedAssetId="OHT-03" />);

    await screen.findByText('Baseline Telemetry');
    expect(screen.getByText('5 Monitored Assets')).toBeTruthy();
    expect(await screen.findByText(/Overhead Tank Valve #3/i)).toBeTruthy();
  });
});
