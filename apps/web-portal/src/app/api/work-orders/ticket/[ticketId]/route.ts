import { NextRequest } from 'next/server';
import { proxyCoreBackend } from '../../../../lib/backend-proxy';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> },
) {
  const { ticketId } = await params;
  return proxyCoreBackend(`/api/v1/work-orders/ticket/${encodeURIComponent(ticketId)}`, {
    method: 'GET',
  });
}
