import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearActivityCookies,
  forwardClientHeaders,
  requireActivitySession,
} from '../../../../lib/activity-auth';

export async function GET(req: NextRequest) {
  const auth = await requireActivitySession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearActivityCookies(denied);
    return denied;
  }

  const params = new URLSearchParams();
  for (const key of ['q', 'category', 'eventType', 'outcome', 'actorUserId', 'from', 'to']) {
    const val = req.nextUrl.searchParams.get(key);
    if (val) params.set(key, val);
  }

  try {
    const upstreamRes = await fetch(
      `${CORE_BACKEND_URL}/api/v1/admin/activity/export?${params.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          ...forwardClientHeaders(req),
        },
        cache: 'no-store',
      },
    );

    if (!upstreamRes.ok) {
      return NextResponse.json({ error: 'CSV export failed.' }, { status: upstreamRes.status });
    }

    const csv = await upstreamRes.text();
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="gramdristi-activity-audit.csv"',
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Export request failed.' },
      { status: 502 },
    );
  }
}
