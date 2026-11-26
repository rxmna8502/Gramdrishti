import { NextRequest, NextResponse } from 'next/server';
import {
  CORE_BACKEND_URL,
  clearAuthCookies,
  forwardClientHeaders,
  requireAdminSession,
  setAuthCookies,
} from '../../../../../lib/admin-auth';

export async function POST(req: NextRequest, context: { params: Promise<{ userId: string }> }) {
  const auth = await requireAdminSession(req);
  if (!auth.ok) {
    const denied = NextResponse.json({ error: auth.error }, { status: auth.status });
    if (auth.status === 401) clearAuthCookies(denied);
    return denied;
  }

  const { userId } = await context.params;
  const body = (await req.json().catch(() => null)) as {
    action?: 'activate' | 'deactivate' | 'reset-password' | 'update-roles';
    newPassword?: string;
    roles?: string[];
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: 'Action is required.' }, { status: 400 });
  }

  let path = '';
  let method = 'POST';
  let payload: unknown = undefined;

  switch (body.action) {
    case 'activate':
      path = `/api/v1/admin/users/${encodeURIComponent(userId)}/activate`;
      break;
    case 'deactivate':
      path = `/api/v1/admin/users/${encodeURIComponent(userId)}/deactivate`;
      break;
    case 'reset-password':
      path = `/api/v1/admin/users/${encodeURIComponent(userId)}/reset-password`;
      payload = { newPassword: body.newPassword || '' };
      break;
    case 'update-roles':
      path = `/api/v1/admin/users/${encodeURIComponent(userId)}/roles`;
      method = 'PUT';
      payload = { roles: body.roles || [] };
      break;
    default:
      return NextResponse.json({ error: 'Unsupported action.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(`${CORE_BACKEND_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.accessToken}`,
        ...forwardClientHeaders(req),
      },
      body: payload !== undefined ? JSON.stringify(payload) : undefined,
      cache: 'no-store',
    });

    const data = (await upstream.json().catch(() => ({}))) as { data?: unknown; message?: string };
    if (!upstream.ok) {
      return NextResponse.json(
        { error: data.message || 'Operation failed.' },
        { status: upstream.status },
      );
    }

    const res = NextResponse.json({ success: true, data: data.data });
    if (auth.refreshedTokens) setAuthCookies(res, auth.refreshedTokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach identity service.' },
      { status: 502 },
    );
  }
}
