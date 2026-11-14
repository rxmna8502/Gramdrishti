import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const ragServiceUrl =
      process.env.RAG_SERVICE_URL ||
      process.env.NEXT_PUBLIC_RAG_SERVICE_URL ||
      'http://rag-service:8102';

    const candidateUrls = [ragServiceUrl, 'http://localhost:8102', 'http://127.0.0.1:8102'];
    const contentType = req.headers.get('content-type') || '';

    // Handle multipart form-data (PDF, DOCX, TXT upload)
    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const file = formData.get('file');

      if (!file) {
        return NextResponse.json(
          { error: 'File upload requires a file field named "file".' },
          { status: 400 }
        );
      }

      for (const baseUrl of candidateUrls) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 12000);

          // Re-bundle form data with mandatory approved_source flag
          const forwardFormData = new FormData();
          forwardFormData.append('file', file);
          forwardFormData.append('title', (formData.get('title') as string) || (file as File).name);
          forwardFormData.append('source', (formData.get('source') as string) || 'CIVIC-UPLOAD');
          forwardFormData.append('publisher', (formData.get('publisher') as string) || 'Gram Panchayat Office');
          forwardFormData.append('domain', (formData.get('domain') as string) || 'water');
          forwardFormData.append('document_type', (formData.get('document_type') as string) || 'uploaded');
          forwardFormData.append('approved_source', 'true');

          const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/documents`, {
            method: 'POST',
            body: forwardFormData,
            signal: controller.signal,
          });

          clearTimeout(timeoutId);

          if (response.ok) {
            const result = await response.json();
            return NextResponse.json({
              success: true,
              document: result,
              message: 'Knowledge document ingested, chunked, and indexed in Qdrant successfully.',
            });
          } else {
            const errBody = await response.json().catch(() => ({}));
            return NextResponse.json(
              { error: errBody.detail || 'RAG service rejected document ingestion.' },
              { status: response.status }
            );
          }
        } catch {
          // Try next fallback URL
        }
      }
    } else {
      // Handle JSON body payload (pasted guidelines, technical notes)
      const body = await req.json();
      const {
        title,
        text,
        source = 'CIVIC-DIRECT',
        source_url = null,
        publisher = 'Gram Panchayat Engineering Cell',
        domain = 'water',
        document_type = 'technical_guideline',
      } = body;

      if (!text || !text.trim() || !title || !title.trim()) {
        return NextResponse.json(
          { error: 'Document title and text content are required.' },
          { status: 400 }
        );
      }

      const payload = {
        title: title.trim(),
        text: text.trim(),
        source: source.trim(),
        source_url: source_url ? String(source_url).trim() : null,
        publisher: publisher.trim(),
        domain: domain.trim(),
        document_type: document_type.trim(),
        approved_source: 'true',
      };

      for (const baseUrl of candidateUrls) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);

          const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/v1/documents`, {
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
              document: result,
              message: 'Knowledge document ingested, chunked, and indexed in Qdrant successfully.',
            });
          } else {
            const errBody = await response.json().catch(() => ({}));
            return NextResponse.json(
              { error: errBody.detail || 'RAG service rejected document ingestion.' },
              { status: response.status }
            );
          }
        } catch {
          // Try next URL
        }
      }
    }

    return NextResponse.json(
      { error: 'RAG service is currently unavailable. Please verify container status.' },
      { status: 503 }
    );
  } catch (error) {
    console.error('Failed to ingest knowledge document:', error);
    return NextResponse.json(
      { error: 'Internal server error during knowledge ingestion.' },
      { status: 500 }
    );
  }
}
