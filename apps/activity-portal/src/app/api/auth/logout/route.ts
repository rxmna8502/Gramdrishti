import { NextRequest, NextResponse } from 'next/server';
import {
  ACTIVITY_ACCESS_COOKIE,
  ACTIVITY_REFRESH_COOKIE,
  CORE_BACKEND_URL,
  clearActivityCookies,
  forwardClientHeaders,
} from '../../../../lib/activity-auth';

export async function POST(req: NextRequest) {
  const accessToken = req.cookies.get(ACTIVITY_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ACTIVITY_REFRESH_COOKIE)?.value;

  if (refreshToken) {
    await fetch(`${CORE_BACKEND_URL}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...forwardClientHeaders(req),
      },
      body: JSON.stringify({ refreshToken }),
      cache: 'no-store',
    }).catch(() => {});
  }

  const res = NextResponse.json({ loggedOut: true });
  clearActivityCookies(res);
  return res;
}
