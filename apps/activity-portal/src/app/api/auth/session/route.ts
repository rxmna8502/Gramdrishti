import { NextRequest, NextResponse } from 'next/server';
import {
  clearActivityCookies,
  requireActivitySession,
  setActivityCookies,
} from '../../../../lib/activity-auth';

export async function GET(req: NextRequest) {
  const session = await requireActivitySession(req);
  if (!session.ok) {
    const res = NextResponse.json(
      { authenticated: false, error: session.error },
      { status: session.status },
    );
    clearActivityCookies(res);
    return res;
  }

  const res = NextResponse.json({ authenticated: true, user: session.user });
  if (session.refreshedTokens) {
    setActivityCookies(res, session.refreshedTokens);
  }
  return res;
}
