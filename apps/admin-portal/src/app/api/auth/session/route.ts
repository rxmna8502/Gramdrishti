import { NextRequest, NextResponse } from 'next/server';
import { clearAuthCookies, requireAdminSession, setAuthCookies } from '../../../../lib/admin-auth';

export async function GET(req: NextRequest) {
  const session = await requireAdminSession(req);
  if (!session.ok) {
    const res = NextResponse.json(
      { authenticated: false, error: session.error },
      { status: session.status },
    );
    clearAuthCookies(res);
    return res;
  }

  const res = NextResponse.json({ authenticated: true, user: session.user });
  if (session.refreshedTokens) {
    setAuthCookies(res, session.refreshedTokens);
  }
  return res;
}
