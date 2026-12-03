import { proxyCoreBackend } from '../../../lib/backend-proxy';

export async function GET() {
  return proxyCoreBackend('/api/v1/grievances/linemen', { method: 'GET' });
}
