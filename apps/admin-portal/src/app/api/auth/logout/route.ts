import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  CORE_BACKEND_URL,
  clearAuthCookies,
  forwardClientHeaders,
} from '../../../../lib/admin-auth';

export async function POST(req: NextRequest) {
  const accessToken = req.cookies.get(ADMIN_ACCESS_COOKIE)?.value;
  const refreshToken = req.cookies.get(ADMIN_REFRESH_COOKIE)?.value;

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
  clearAuthCookies(res);
  return res;
}
