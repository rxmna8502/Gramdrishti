import { NextRequest } from 'next/server';
import { proxyCoreBackend } from '../../../../lib/backend-proxy';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await params;
  const body = await req.json().catch(() => ({}));
  return proxyCoreBackend(`/api/v1/grievances/${encodeURIComponent(ticketId)}/dispatch`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
