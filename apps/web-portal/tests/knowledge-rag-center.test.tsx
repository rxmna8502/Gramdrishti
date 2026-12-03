// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { KnowledgeRagCenter } from '../src/app/components/knowledge-rag-center';

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const seededDocs = [
  {
    document_id: 'DOC-JJM-001',
    title: 'JJM Operational Differential Diagnostic Guidelines',
    source: 'DOC-JJM-001',
    domain: 'water_sanitation',
    publisher: 'Ministry of Jal Shakti',
    chunk_count: 6,
    checksum: 'abc1234567890fedcba',
  },
  {
    document_id: 'DOC-HEALTH-001',
    title: 'NHM Rural PHC Cold-Chain & Stockout Protocol',
    source: 'DOC-HEALTH-001',
    domain: 'rural_healthcare',
    publisher: 'National Health Mission',
    chunk_count: 5,
    checksum: 'def1234567890fedcba',
  },
  {
    document_id: 'DOC-ENERGY-001',
    title: 'PM-KUSUM Solar Inverter & MGNREGA Audit Guide',
    source: 'DOC-ENERGY-001',
    domain: 'rural_energy_livelihood',
    publisher: 'MNRE / MoRD',
    chunk_count: 4,
    checksum: '9871234567890fedcba',
  },
];

describe('KnowledgeRagCenter', () => {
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

  it('filters seeded documents across canonical and shorthand domain aliases', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ documents: seededDocs }));

    render(<KnowledgeRagCenter />);
    const repoTab = await screen.findByRole('button', { name: 'Indexed Documents (3)' });
    fireEvent.click(repoTab);

    expect(await screen.findByText('JJM Operational Differential Diagnostic Guidelines')).toBeTruthy();

    const domainSelect = screen.getByDisplayValue('All Domains');
    fireEvent.change(domainSelect, { target: { value: 'water' } });
    expect(screen.getByText('JJM Operational Differential Diagnostic Guidelines')).toBeTruthy();
    expect(screen.queryByText('NHM Rural PHC Cold-Chain & Stockout Protocol')).toBeNull();

    fireEvent.change(domainSelect, { target: { value: 'health' } });
    expect(screen.getByText('NHM Rural PHC Cold-Chain & Stockout Protocol')).toBeTruthy();

    fireEvent.change(domainSelect, { target: { value: 'energy' } });
    expect(screen.getByText('PM-KUSUM Solar Inverter & MGNREGA Audit Guide')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText(/Search title, source, publisher/i), {
      target: { value: 'no-such-circular-xyz' },
    });
    expect(screen.getByText('No indexed documents matching your filter criteria.')).toBeTruthy();
  });

  it('runs governed sample queries and handles insufficient evidence and RAG 503 failures safely', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/knowledge/documents') {
        return jsonResponse({ documents: seededDocs });
      }
      if (url === '/api/knowledge/query') {
        return jsonResponse({
          query: 'How do you diagnose PHC essential drug stockouts vs ILR cold-chain failure above 8°C for oxytocin?',
          answer: 'Verify ILR temperature log (>8C indicates cold-chain failure) separately from indent stock balance [DOC-HEALTH-001].',
          support_status: 'SUPPORTED',
          citation_validation_status: 'VALIDATED',
          citations: [
            {
              source_id: 'DOC-HEALTH-001',
              title: 'NHM Rural PHC Cold-Chain & Stockout Protocol',
              excerpt: 'Oxytocin potency degrades rapidly when ILR excursions exceed 8°C.',
              score: 0.91,
            },
          ],
          reasoning_summary: 'Matched PHC differential cold-chain criteria.',
          retrieval_latency_ms: 42,
          inference_latency_ms: 180,
        });
      }
      return jsonResponse({}, 404);
    });

    render(<KnowledgeRagCenter />);
    await screen.findByRole('button', { name: 'Indexed Documents (3)' });
    fireEvent.click(screen.getByRole('button', { name: 'Ask Knowledge Base' }));

    // Click DOC-HEALTH-001 sample starter
    fireEvent.click(screen.getByRole('button', { name: /DOC-HEALTH-001/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run RAG Query' }));

    await screen.findByText(/Verify ILR temperature log/i);
    const queryCall = fetchMock.mock.calls.find(([url]) => url === '/api/knowledge/query');
    expect(queryCall).toBeTruthy();
    const sentBody = JSON.parse(String(queryCall![1]?.body));
    expect(sentBody.governed_only).toBe(true);
    expect(sentBody.domain).toBe('health');

    // Verify insufficient evidence response renders cleanly without fake citations
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        query: 'Unindexed query',
        answer: 'Insufficient trusted evidence was retrieved.',
        support_status: 'INSUFFICIENT_EVIDENCE',
        citation_validation_status: 'NOT_APPLICABLE',
        citations: [],
        reasoning_summary: 'No chunks passed minimum evidence threshold.',
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Run RAG Query' }));
    await screen.findByText(/Insufficient trusted evidence/i);

    // Verify unreachable RAG returns inline alert without native popup
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: 'RAG retrieval service is currently unreachable.' }, 503));
    fireEvent.click(screen.getByRole('button', { name: 'Run RAG Query' }));
    const alert = await waitFor(() => screen.getByRole('alert'));
    expect(alert.textContent).toContain('RAG retrieval service is currently unreachable');
  });
});
