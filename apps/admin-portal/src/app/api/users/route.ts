import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearAuthCookies,
  forwardClientHeaders,
  requireAdminSession,
  setAuthCookies,
} from '../../../lib/admin-auth';

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearAuthCookies(denied);
    return denied;
  }

  try {
    const headers = { Authorization: `Bearer ${auth.accessToken}`, ...forwardClientHeaders(req) };
    const [usersRes, rolesRes] = await Promise.all([
      fetch(`${CORE_BACKEND_URL}/api/v1/admin/users`, { headers, cache: 'no-store' }),
      fetch(`${CORE_BACKEND_URL}/api/v1/admin/roles`, { headers, cache: 'no-store' }),
    ]);

    const usersBody = (await usersRes.json().catch(() => ({}))) as {
      data?: unknown[];
      message?: string;
    };
    const rolesBody = (await rolesRes.json().catch(() => ({}))) as {
      data?: unknown[];
      message?: string;
    };

    if (!usersRes.ok) {
      return NextResponse.json(
        { error: usersBody.message || 'Failed to load users.' },
        { status: usersRes.status },
      );
    }

    const res = NextResponse.json({
      users: usersBody.data || [],
      roles: rolesBody.data || [],
    });
    if (auth.refreshedTokens) setAuthCookies(res, auth.refreshedTokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach identity service.' },
      { status: 502 },
    );
  }
}
