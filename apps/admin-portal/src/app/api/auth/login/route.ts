import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearAuthCookies,
  forwardClientHeaders,
  hasAdminClearance,
  setAuthCookies,
  type AdminUserProfile,
  type TokenPair,
} from '../../../../lib/admin-auth';

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { email?: string; password?: string } | null;
  const email = body?.email?.trim() || '';
  const password = body?.password || '';

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
  }

  try {
    const clientHeaders = forwardClientHeaders(req);
    const loginRes = await fetch(`${CORE_BACKEND_URL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...clientHeaders },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
    });

    const loginBody = (await loginRes.json().catch(() => null)) as {
      data?: TokenPair;
      message?: string;
    } | null;

    if (!loginRes.ok || !loginBody?.data?.accessToken) {
      return NextResponse.json(
        { error: loginBody?.message || 'Invalid email or password.' },
        { status: loginRes.status === 401 ? 401 : 400 },
      );
    }

    const tokens = loginBody.data;
    const meRes = await fetch(`${CORE_BACKEND_URL}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${tokens.accessToken}`, ...clientHeaders },
      cache: 'no-store',
    });
    const meBody = (await meRes.json().catch(() => null)) as { data?: AdminUserProfile } | null;
    const user = meBody?.data;

    if (!meRes.ok || !user) {
      return NextResponse.json({ error: 'Unable to verify account roles.' }, { status: 401 });
    }

    if (!hasAdminClearance(user)) {
      await Promise.allSettled([
        fetch(`${CORE_BACKEND_URL}/api/v1/users/me/access-denied`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.accessToken}`,
            ...clientHeaders,
          },
          body: JSON.stringify({
            eventType: 'ADMIN_PORTAL_ACCESS_DENIED',
            outcome: 'FAILURE',
            details: `roles=${user.roles.join(',')}`,
          }),
        }),
        fetch(`${CORE_BACKEND_URL}/api/v1/auth/logout`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${tokens.accessToken}`,
            ...clientHeaders,
          },
          body: JSON.stringify({ refreshToken: tokens.refreshToken }),
        }),
      ]);
      const denied = NextResponse.json(
        {
          error: `Access denied: account ${user.email} (${user.roles.join(', ')}) does not hold administrator clearance for Operations Command.`,
        },
        { status: 403 },
      );
      clearAuthCookies(denied);
      return denied;
    }

    const res = NextResponse.json({ authenticated: true, user });
    setAuthCookies(res, tokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach authentication service.' },
      { status: 502 },
    );
  }
}
