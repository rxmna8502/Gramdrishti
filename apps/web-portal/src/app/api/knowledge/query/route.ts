import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { query, domain, top_k = 5 } = body;

    if (!query || !query.trim()) {
      return NextResponse.json(
        { error: 'Query string is required.' },
        { status: 400 }
      );
    }

    const ragServiceUrl =
      process.env.RAG_SERVICE_URL ||
      process.env.NEXT_PUBLIC_RAG_SERVICE_URL ||
      'http://rag-service:8102';

    const candidateUrls = [ragServiceUrl, 'http://localhost:8102', 'http://127.0.0.1:8102'];

    const payload: any = {
      query: query.trim(),
      top_k,
      filters: {},
    };

    if (domain && domain !== 'all') {
      payload.filters.domain = domain;
    }

    for (const baseUrl of candidateUrls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/query`, {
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
      } catch {
        // Try next URL
      }
    }

    return NextResponse.json(
      { error: 'RAG retrieval service is currently unreachable.' },
      { status: 503 }
    );
  } catch (error) {
    console.error('RAG query route error:', error);
    return NextResponse.json(
      { error: 'Failed to execute RAG query.' },
      { status: 500 }
    );
  }
}
