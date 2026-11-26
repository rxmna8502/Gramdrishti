import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';

export const CORE_BACKEND_URL = process.env.CORE_BACKEND_URL || 'http://core-backend:8080';
export const ACTIVITY_ACCESS_COOKIE = 'gd_activity_access';
export const ACTIVITY_REFRESH_COOKIE = 'gd_activity_refresh';

export interface ActivityUserProfile {
  id: string;
  username: string;
  email: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  lastLoginAt?: string | null;
  organizationCode?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  accessTokenExpiresAt: string;
}

export type ActivitySessionResult =
  | {
      ok: true;
      accessToken: string;
      user: ActivityUserProfile;
      refreshedTokens?: TokenPair;
    }
  | {
      ok: false;
      status: 401 | 403;
      error: string;
    };

export function hasAuditClearance(user: ActivityUserProfile | null | undefined): boolean {
  if (!user) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [];
  const permissions = Array.isArray(user.permissions) ? user.permissions : [];
  return (
    roles.includes('ADMINISTRATOR') ||
    roles.includes('SUPERADMIN') ||
    roles.includes('AUDITOR') ||
    permissions.includes('AUDIT_READ') ||
    permissions.includes('AUDIT_VIEWER') ||
    permissions.includes('EVENT_ADMIN') ||
    permissions.includes('USER_MANAGE')
  );
}

export function forwardClientHeaders(req?: NextRequest | Request): Record<string, string> {
  const headers: Record<string, string> = {};
  if (!req) return headers;
  const xff = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip');
  if (xff) headers['X-Forwarded-For'] = xff;
  const ua = req.headers.get('user-agent');
  if (ua) headers['User-Agent'] = ua;
  return headers;
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}

async function readTokens(
  req?: NextRequest | Request,
): Promise<{ accessToken?: string; refreshToken?: string }> {
  const authHeader = req?.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const accessToken = authHeader.slice(7).trim();
    if (accessToken) {
      return { accessToken };
    }
  }

  if (req && 'cookies' in req && typeof req.cookies?.get === 'function') {
    const accessToken = req.cookies.get(ACTIVITY_ACCESS_COOKIE)?.value;
    const refreshToken = req.cookies.get(ACTIVITY_REFRESH_COOKIE)?.value;
    if (accessToken || refreshToken) {
      return { accessToken, refreshToken };
    }
  }

  const rawCookie = req?.headers.get('cookie');
  if (rawCookie) {
    return {
      accessToken: parseCookieHeader(rawCookie, ACTIVITY_ACCESS_COOKIE),
      refreshToken: parseCookieHeader(rawCookie, ACTIVITY_REFRESH_COOKIE),
    };
  }

  try {
    const store = await cookies();
    return {
      accessToken: store.get(ACTIVITY_ACCESS_COOKIE)?.value,
      refreshToken: store.get(ACTIVITY_REFRESH_COOKIE)?.value,
    };
  } catch {
    return {};
  }
}

async function fetchBackendProfile(
  accessToken: string,
): Promise<{ status: number; user?: ActivityUserProfile }> {
  const res = await fetch(`${CORE_BACKEND_URL}/api/v1/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
  });
  if (!res.ok) {
    return { status: res.status };
  }
  const envelope = (await res.json().catch(() => null)) as { data?: ActivityUserProfile } | null;
  return { status: res.status, user: envelope?.data };
}

export async function requireActivitySession(
  req?: NextRequest | Request,
): Promise<ActivitySessionResult> {
  const { accessToken, refreshToken } = await readTokens(req);
  if (!accessToken && !refreshToken) {
    return { ok: false, status: 401, error: 'Auditor or administrator sign-in is required.' };
  }

  let activeToken = accessToken;
  let refreshedTokens: TokenPair | undefined;

  if (activeToken) {
    try {
      const profileCheck = await fetchBackendProfile(activeToken);
      if (profileCheck.status === 200 && profileCheck.user) {
        if (!hasAuditClearance(profileCheck.user)) {
          return {
            ok: false,
            status: 403,
            error: 'Audit or administrator clearance required for Security & Activity Monitor.',
          };
        }
        return { ok: true, accessToken: activeToken, user: profileCheck.user };
      }
      if (profileCheck.status !== 401) {
        return { ok: false, status: 401, error: 'Session verification failed. Sign in again.' };
      }
    } catch {
      return { ok: false, status: 401, error: 'Authentication backend unavailable.' };
    }
  }

  if (refreshToken) {
    try {
      const refreshRes = await fetch(`${CORE_BACKEND_URL}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...forwardClientHeaders(req) },
        body: JSON.stringify({ refreshToken }),
        cache: 'no-store',
      });
      if (refreshRes.ok) {
        const body = (await refreshRes.json().catch(() => null)) as { data?: TokenPair } | null;
        if (body?.data?.accessToken) {
          refreshedTokens = body.data;
          activeToken = body.data.accessToken;
          const retryProfile = await fetchBackendProfile(activeToken);
          if (retryProfile.status === 200 && retryProfile.user) {
            if (!hasAuditClearance(retryProfile.user)) {
              return {
                ok: false,
                status: 403,
                error: 'Audit or administrator clearance required for Security & Activity Monitor.',
              };
            }
            return { ok: true, accessToken: activeToken, user: retryProfile.user, refreshedTokens };
          }
        }
      }
    } catch {
      // fall through
    }
  }

  return { ok: false, status: 401, error: 'Your session expired. Sign in again.' };
}

export function setActivityCookies(res: NextResponse, tokens: TokenPair): void {
  const isProdHttps = process.env.COOKIE_SECURE === 'true';
  res.cookies.set(ACTIVITY_ACCESS_COOKIE, tokens.accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProdHttps,
    path: '/',
    maxAge: 60 * 60 * 24,
  });
  res.cookies.set(ACTIVITY_REFRESH_COOKIE, tokens.refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProdHttps,
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearActivityCookies(res: NextResponse): void {
  res.cookies.set(ACTIVITY_ACCESS_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set(ACTIVITY_REFRESH_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}
