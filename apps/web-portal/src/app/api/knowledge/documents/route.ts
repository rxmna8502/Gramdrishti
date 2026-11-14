import { NextResponse } from 'next/server';

export async function GET() {
  try {
    const ragServiceUrl =
      process.env.RAG_SERVICE_URL ||
      process.env.NEXT_PUBLIC_RAG_SERVICE_URL ||
      'http://rag-service:8102';

    const candidateUrls = [ragServiceUrl, 'http://localhost:8102', 'http://127.0.0.1:8102'];

    for (const baseUrl of candidateUrls) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);

        const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/documents`, {
          method: 'GET',
          headers: { 'Accept': 'application/json' },
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (response.ok) {
          const data = await response.json();
          return NextResponse.json({
            success: true,
            documents: data.documents || [],
          });
        }
      } catch {
        // Try next candidate URL
      }
    }

    return NextResponse.json({
      success: true,
      documents: [],
      warning: 'RAG service currently unreachable from web portal.',
    });
  } catch (error) {
    console.error('Failed to fetch knowledge documents:', error);
    return NextResponse.json(
      { error: 'Internal error retrieving knowledge library.' },
      { status: 500 }
    );
  }
}
