import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearActivityCookies,
  forwardClientHeaders,
  requireActivitySession,
  setActivityCookies,
} from '../../../../lib/activity-auth';

export async function GET(req: NextRequest) {
  const auth = await requireActivitySession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearActivityCookies(denied);
    return denied;
  }

  const upstreamParams = new URLSearchParams();
  for (const key of [
    'q',
    'category',
    'eventType',
    'outcome',
    'actorUserId',
    'from',
    'to',
    'page',
    'size',
  ]) {
    const val = req.nextUrl.searchParams.get(key);
    if (val !== null && val !== '') {
      upstreamParams.set(key, val);
    }
  }
  if (!upstreamParams.has('size')) upstreamParams.set('size', '40');

  try {
    const upstreamRes = await fetch(
      `${CORE_BACKEND_URL}/api/v1/admin/activity/events?${upstreamParams.toString()}`,
      {
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          ...forwardClientHeaders(req),
        },
        cache: 'no-store',
      },
    );
    const body = (await upstreamRes.json().catch(() => ({}))) as {
      data?: unknown;
      message?: string;
    };
    if (!upstreamRes.ok) {
      return NextResponse.json(
        { error: body.message || 'Failed to query activity ledger.' },
        { status: upstreamRes.status },
      );
    }

    const res = NextResponse.json(
      body.data || { content: [], page: { totalElements: 0, totalPages: 0 } },
    );
    if (auth.refreshedTokens) setActivityCookies(res, auth.refreshedTokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach activity ledger.' },
      { status: 502 },
    );
  }
}
