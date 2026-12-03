import { NextRequest } from 'next/server';
import { proxyCoreBackend } from '../../lib/backend-proxy';

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const page = searchParams.get('page') || '0';
  const size = searchParams.get('size') || '20';
  return proxyCoreBackend(`/api/v1/work-orders?page=${page}&size=${size}`, { method: 'GET' });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  return proxyCoreBackend('/api/v1/work-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
