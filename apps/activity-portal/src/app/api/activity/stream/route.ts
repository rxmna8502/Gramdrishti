import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  forwardClientHeaders,
  requireActivitySession,
} from '../../../../lib/activity-auth';

export async function GET(req: NextRequest) {
  const auth = await requireActivitySession(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const backendRes = await fetch(`${CORE_BACKEND_URL}/api/v1/admin/activity/stream`, {
      headers: {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${auth.accessToken}`,
        ...forwardClientHeaders(req),
      },
      cache: 'no-store',
    });

    if (!backendRes.ok || !backendRes.body) {
      return new Response('Activity SSE stream unavailable', { status: 502 });
    }

    return new Response(backendRes.body, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (err) {
    return new Response(`SSE Error: ${err instanceof Error ? err.message : String(err)}`, {
      status: 500,
    });
  }
}
