import { NextRequest } from 'next/server';
import { proxyCoreBackend } from '../../lib/backend-proxy';

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const status = searchParams.get('status') || '';
  const category = searchParams.get('category') || '';
  const search = searchParams.get('search') || searchParams.get('searchTerm') || '';
  const page = searchParams.get('page') || '0';
  const size = searchParams.get('size') || '20';

  const params = new URLSearchParams();
  if (status && status !== 'all') params.set('status', status);
  if (category && category !== 'all') params.set('category', category);
  if (search) params.set('searchTerm', search);
  params.set('page', page);
  params.set('size', size);

  return proxyCoreBackend(`/api/v1/grievances?${params.toString()}`, { method: 'GET' });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    return proxyCoreBackend('/api/v1/grievances', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return proxyCoreBackend('/api/v1/grievances', { method: 'POST' });
  }
}
