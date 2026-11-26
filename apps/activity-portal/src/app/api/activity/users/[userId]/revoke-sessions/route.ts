import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearActivityCookies,
  forwardClientHeaders,
  requireActivitySession,
  setActivityCookies,
} from '../../../../../../lib/activity-auth';

export async function POST(req: NextRequest, context: { params: Promise<{ userId: string }> }) {
  const auth = await requireActivitySession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearActivityCookies(denied);
    return denied;
  }

  if (!auth.user.permissions.includes('USER_MANAGE')) {
    return NextResponse.json(
      { error: 'USER_MANAGE permission is required to revoke user sessions.' },
      { status: 403 },
    );
  }

  const { userId } = await context.params;
  try {
    const upstream = await fetch(
      `${CORE_BACKEND_URL}/api/v1/admin/activity/users/${encodeURIComponent(userId)}/revoke-sessions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${auth.accessToken}`,
          ...forwardClientHeaders(req),
        },
        cache: 'no-store',
      },
    );
    const data = (await upstream.json().catch(() => ({}))) as { data?: unknown; message?: string };
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.message || 'User session revocation failed.' },
        { status: upstream.status },
      );
    }
    const res = NextResponse.json({ success: true, data: data.data });
    if (auth.refreshedTokens) setActivityCookies(res, auth.refreshedTokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to revoke user sessions.' },
      { status: 502 },
    );
  }
}
