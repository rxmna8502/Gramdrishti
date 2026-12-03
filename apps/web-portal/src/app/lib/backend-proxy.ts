import { NextResponse } from 'next/server';

function getCandidateBackendUrls(): string[] {
  const candidates = [
    process.env.CORE_BACKEND_URL,
    process.env.NEXT_PUBLIC_CORE_BACKEND_URL,
    'http://core-backend:8080',
    'http://localhost:8080',
  ].filter((url): url is string => Boolean(url && url.trim()));

  return Array.from(new Set(candidates.map((url) => url.replace(/\/+$/, ''))));
}

export async function proxyCoreBackend(
  path: string,
  init: RequestInit = {},
  timeoutMs = 10000,
): Promise<NextResponse> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  let lastError: string | null = null;

  for (const baseUrl of getCandidateBackendUrls()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = new Headers(init.headers);
      if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json');
      }
      const response = await fetch(`${baseUrl}${normalizedPath}`, {
        ...init,
        headers,
        cache: 'no-store',
        signal: controller.signal,
      });
      clearTimeout(timer);

      const text = await response.text();
      let parsed: unknown = null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
      }

      if (!response.ok) {
        if (parsed && typeof parsed === 'object') {
          return NextResponse.json(parsed, { status: response.status });
        }
        return NextResponse.json(
          { error: `Backend request failed (${response.status}).`, details: text },
          { status: response.status },
        );
      }

      return NextResponse.json(parsed ?? {});
    } catch (err: unknown) {
      clearTimeout(timer);
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return NextResponse.json(
    {
      error: 'Core backend service is unreachable.',
      details: lastError ?? 'Connection failed',
    },
    { status: 503 },
  );
}
