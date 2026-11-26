import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '../../../../lib/admin-auth';

const CORE_BACKEND_URL = process.env.CORE_BACKEND_URL || 'http://core-backend:8080';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const backendRes = await fetch(`${CORE_BACKEND_URL}/api/v1/telemetry/stream`, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${auth.accessToken}`,
      },
      cache: 'no-store',
    });

    if (!backendRes.ok || !backendRes.body) {
      return new Response('Backend SSE stream currently unavailable', { status: 502 });
    }

    return new Response(backendRes.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return new Response(`SSE Error: ${errorMsg}`, { status: 500 });
  }
}
