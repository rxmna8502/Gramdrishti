import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 95;

const RAG_QUERY_TIMEOUT_MS = 90000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { query, domain, top_k = 5, governed_only = true } = body;

    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: 'Query string is required.' },
        { status: 400 },
      );
    }

    const ragServiceUrl =
      process.env.RAG_SERVICE_URL ||
      process.env.NEXT_PUBLIC_RAG_SERVICE_URL ||
      'http://rag-service:8102';

    const candidateUrls = Array.from(
      new Set([ragServiceUrl, 'http://localhost:8102', 'http://127.0.0.1:8102'].map((u) => u.replace(/\/+$/, ''))),
    );

    const payload: {
      query: string;
      top_k: number;
      filters: { domain?: string; governed_only: boolean };
    } = {
      query: query.trim(),
      top_k,
      filters: {
        governed_only: Boolean(governed_only),
      },
    };

    if (domain && domain !== 'all') {
      payload.filters.domain = domain;
    }

    for (const baseUrl of candidateUrls) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), RAG_QUERY_TIMEOUT_MS);
      try {
        const response = await fetch(`${baseUrl}/v1/query`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const result = await response.json();
          return NextResponse.json({
            success: true,
            ...result,
          });
        }

        const errBody = await response.json().catch(() => null);
        return NextResponse.json(
          {
            error: errBody?.detail || errBody?.error || `RAG service returned HTTP ${response.status}.`,
          },
          { status: response.status },
        );
      } catch {
        clearTimeout(timeoutId);
      }
    }

    return NextResponse.json(
      { error: 'RAG retrieval service is currently unreachable.' },
      { status: 503 },
    );
  } catch (error) {
    console.error('RAG query route error:', error);
    return NextResponse.json(
      { error: 'Failed to execute RAG query.' },
      { status: 500 },
    );
  }
}
