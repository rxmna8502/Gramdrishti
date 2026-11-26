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

  const windowHours = req.nextUrl.searchParams.get('windowHours') || '24';
  const headers = {
    Authorization: `Bearer ${auth.accessToken}`,
    ...forwardClientHeaders(req),
  };

  try {
    const [summaryRes, sessionsRes, usersRes, eventAuditRes, eventLogRes, outboxRes] =
      await Promise.all([
        fetch(
          `${CORE_BACKEND_URL}/api/v1/admin/activity/summary?windowHours=${encodeURIComponent(windowHours)}`,
          {
            headers,
            cache: 'no-store',
          },
        ),
        fetch(`${CORE_BACKEND_URL}/api/v1/admin/activity/sessions`, { headers, cache: 'no-store' }),
        fetch(`${CORE_BACKEND_URL}/api/v1/admin/activity/users`, { headers, cache: 'no-store' }),
        fetch(`${CORE_BACKEND_URL}/api/v1/events/audit?page=0&size=25`, {
          headers,
          cache: 'no-store',
        }),
        fetch(`${CORE_BACKEND_URL}/api/v1/events?page=0&size=25`, { headers, cache: 'no-store' }),
        fetch(`${CORE_BACKEND_URL}/api/v1/events/outbox?page=0&size=25`, {
          headers,
          cache: 'no-store',
        }),
      ]);

    const summaryBody = (await summaryRes.json().catch(() => ({}))) as {
      data?: unknown;
      message?: string;
    };
    if (!summaryRes.ok) {
      return NextResponse.json(
        { error: summaryBody.message || 'Unable to fetch activity overview.' },
        { status: summaryRes.status },
      );
    }

    const sessionsBody = sessionsRes.ok
      ? ((await sessionsRes.json().catch(() => ({}))) as { data?: unknown[] })
      : { data: [] };
    const usersBody = usersRes.ok
      ? ((await usersRes.json().catch(() => ({}))) as { data?: unknown[] })
      : { data: [] };
    const eventAuditBody = eventAuditRes.ok
      ? ((await eventAuditRes.json().catch(() => ({}))) as { data?: { content?: unknown[] } })
      : { data: { content: [] } };
    const eventLogBody = eventLogRes.ok
      ? ((await eventLogRes.json().catch(() => ({}))) as { data?: { content?: unknown[] } })
      : null;
    const outboxBody = outboxRes.ok
      ? ((await outboxRes.json().catch(() => ({}))) as { data?: { content?: unknown[] } })
      : null;

    const res = NextResponse.json({
      summary: summaryBody.data,
      sessions: sessionsBody.data || [],
      users: usersBody.data || [],
      eventAudit: eventAuditBody.data?.content || [],
      eventBusLogs: eventLogBody?.data?.content || [],
      outbox: outboxBody?.data?.content || [],
      eventBusAccess: eventLogRes.ok,
      timestamp: new Date().toISOString(),
    });
    if (auth.refreshedTokens) setActivityCookies(res, auth.refreshedTokens);
    return res;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unable to reach core activity backend.' },
      { status: 502 },
    );
  }
}
